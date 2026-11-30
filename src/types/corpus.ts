export const CORPUS_SCHEMA_VERSION = "1.0";

export type CorpusItem = {
  id: string;
  no?: string;
  chapter?: string;
  text: string;
  note?: string;
};

export type Corpus = {
  schemaVersion: string;
  id: string;
  title: string;
  items: CorpusItem[];
};

export type ColorMode = "light" | "dark" | "system";

export type Settings = {
  dailyNewCount: number;
  activeCorpusId: string | null;
  /** 外观：浅色 / 暗夜 / 跟随系统 */
  colorMode: ColorMode;
};

export type ItemMastery = {
  itemId: string;
  corpusId: string;
  checkInDates: string[];
  perfectCount: number;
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
