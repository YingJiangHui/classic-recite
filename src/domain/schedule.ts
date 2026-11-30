import { daysAgoKey, todayKey } from "@/lib/utils";
import { DEFAULT_COLOR_MODE, isColorMode } from "@/theme/classics";
import type {
  Corpus,
  CorpusItem,
  ItemMastery,
  ItemSessionResult,
  ScheduleState,
  Settings,
} from "@/types/corpus";

/** @deprecated 全局兜底；优先用语料 practice.dailyCountOptions */
export const DAILY_NEW_COUNT_OPTIONS = [1, 3, 5, 10] as const;

export function createDefaultSettings(): Settings {
  return {
    dailyNewCount: 3,
    activeCorpusId: null,
    colorMode: DEFAULT_COLOR_MODE,
    dailyNewCountByCorpus: {},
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
  return {
    ...settings,
    dailyNewCount,
    colorMode,
    dailyNewCountByCorpus,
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

export function createSchedule(corpusId: string): ScheduleState {
  return {
    corpusId,
    nextItemIndex: 0,
    pendingItemIds: [],
    streak: 0,
    lastFreshDay: null,
  };
}

export function getFreshItems(params: {
  corpus: Corpus;
  schedule: ScheduleState;
  settings: Settings;
}): typeof params.corpus.items {
  const { corpus, schedule, settings } = params;
  const byId = new Map(corpus.items.map((item) => [item.id, item]));
  const pending = schedule.pendingItemIds
    .map((id) => byId.get(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const remainingSlots = Math.max(0, settings.dailyNewCount - pending.length);
  const next: typeof corpus.items = [...pending];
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
  return next.slice(0, settings.dailyNewCount);
}

export function applyFreshSubmission(params: {
  schedule: ScheduleState;
  corpus: Corpus;
  settings: Settings;
  results: ItemSessionResult[];
  /** 本课实际背诵条目（可含先读「再加一条」）；缺省则按每日额度取今日新条 */
  sessionItems?: CorpusItem[];
  day?: string;
}): ScheduleState {
  const day = params.day ?? todayKey();
  const fresh = params.sessionItems ?? getFreshItems(params);
  const reachedIds = new Set(
    params.results.filter((r) => r.reached).map((r) => r.itemId),
  );
  const pendingItemIds = fresh
    .filter((item) => !reachedIds.has(item.id))
    .map((item) => item.id);

  let nextItemIndex = params.schedule.nextItemIndex;
  for (const item of fresh) {
    const idx = params.corpus.items.findIndex((it) => it.id === item.id);
    if (idx >= nextItemIndex) nextItemIndex = idx + 1;
  }

  let streak = params.schedule.streak;
  if (pendingItemIds.length === 0 && fresh.length > 0) {
    if (params.schedule.lastFreshDay) {
      const yesterday = daysAgoKey(1);
      streak =
        params.schedule.lastFreshDay === yesterday ||
        params.schedule.lastFreshDay === day
          ? params.schedule.lastFreshDay === day
            ? streak
            : streak + 1
          : 1;
    } else {
      streak = 1;
    }
  }

  return {
    ...params.schedule,
    pendingItemIds,
    nextItemIndex,
    streak:
      pendingItemIds.length === 0 && fresh.length > 0
        ? streak
        : params.schedule.streak,
    lastFreshDay:
      pendingItemIds.length === 0 && fresh.length > 0
        ? day
        : params.schedule.lastFreshDay,
  };
}

export function updateMasteryFromResults(params: {
  corpusId: string;
  mastery: ItemMastery[];
  results: ItemSessionResult[];
  day?: string;
}): ItemMastery[] {
  const day = params.day ?? todayKey();
  const map = new Map(params.mastery.map((m) => [m.itemId, { ...m }]));

  for (const result of params.results) {
    if (!result.reached) continue;
    const prev = map.get(result.itemId) ?? {
      itemId: result.itemId,
      corpusId: params.corpusId,
      checkInDates: [],
      perfectCount: 0,
      lastSubmittedAt: null,
    };
    if (!prev.checkInDates.includes(day)) {
      prev.checkInDates = [...prev.checkInDates, day];
    }
    if (result.perfect) prev.perfectCount += 1;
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
