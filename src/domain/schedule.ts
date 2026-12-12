import {
  isWeeklyReviewWeekday,
  syncActivePushChapterOnFresh,
} from "@/domain/chapterDailyReview";
import { applyScope, groupByChapter, type ChapterGroup } from "@/domain/scope";
import { daysAgoKey, todayKey } from "@/lib/utils";
import { DEFAULT_COLOR_MODE, isColorMode } from "@/theme/classics";
import type {
  Corpus,
  CorpusItem,
  DivisionMode,
  ItemMastery,
  ItemSessionResult,
  ScheduleState,
  Settings,
} from "@/types/corpus";

/** @deprecated 全局兜底；优先用语料 practice.dailyCountOptions */
export const DAILY_NEW_COUNT_OPTIONS = [1, 3, 5, 10] as const;

export const DIVISION_MODES = ["sequential", "chapter"] as const;

export const DIVISION_MODE_LABEL: Record<DivisionMode, string> = {
  sequential: "顺序",
  chapter: "篇章",
};

export function isDivisionMode(value: unknown): value is DivisionMode {
  return (
    typeof value === "string" &&
    (DIVISION_MODES as readonly string[]).includes(value)
  );
}

export const OMIT_MASTERED_STREAK_OPTIONS = [3, 5, 7] as const;
export type OmitMasteredStreakDays =
  (typeof OMIT_MASTERED_STREAK_OPTIONS)[number];

export function isOmitMasteredStreakDays(
  value: unknown,
): value is OmitMasteredStreakDays {
  return (
    typeof value === "number" &&
    (OMIT_MASTERED_STREAK_OPTIONS as readonly number[]).includes(value)
  );
}

export function createDefaultSettings(): Settings {
  return {
    dailyNewCount: 3,
    activeCorpusId: null,
    colorMode: DEFAULT_COLOR_MODE,
    dailyNewCountByCorpus: {},
    divisionMode: "sequential",
    divisionModeByCorpus: {},
    weeklyReviewWeekday: 0,
    omitMasteredStreakDays: 3,
  };
}

export function normalizeSettings(settings: Settings): Settings {
  const dailyNewCount =
    Number.isInteger(settings.dailyNewCount) && settings.dailyNewCount > 0
      ? settings.dailyNewCount
      : 3;
  const colorMode = isColorMode(settings.colorMode)
    ? settings.colorMode
    : DEFAULT_COLOR_MODE;
  const dailyNewCountByCorpus =
    settings.dailyNewCountByCorpus &&
    typeof settings.dailyNewCountByCorpus === "object"
      ? { ...settings.dailyNewCountByCorpus }
      : {};
  const divisionMode = isDivisionMode(settings.divisionMode)
    ? settings.divisionMode
    : "sequential";
  const divisionModeByCorpus =
    settings.divisionModeByCorpus &&
    typeof settings.divisionModeByCorpus === "object"
      ? { ...settings.divisionModeByCorpus }
      : {};
  const weeklyReviewWeekday = isWeeklyReviewWeekday(
    settings.weeklyReviewWeekday,
  )
    ? settings.weeklyReviewWeekday
    : 0;
  const omitMasteredStreakDays = isOmitMasteredStreakDays(
    settings.omitMasteredStreakDays,
  )
    ? settings.omitMasteredStreakDays
    : 3;
  return {
    ...settings,
    dailyNewCount,
    colorMode,
    dailyNewCountByCorpus,
    divisionMode,
    divisionModeByCorpus,
    weeklyReviewWeekday,
    omitMasteredStreakDays,
  };
}

/** 读取某语料每日量：个人设置 > 语料默认 */
export function resolveDailyNewCountForCorpus(
  settings: Settings,
  corpusId: string,
  fallbackDefault = 3,
): number {
  const saved = settings.dailyNewCountByCorpus?.[corpusId];
  if (Number.isInteger(saved) && (saved as number) > 0) return saved as number;
  if (
    settings.activeCorpusId === corpusId &&
    Number.isInteger(settings.dailyNewCount) &&
    settings.dailyNewCount > 0
  ) {
    return settings.dailyNewCount;
  }
  return fallbackDefault;
}

