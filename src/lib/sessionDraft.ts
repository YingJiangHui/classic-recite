import type {
  CorpusItem,
  PracticeScope,
  ReciteMode,
  SessionKind,
} from "@/types/corpus";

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
};

const KEY = "corpus-recite:active";
const RESULT_KEY = "corpus-recite:last-result";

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
