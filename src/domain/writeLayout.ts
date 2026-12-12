import { normalizeText } from "@/domain/normalize";
import { listPlainForms, stripMarkers } from "@/domain/textVariant";
import type { CorpusItem } from "@/types/corpus";

export type WriteLayout = "passage" | "clauses";

export const WRITE_LAYOUT_STORAGE_KEY = "corpus-recite:write-layout";

export function loadWriteLayout(): WriteLayout {
  if (typeof window === "undefined") return "passage";
  try {
    const raw = window.localStorage.getItem(WRITE_LAYOUT_STORAGE_KEY);
    if (raw === "clauses" || raw === "passage") return raw;
  } catch {
    /* ignore */
  }
  return "passage";
}

export function saveWriteLayout(layout: WriteLayout): void {
  try {
    window.localStorage.setItem(WRITE_LAYOUT_STORAGE_KEY, layout);
  } catch {
    /* ignore */
  }
}

/** 逐条草稿拼成整篇（无分隔） */
export function mergeClauseDrafts(drafts: string[]): string {
  return drafts
    .map((d) => d.trim())
    .filter(Boolean)
    .join("");
}

/**
 * 按各条最佳形的归一化长度，把整篇草稿切成逐条。
 * 无法对齐时返回 null（调用方保留两侧状态）。
 */
export function trySplitPassageDraft(
  draft: string,
  items: CorpusItem[],
): string[] | null {
  if (items.length === 0) return [];
  if (!draft.trim()) return items.map(() => "");

  const draftNorm = normalizeText(draft).normalized;
  const plainForms: string[] = [];
  let cursor = 0;
  for (const item of items) {
    const forms = listPlainForms(item.text);
    let best = forms[0] ?? stripMarkers(item.text);
    let bestScore = -1;
    for (const form of forms) {
      const n = normalizeText(form).normalized;
      const slice = draftNorm.slice(cursor, cursor + n.length);
      let score = 0;
      const lim = Math.min(n.length, slice.length);
      for (let i = 0; i < lim; i += 1) {
        if (n[i] === slice[i]) score += 1;
      }
      // 也允许更短剩余
      const rest = draftNorm.slice(cursor);
      let score2 = 0;
      const lim2 = Math.min(n.length, rest.length);
      for (let i = 0; i < lim2; i += 1) {
        if (n[i] === rest[i]) score2 += 1;
      }
      const s = Math.max(score, score2);
      if (s > bestScore) {
        bestScore = s;
        best = form;
      }
    }
    plainForms.push(best);
    cursor += normalizeText(best).normalized.length;
  }

  const lengths = plainForms.map((p) => normalizeText(p).normalized.length);
  const total = lengths.reduce((a, b) => a + b, 0);
  if (total === 0) return items.map(() => "");

  // 按归一化长度切 raw draft（跳过空白标点与 normalize 一致）
  const parts: string[] = [];
  let rawIndex = 0;
  const nfkc = draft.normalize("NFKC");
  for (const len of lengths) {
    let need = len;
    const start = rawIndex;
    while (rawIndex < nfkc.length && need > 0) {
      const ch = nfkc[rawIndex];
      rawIndex += 1;
      if (/\s/u.test(ch)) continue;
      if (/[\p{P}\p{S}]/u.test(ch)) continue;
      need -= 1;
    }
    parts.push(nfkc.slice(start, rawIndex));
  }
  // 余下并入末条
  if (rawIndex < nfkc.length && parts.length > 0) {
    parts[parts.length - 1] += nfkc.slice(rawIndex);
  }
  return parts.length === items.length ? parts : null;
}

export function emptyClauseDrafts(n: number): string[] {
  return Array.from({ length: n }, () => "");
}