/** 读取某语料划分方式 */
export function resolveDivisionModeForCorpus(
  settings: Settings,
  corpusId: string | null | undefined,
): DivisionMode {
  if (corpusId) {
    const saved = settings.divisionModeByCorpus?.[corpusId];
    if (isDivisionMode(saved)) return saved;
  }
  return isDivisionMode(settings.divisionMode)
    ? settings.divisionMode
    : "sequential";
}

export function createSchedule(corpusId: string): ScheduleState {
  return {
    corpusId,
    nextItemIndex: 0,
    pendingItemIds: [],
    streak: 0,
    lastFreshDay: null,
    nextChapterIndex: 0,
    pendingChapterKeys: [],
    activePushChapterKey: null,
    weeklyReviewPendingDate: null,
    weeklyReviewCompletedDate: null,
  };
}

/** 旧 IndexedDB schedule 缺字段时补齐 */
export function normalizeSchedule(schedule: ScheduleState): ScheduleState {
  return {
    ...schedule,
    nextChapterIndex: Number.isInteger(schedule.nextChapterIndex)
      ? schedule.nextChapterIndex
      : 0,
    pendingChapterKeys: Array.isArray(schedule.pendingChapterKeys)
      ? schedule.pendingChapterKeys
      : [],
    pendingItemIds: Array.isArray(schedule.pendingItemIds)
      ? schedule.pendingItemIds
      : [],
    activePushChapterKey:
      typeof schedule.activePushChapterKey === "string"
        ? schedule.activePushChapterKey
        : null,
    weeklyReviewPendingDate:
      typeof schedule.weeklyReviewPendingDate === "string"
        ? schedule.weeklyReviewPendingDate
        : null,
    weeklyReviewCompletedDate:
      typeof schedule.weeklyReviewCompletedDate === "string"
        ? schedule.weeklyReviewCompletedDate
        : null,
  };
}

export function getFreshItems(params: {
  corpus: Corpus;
  schedule: ScheduleState;
  settings: Settings;
  /** 篇章模式：只从该篇取条（单位仍是语料的条/篇） */
  chapterKey?: string;
}): typeof params.corpus.items {
  const schedule = normalizeSchedule(params.schedule);
  const { corpus, settings } = params;
  const pool = params.chapterKey
    ? applyScope(corpus, { type: "chapter", chapter: params.chapterKey })
    : corpus.items;
  const poolIds = new Set(pool.map((item) => item.id));
  const byId = new Map(corpus.items.map((item) => [item.id, item]));

  const pending = schedule.pendingItemIds
    .map((id) => byId.get(id))
    .filter(
      (item): item is NonNullable<typeof item> =>
        Boolean(item) && poolIds.has(item!.id),
    );

  const remainingSlots = Math.max(0, settings.dailyNewCount - pending.length);
  const next: typeof corpus.items = [...pending];

  if (params.chapterKey) {
    // 篇内续背：跳过全局游标已越过的条；若本篇已全部越过则允许从头再练
    let pastCount = 0;
    for (const item of pool) {
      const g = corpus.items.findIndex((it) => it.id === item.id);
      if (g >= 0 && g < schedule.nextItemIndex) pastCount += 1;
      else break;
    }
    const restart = pastCount >= pool.length;
    for (const item of pool) {
      if (next.length >= pending.length + remainingSlots) break;
      if (next.some((p) => p.id === item.id)) continue;
      if (!restart) {
        const g = corpus.items.findIndex((it) => it.id === item.id);
        if (g >= 0 && g < schedule.nextItemIndex) continue;
      }
      next.push(item);
    }
  } else {
    let index = schedule.nextItemIndex;
    while (
      next.length < pending.length + remainingSlots &&
      index < corpus.items.length
    ) {
      const item = corpus.items[index];
      index += 1;
      if (pending.some((p) => p.id === item.id)) continue;
      if (next.some((p) => p.id === item.id)) continue;
      next.push(item);
    }
  }
  return next.slice(0, settings.dailyNewCount);
}

