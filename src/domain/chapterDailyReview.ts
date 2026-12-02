import { groupByChapter, UNCHAPTERED_LABEL } from "@/domain/scope";
import { todayKey } from "@/lib/utils";
import { classicIdFromCorpusId } from "@/theme/classics";
import type {
  Corpus,
  CorpusItem,
  ItemMastery,
  ScheduleState,
  Settings,
} from "@/types/corpus";

export const WEEKDAY_LABELS = [
  "周日",
  "周一",
  "周二",
  "周三",
  "周四",
  "周五",
  "周六",
] as const;

export function isChapterDailyReviewCorpus(
  corpusId: string | null | undefined,
): boolean {
  const classic = classicIdFromCorpusId(corpusId);
  return classic === "shanghan" || classic === "jingui";
}

export function isWeeklyReviewWeekday(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 6
  );
}

export function resolveWeeklyReviewWeekday(settings: Settings): number {
  return isWeeklyReviewWeekday(settings.weeklyReviewWeekday)
    ? settings.weeklyReviewWeekday
    : 0;
}

function chapterKeyOf(item: CorpusItem): string {
  return typeof item.chapter === "string" && item.chapter.trim()
    ? item.chapter.trim()
    : UNCHAPTERED_LABEL;
}

function learnedIdSet(mastery: ItemMastery[], corpusId: string): Set<string> {
  return new Set(
    mastery
      .filter((m) => m.corpusId === corpusId && m.checkInDates.length > 0)
      .map((m) => m.itemId),
  );
}

/** 单篇内已学条文，保持篇内原序 */
export function getLearnedItemsInChapter(params: {
  corpus: Corpus;
  mastery: ItemMastery[];
  chapterKey: string;
}): CorpusItem[] {
  const learned = learnedIdSet(params.mastery, params.corpus.id);
  return params.corpus.items.filter(
    (item) => chapterKeyOf(item) === params.chapterKey && learned.has(item.id),
  );
}

/** 今日复习任务：仅当前推送篇的已学条 */
export function getDailyChapterReviewItems(params: {
  schedule: ScheduleState;
  corpus: Corpus;
  mastery: ItemMastery[];
}): CorpusItem[] {
  const key = params.schedule.activePushChapterKey;
  if (!key) return [];
  return getLearnedItemsInChapter({
    corpus: params.corpus,
    mastery: params.mastery,
    chapterKey: key,
  });
}

/** 周复习：所有曾学过的篇中已学条，按篇章序拼接 */
export function getWeeklyReviewItems(params: {
  corpus: Corpus;
  mastery: ItemMastery[];
}): CorpusItem[] {
  const learned = learnedIdSet(params.mastery, params.corpus.id);
  if (learned.size === 0) return [];
  const groups = groupByChapter(params.corpus.items);
  const out: CorpusItem[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      if (learned.has(item.id)) out.push(item);
    }
  }
  return out;
}

export function isWeeklyReviewDay(
  settings: Settings,
  date = new Date(),
): boolean {
  return date.getDay() === resolveWeeklyReviewWeekday(settings);
}

export function shouldShowWeeklyReviewCard(params: {
  schedule: ScheduleState;
  settings: Settings;
  hasItems: boolean;
  today?: string;
  date?: Date;
}): boolean {
  if (!params.hasItems) return false;
  const today = params.today ?? todayKey(params.date);
  if (params.schedule.weeklyReviewPendingDate) return true;
  if (!isWeeklyReviewDay(params.settings, params.date)) return false;
  return params.schedule.weeklyReviewCompletedDate !== today;
}

export function shouldBlockFreshOnWeeklyReview(params: {
  schedule: ScheduleState;
  settings: Settings;
  hasWeeklyItems: boolean;
  today?: string;
  date?: Date;
}): boolean {
  return shouldShowWeeklyReviewCard({
    schedule: params.schedule,
    settings: params.settings,
    hasItems: params.hasWeeklyItems,
    today: params.today,
    date: params.date,
  });
}

/** 进入周复习日且有题时写入 pending（幂等） */
export function ensureWeeklyReviewPending(
  schedule: ScheduleState,
  today = todayKey(),
): ScheduleState {
  if (schedule.weeklyReviewPendingDate) return schedule;
  return {
    ...schedule,
    weeklyReviewPendingDate: today,
  };
}

export function clearWeeklyReviewPending(
  schedule: ScheduleState,
  today = todayKey(),
): ScheduleState {
  return {
    ...schedule,
    weeklyReviewPendingDate: null,
    weeklyReviewCompletedDate: today,
  };
}

/**
 * fresh 提交后同步当前推送篇：
 * 以本课条文所属篇为准；进入新篇则改写 activePushChapterKey（旧篇退出每日推送）。
 */
export function syncActivePushChapterOnFresh(params: {
  schedule: ScheduleState;
  corpus: Corpus;
  sessionItems: CorpusItem[];
  chapterKey?: string;
}): ScheduleState {
  if (!isChapterDailyReviewCorpus(params.corpus.id)) {
    return params.schedule;
  }
  const key =
    params.chapterKey ??
    (params.sessionItems[0] ? chapterKeyOf(params.sessionItems[0]) : null);
  if (!key) return params.schedule;
  if (params.schedule.activePushChapterKey === key) {
    return params.schedule;
  }
  return {
    ...params.schedule,
    activePushChapterKey: key,
  };
}

/** 周复习涉及的篇名列表（有已学条的篇） */
export function listLearnedChapterKeys(params: {
  corpus: Corpus;
  mastery: ItemMastery[];
}): string[] {
  const learned = learnedIdSet(params.mastery, params.corpus.id);
  const keys: string[] = [];
  for (const group of groupByChapter(params.corpus.items)) {
    if (group.items.some((item) => learned.has(item.id))) {
      keys.push(group.chapter);
    }
  }
  return keys;
}
