import type { CorpusItem, ReciteMode, SessionKind } from "@/types/corpus";

export type ActiveRecite = {
  corpusId: string;
  kind: SessionKind;
  mode: ReciteMode;
  items: CorpusItem[];
  reviewRange?: "1" | "2" | "3" | "7" | "all";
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
