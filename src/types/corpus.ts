export const CORPUS_SCHEMA_VERSION = "1.0";

export type CorpusItem = {
  id: string;
  no?: string;
  chapter?: string;
  text: string;
  note?: string;
  /**
   * 附属方剂原文（药味、煎服法等），仅供先读展开查阅，不参与背诵评分。
   */
  formulas?: string[];
};

/** 背诵单位：条辩 / 整篇 / 难 / 药味 / 方证 */
export type PracticeUnit = "clause" | "chapter" | "nan" | "herb" | "formula";

/** 写入每本语料 JSON 的练习配置 */
export type CorpusPractice = {
  unit: PracticeUnit;
  /** 展示用：条 / 篇 / 难 / 味 / 方 */
  unitLabel: string;
  dailyCountOptions: number[];
  dailyCountDefault: number;
  /** 是否允许自定义数量，默认 true */
  allowCustomDailyCount?: boolean;
};

export type Corpus = {
  schemaVersion: string;
  id: string;
  title: string;
  items: CorpusItem[];
  practice?: CorpusPractice;
};

export type ColorMode = "light" | "dark" | "system";

/** 划分方式：顺序按条 / 按篇章（预留标签） */
export type DivisionMode = "sequential" | "chapter"; // | "tags"

export type Settings = {
  dailyNewCount: number;
  activeCorpusId: string | null;
  /** 外观：浅色 / 暗夜 / 跟随系统 */
  colorMode: ColorMode;
  /** 各语料各自的每日记忆量 */
  dailyNewCountByCorpus?: Record<string, number>;
  /** 当前启用语料的划分方式 */
  divisionMode: DivisionMode;
  /** 各语料各自的划分方式 */
  divisionModeByCorpus?: Record<string, DivisionMode>;
  /**
   * 周复习日：0=周日 … 6=周六，默认 0。
   * 伤寒/金匮在该日推送「历史已学篇 + 当前篇已学」且不背新。
   */
  weeklyReviewWeekday: number;
  /**
   * 前缀连续全对可省略所需的全对日数：3 | 5 | 7，默认 3。
   */
  omitMasteredStreakDays: 3 | 5 | 7;
};

export type ItemMastery = {
  itemId: string;
  corpusId: string;
  checkInDates: string[];
  perfectCount: number;
  /**
   * 默写/语音「当日末次全对」的日期列表（YYYY-MM-DD）。
   * 同日末次未全对会剔除当日。
   */
  perfectDates?: string[];
  lastSubmittedAt: string | null;
};

export type HintSpan = {
  itemId: string;
  sentenceIndex: number;
  text: string;
};

export type ErrorSpan = {
  itemId: string;
  kind: "missing" | "extra";
  text: string;
};

/** 对照片段：same 原文一致；missing 漏写；extra 多写 */
export type ComparePart = {
  kind: "same" | "missing" | "extra";
  text: string;
};

export type ItemSessionResult = {
  itemId: string;
  originalText: string;
  reached: boolean;
  hintCount: number;
  hintSpans: HintSpan[];
  errorSpans: ErrorSpan[];
  compareParts: ComparePart[];
  alignmentRate: number;
  perfect: boolean;
  selfAssessed: boolean;
};

export type SessionKind = "fresh" | "review" | "full" | "scope";

export type ReciteMode = "write" | "recall" | "voice";

/** 练习范围过滤器：篇章先行，标签/自定义集以后扩展 */
export type PracticeScope =
  { type: "chapter"; chapter: string } | { type: "all" };

export type ReciteSession = {
  id: string;
  corpusId: string;
  kind: SessionKind;
  mode: ReciteMode;
  itemIds: string[];
  startedAt: string;
  submittedAt: string;
  durationMs: number;
  results: ItemSessionResult[];
  newPerfectCount: number;
  /** scope 课时记录范围，便于结果页展示 */
  scope?: PracticeScope;
};

export type ScheduleState = {
  corpusId: string;
  nextItemIndex: number;
  pendingItemIds: string[];
  streak: number;
  lastFreshDay: string | null;
  /** 篇章模式：groupByChapter 下标游标 */
  nextChapterIndex: number;
  /** 篇章模式：未完成篇名 */
  pendingChapterKeys: string[];
  /** 伤寒/金匮：每日复习推送所属当前篇；null=无每日推送 */
  activePushChapterKey: string | null;
  /** 周复习未完成时记下触发日 YYYY-MM-DD，过日仍续显直到完成 */
  weeklyReviewPendingDate: string | null;
  /** 最近一次完成周复习的日期；用于同日完成后不再弹出 */
  weeklyReviewCompletedDate: string | null;
};

export type AppExport = {
  version: 1;
  exportedAt: string;
  corpora: Corpus[];
  settings: Settings;
  scheduleByCorpus: Record<string, ScheduleState>;
  mastery: ItemMastery[];
  sessions: ReciteSession[];
};
