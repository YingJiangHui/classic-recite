import { normalizeText, splitSentences } from "@/domain/normalize";
import { buildPassage } from "@/domain/score";
import { listPlainForms, stripMarkers } from "@/domain/textVariant";
import type { CorpusItem } from "@/types/corpus";

export type HintChip = {
  key: string;
  itemId: string;
  sentenceIndex: number;
  text: string;
};

/** 全文句序列（与背诵页 chips 顺序一致） */
export function listHintChips(items: CorpusItem[]): HintChip[] {
  return items.flatMap((item) =>
    splitSentences(stripMarkers(item.text)).map((text, sentenceIndex) => ({
      key: `${item.id}:${sentenceIndex}`,
      itemId: item.id,
      sentenceIndex,
      text,
    })),
  );
}

function commonPrefixLength(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i += 1;
  return i;
}

function bestProgress(
  items: CorpusItem[],
  draftNorm: string,
): {
  progress: number;
  plainForms: string[];
} {
  const formLists = items.map((item) => listPlainForms(item.text));
  // 轻量：逐条选与 draft 前缀最匹配的形（贪心）
  let consumed = 0;
  const plainForms: string[] = [];
  for (const forms of formLists) {
    let bestForm = forms[0] ?? "";
    let best = -1;
    for (const form of forms) {
      const n = normalizeText(form).normalized;
      const pref = commonPrefixLength(
        n,
        draftNorm.slice(consumed, consumed + n.length + 8),
      );
      // 也比整段剩余前缀
      const pref2 = commonPrefixLength(n, draftNorm.slice(consumed));
      const score = Math.max(pref, pref2);
      if (score > best) {
        best = score;
        bestForm = form;
      }
    }
    plainForms.push(bestForm);
    consumed += normalizeText(bestForm).normalized.length;
  }
  const passage = buildPassage(items, plainForms);
  const progress = commonPrefixLength(passage.normalized, draftNorm);
  return { progress, plainForms };
}

/**
 * 根据默写进度选择下一句提示 key。
 * 可限定 itemId（逐条模式）。
 */
export function nextHintKey(params: {
  items: CorpusItem[];
  draft: string;
  revealed: Set<string>;
  itemId?: string;
}): string | null {
  const scopeItems = params.itemId
    ? params.items.filter((i) => i.id === params.itemId)
    : params.items;
  const chips = listHintChips(scopeItems);
  if (chips.length === 0) return null;

  const firstUnrevealedFrom = (start: number): string | null => {
    for (let i = Math.max(0, start); i < chips.length; i += 1) {
      if (!params.revealed.has(chips[i].key)) return chips[i].key;
    }
    return null;
  };

  const draftNorm = normalizeText(params.draft).normalized;
  const { progress, plainForms } = bestProgress(scopeItems, draftNorm);
  const passage = buildPassage(scopeItems, plainForms);
  if (!passage.normalized) return firstUnrevealedFrom(0);

  if (progress >= passage.normalized.length) {
    return firstUnrevealedFrom(0);
  }

  let chipIndex = 0;
  for (const segment of passage.segments) {
    let offset = segment.start;
    for (let s = 0; s < segment.sentences.length; s += 1) {
      const sn = normalizeText(segment.sentences[s]).normalized;
      const start = offset;
      const end = offset + sn.length;
      if (progress >= start && progress < end) {
        return firstUnrevealedFrom(chipIndex);
      }
      offset = end;
      chipIndex += 1;
    }
  }

  return firstUnrevealedFrom(0);
}

export function hintTextForKey(
  items: CorpusItem[],
  key: string,
): string | null {
  const chip = listHintChips(items).find((c) => c.key === key);
  return chip?.text ?? null;
}