export function applyFreshSubmission(params: {
  schedule: ScheduleState;
  corpus: Corpus;
  settings: Settings;
  results: ItemSessionResult[];
  /** 本课实际背诵条目（可含先读「再加一条」）；缺省则按每日额度取今日新条 */
  sessionItems?: CorpusItem[];
  /** 召回条不计入课表推进 / pending / 完成判定 */
  recallItemIds?: Iterable<string>;
  /** 篇章选篇开练：保留其它篇的顺延条 */
  chapterKey?: string;
  day?: string;
}): ScheduleState {
  const day = params.day ?? todayKey();
  const schedule = normalizeSchedule(params.schedule);
  const fresh =
    params.sessionItems ??
    getFreshItems({
      ...params,
      schedule,
      chapterKey: params.chapterKey,
    });
  const recall = new Set(params.recallItemIds ?? []);
  const freshForSchedule = fresh.filter((item) => !recall.has(item.id));
  const reachedIds = new Set(
    params.results.filter((r) => r.reached).map((r) => r.itemId),
  );
  const sessionIds = new Set(freshForSchedule.map((item) => item.id));
  const sessionPending = freshForSchedule
    .filter((item) => !reachedIds.has(item.id))
    .map((item) => item.id);
  // 选篇开练时，其它篇的 pending 继续保留
  const keptPending = params.chapterKey
    ? schedule.pendingItemIds.filter((id) => !sessionIds.has(id))
    : [];
  const pendingItemIds = [...keptPending, ...sessionPending];

  let nextItemIndex = schedule.nextItemIndex;
  for (const item of freshForSchedule) {
    const idx = params.corpus.items.findIndex((it) => it.id === item.id);
    if (idx >= nextItemIndex) nextItemIndex = idx + 1;
  }

  const sessionComplete =
    sessionPending.length === 0 && freshForSchedule.length > 0;
  let streak = schedule.streak;
  if (sessionComplete) {
    if (schedule.lastFreshDay) {
      const yesterday = daysAgoKey(1);
      streak =
        schedule.lastFreshDay === yesterday || schedule.lastFreshDay === day
          ? schedule.lastFreshDay === day
            ? streak
            : streak + 1
          : 1;
    } else {
      streak = 1;
    }
  }

  const nextSchedule: ScheduleState = {
    ...schedule,
    pendingItemIds,
    nextItemIndex,
    streak: sessionComplete ? streak : schedule.streak,
    lastFreshDay: sessionComplete ? day : schedule.lastFreshDay,
  };

  return syncActivePushChapterOnFresh({
    schedule: nextSchedule,
    corpus: params.corpus,
    sessionItems: freshForSchedule,
    chapterKey: params.chapterKey,
  });
}

export type FreshChapterLesson = {
  groups: ChapterGroup[];
  items: CorpusItem[];
  chapterKeys: string[];
};

/** 篇章模式：按篇取今日课（pending 篇优先，再按 nextChapterIndex 补满） */
export function getFreshChapterLesson(params: {
  corpus: Corpus;
  schedule: ScheduleState;
  settings: Settings;
}): FreshChapterLesson {
  const schedule = normalizeSchedule(params.schedule);
  const groups = groupByChapter(params.corpus.items);
  const byKey = new Map(groups.map((g) => [g.chapter, g]));
  const selected: ChapterGroup[] = [];
  const seen = new Set<string>();

  for (const key of schedule.pendingChapterKeys) {
    const group = byKey.get(key);
    if (!group || seen.has(key)) continue;
    selected.push(group);
    seen.add(key);
    if (selected.length >= params.settings.dailyNewCount) break;
  }

  let index = schedule.nextChapterIndex;
  while (
    selected.length < params.settings.dailyNewCount &&
    index < groups.length
  ) {
    const group = groups[index];
    index += 1;
    if (seen.has(group.chapter)) continue;
    selected.push(group);
    seen.add(group.chapter);
  }

  const items = selected.flatMap((g) => g.items);
  return {
    groups: selected,
    items,
    chapterKeys: selected.map((g) => g.chapter),
  };
}

