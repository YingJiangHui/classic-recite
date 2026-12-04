import { normalizeText, splitSentences } from "@/domain/normalize";
import { buildPassage } from "@/domain/score";
import type { CorpusItem } from "@/types/corpus";

export type HintChip = {
  key: string;
  itemId: string;
  sentenceIndex: number;
};

/** 全文句序列（与背诵页 chips 顺序一致） */
export function listHintChips(items: CorpusItem[]): HintChip[] {
  return items.flatMap((item) =>
    splitSentences(item.text).map((_text, sentenceIndex) => ({
      key: `${item.id}:${sentenceIndex}`,
      itemId: item.id,
      sentenceIndex,
    })),
  );
}

function commonPrefixLength(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i += 1;
  return i;
}

/**
 * 根据默写进度选择下一句提示 key。
 * 公共前缀末尾落在未写完的句内 → 提示该句；恰在句末 → 提示下一句。
 */
export function nextHintKey(params: {
  items: CorpusItem[];
  draft: string;
  revealed: Set<string>;
}): string | null {
  const chips = listHintChips(params.items);
  if (chips.length === 0) return null;

  const firstUnrevealedFrom = (start: number): string | null => {
    for (let i = Math.max(0, start); i < chips.length; i += 1) {
      if (!params.revealed.has(chips[i].key)) return chips[i].key;
    }
    return null;
  };

  const passage = buildPassage(params.items);
  if (!passage.normalized) return firstUnrevealedFrom(0);

  const draftNorm = normalizeText(params.draft).normalized;
  const progress = commonPrefixLength(passage.normalized, draftNorm);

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
      // progress ∈ [start, end) → 卡在本句；progress === end → 落到下一句
      if (progress >= start && progress < end) {
        return firstUnrevealedFrom(chipIndex);
      }
      offset = end;
      chipIndex += 1;
    }
  }

  return firstUnrevealedFrom(0);
}
