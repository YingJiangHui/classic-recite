import type { OmitMasteredStreakDays } from "@/domain/schedule";
import type { CorpusItem, ItemMastery } from "@/types/corpus";

/** 该条是否达到「可省略」所需的全对日数 */
export function isOmitEligible(
  mastery: ItemMastery[],
  itemId: string,
  n: OmitMasteredStreakDays,
): boolean {
  const row = mastery.find((m) => m.itemId === itemId);
  if (!row) return false;
  const dates = row.perfectDates;
  if (dates && dates.length > 0) return dates.length >= n;
  // 旧数据无 perfectDates：用 perfectCount 过渡
  return row.perfectCount >= n;
}

/**
 * 本课条目顺序下，从第一项起连续可省略的条数。
 * 遇未达标即断，其后即使达标也不计入。
 */
export function leadingOmitCount(
  items: CorpusItem[],
  mastery: ItemMastery[],
  n: OmitMasteredStreakDays,
): number {
  let count = 0;
  for (const item of items) {
    if (!isOmitEligible(mastery, item.id, n)) break;
    count += 1;
  }
  return count;
}

export function applyLeadingOmit(
  items: CorpusItem[],
  mastery: ItemMastery[],
  n: OmitMasteredStreakDays,
  skipOmit: boolean,
): { omitted: CorpusItem[]; remaining: CorpusItem[] } {
  if (skipOmit || items.length === 0) {
    return { omitted: [], remaining: items };
  }
  const lead = leadingOmitCount(items, mastery, n);
  // 不可把整课全部省略光：至少留 1 条
  const omitN = lead >= items.length ? Math.max(0, items.length - 1) : lead;
  return {
    omitted: items.slice(0, omitN),
    remaining: items.slice(omitN),
  };
}
