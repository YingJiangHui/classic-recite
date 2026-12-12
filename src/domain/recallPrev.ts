import type { Corpus, CorpusItem } from "@/types/corpus";

/** 今日课队列前插入全书上一文，用于连续性召回 */
export function withRecallPrevItem(
  corpus: Corpus,
  items: CorpusItem[],
): { items: CorpusItem[]; recallItemIds: string[] } {
  if (items.length === 0) return { items: [], recallItemIds: [] };
  const firstId = items[0].id;
  const idx = corpus.items.findIndex((item) => item.id === firstId);
  if (idx <= 0) return { items: [...items], recallItemIds: [] };
  const prev = corpus.items[idx - 1];
  if (items.some((item) => item.id === prev.id)) {
    return { items: [...items], recallItemIds: [prev.id] };
  }
  return {
    items: [prev, ...items],
    recallItemIds: [prev.id],
  };
}