export function applyFreshChapterSubmission(params: {
  schedule: ScheduleState;
  corpus: Corpus;
  settings: Settings;
  results: ItemSessionResult[];
  /** 本课实际条目；缺省用 getFreshChapterLesson */
  sessionItems?: CorpusItem[];
  chapterKeys?: string[];
  day?: string;
}): ScheduleState {
  const day = params.day ?? todayKey();
  const schedule = normalizeSchedule(params.schedule);
  const lesson = getFreshChapterLesson({ ...params, schedule });
  const sessionItems = params.sessionItems ?? lesson.items;
  const lessonKeys = params.chapterKeys ?? lesson.chapterKeys;

  const reachedIds = new Set(
    params.results.filter((r) => r.reached).map((r) => r.itemId),
  );

  const groups = groupByChapter(params.corpus.items);
  const byKey = new Map(groups.map((g) => [g.chapter, g]));

  const pendingChapterKeys: string[] = [];
  for (const key of lessonKeys) {
    const group = byKey.get(key);
    if (!group) continue;
    const inSession = sessionItems.filter((item) =>
      group.items.some((g) => g.id === item.id),
    );
    const incomplete =
      inSession.length === 0 ||
      inSession.some((item) => !reachedIds.has(item.id));
    if (incomplete) pendingChapterKeys.push(key);
  }

  let nextChapterIndex = schedule.nextChapterIndex;
  for (const key of lessonKeys) {
    const idx = groups.findIndex((g) => g.chapter === key);
    if (idx >= nextChapterIndex) nextChapterIndex = idx + 1;
  }

  const allReached =
    sessionItems.length > 0 &&
    sessionItems.every((item) => reachedIds.has(item.id));

  let streak = schedule.streak;
  if (allReached) {
    if (schedule.lastFreshDay) {
      const yesterday = daysAgoKey(1);
      streak =
        schedule.lastFreshDay === yesterday || schedule.lastFreshDay === day
          ? schedule.lastFreshDay === day
            ? streak
            : streak + 1
          : 1;
    } else {
      streak = 1;
    }
  }

  const nextSchedule: ScheduleState = {
    ...schedule,
    pendingChapterKeys,
    nextChapterIndex,
    streak: allReached ? streak : schedule.streak,
    lastFreshDay: allReached ? day : schedule.lastFreshDay,
  };

  return syncActivePushChapterOnFresh({
    schedule: nextSchedule,
    corpus: params.corpus,
    sessionItems,
    chapterKey: lessonKeys[0],
  });
}

export function updateMasteryFromResults(params: {
  corpusId: string;
  mastery: ItemMastery[];
  results: ItemSessionResult[];
  day?: string;
}): ItemMastery[] {
  const day = params.day ?? todayKey();
  const map = new Map(
    params.mastery.map((m) => [
      m.itemId,
      { ...m, perfectDates: [...(m.perfectDates ?? [])] },
    ]),
  );

  for (const result of params.results) {
    const prev = map.get(result.itemId) ?? {
      itemId: result.itemId,
      corpusId: params.corpusId,
      checkInDates: [],
      perfectCount: 0,
      perfectDates: [] as string[],
      lastSubmittedAt: null,
    };
    if (!prev.perfectDates) prev.perfectDates = [];

    // 默写/语音：同日以末次为准更新 perfectDates；默背自测不改写
    if (!result.selfAssessed) {
      if (result.perfect) {
        if (!prev.perfectDates.includes(day)) {
          prev.perfectDates = [...prev.perfectDates, day];
        }
        prev.perfectCount += 1;
      } else {
        prev.perfectDates = prev.perfectDates.filter((d) => d !== day);
      }
    }

    if (result.reached) {
      if (!prev.checkInDates.includes(day)) {
        prev.checkInDates = [...prev.checkInDates, day];
      }
    }

    prev.lastSubmittedAt = new Date().toISOString();
    map.set(result.itemId, prev);
  }

  return [...map.values()];
}

export function getReviewItems(params: {
  corpus: Corpus;
  mastery: ItemMastery[];
  range: "1" | "2" | "3" | "7" | "all";
}): typeof params.corpus.items {
  if (params.range === "all") return [...params.corpus.items];

  const days = Number(params.range);
  const allowed = new Set<string>();
  for (let i = 0; i < days; i += 1) allowed.add(daysAgoKey(i));

  const ids = new Set(
    params.mastery
      .filter((m) => m.corpusId === params.corpus.id)
      .filter((m) => m.checkInDates.some((d) => allowed.has(d)))
      .map((m) => m.itemId),
  );

  return params.corpus.items.filter((item) => ids.has(item.id));
}

export function sumPerfectCount(
  mastery: ItemMastery[],
  corpusId: string,
): number {
  return mastery
    .filter((m) => m.corpusId === corpusId)
    .reduce((sum, m) => sum + m.perfectCount, 0);
}

export function countMasteredItems(
  mastery: ItemMastery[],
  corpusId: string,
): number {
  return mastery.filter((m) => m.corpusId === corpusId && m.perfectCount > 0)
    .length;
}
