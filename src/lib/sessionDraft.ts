import type {
  CorpusItem,
  DivisionMode,
  PracticeScope,
  ReciteMode,
  SessionKind,
} from "@/types/corpus";

/** 复习来源：旧近几日卡 / 当前篇每日任务 / 周复习日 */
export type ReviewSource = "legacy" | "chapterDaily" | "weeklyReview";

export type ActiveRecite = {
  corpusId: string;
  kind: SessionKind;
  mode: ReciteMode;
  items: CorpusItem[];
  reviewRange?: "1" | "2" | "3" | "7" | "all";
  /** 练习范围（kind=scope） */
  scope?: PracticeScope;
  /** 完整过滤池 id，供「再加一条」 */
  poolItemIds?: string[];
  shuffled?: boolean;
  /** 今日课划分方式（kind=fresh） */
  divisionMode?: DivisionMode;
  /** 今日涉及的篇名（篇章 fresh） */
  chapterKeys?: string[];
  /** 自动复习任务来源（提交时清周 pending 等） */
  reviewSource?: ReviewSource;
  /** 今日课召回的前一条 id（必背、不参与可省略） */
  recallItemIds?: string[];
};

const KEY = "corpus-recite:active";
const RESULT_KEY = "corpus-recite:last-result";
/** 篇章模式下可选的今日选篇（空=从头按序） */
const FRESH_CHAPTER_KEY = "corpus-recite:fresh-chapter";

export function setActiveRecite(value: ActiveRecite) {
  sessionStorage.setItem(KEY, JSON.stringify(value));
}

export function getActiveRecite(): ActiveRecite | null {
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ActiveRecite;
  } catch {
    return null;
  }
}

export function clearActiveRecite() {
  sessionStorage.removeItem(KEY);
}

export function setLastResultId(id: string) {
  sessionStorage.setItem(RESULT_KEY, id);
}

export function getLastResultId(): string | null {
  return sessionStorage.getItem(RESULT_KEY);
}

export function setFreshChapterPick(chapter: string | null) {
  if (!chapter) {
    sessionStorage.removeItem(FRESH_CHAPTER_KEY);
    return;
  }
  sessionStorage.setItem(FRESH_CHAPTER_KEY, chapter);
}

export function getFreshChapterPick(): string | null {
  return sessionStorage.getItem(FRESH_CHAPTER_KEY);
}

export function clearFreshChapterPick() {
  sessionStorage.removeItem(FRESH_CHAPTER_KEY);
}
