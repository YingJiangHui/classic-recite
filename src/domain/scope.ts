import type { Corpus, CorpusItem, PracticeScope } from "@/types/corpus";

export const UNCHAPTERED_LABEL = "未分篇";

export type ScopeLimitOption = number | "all";

export type ChapterGroup = {
  chapter: string;
  items: CorpusItem[];
};

/** 按 chapter 分组，保持语料中首次出现顺序 */
export function groupByChapter(items: CorpusItem[]): ChapterGroup[] {
  const order: string[] = [];
  const map = new Map<string, CorpusItem[]>();

  for (const item of items) {
    const key =
      typeof item.chapter === "string" && item.chapter.trim()
        ? item.chapter.trim()
        : UNCHAPTERED_LABEL;
    if (!map.has(key)) {
      map.set(key, []);
      order.push(key);
    }
    map.get(key)!.push(item);
  }

  return order.map((chapter) => ({
    chapter,
    items: map.get(chapter)!,
  }));
}

export function applyScope(corpus: Corpus, scope: PracticeScope): CorpusItem[] {
  if (scope.type === "all") return [...corpus.items];
  if (scope.type === "chapter") {
    if (scope.chapter === UNCHAPTERED_LABEL) {
      return corpus.items.filter(
        (item) => !item.chapter || !item.chapter.trim(),
      );
    }
    return corpus.items.filter((item) => item.chapter === scope.chapter);
  }
  return [];
}

export function scopeLabel(scope: PracticeScope): string {
  if (scope.type === "all") return "全书";
  if (scope.type === "chapter") return scope.chapter;
  return "练习范围";
}

function shuffleInPlace<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/** 从过滤池取本课条目：可选截断与乱序 */
export function pickFromPool(params: {
  pool: CorpusItem[];
  limit?: number | "all";
  shuffle?: boolean;
}): CorpusItem[] {
  const ordered = params.shuffle
    ? shuffleInPlace([...params.pool])
    : [...params.pool];
  if (params.limit === undefined || params.limit === "all") return ordered;
  return ordered.slice(0, Math.max(0, params.limit));
}

/**
 * 再加一条：在 pool 中接续当前课最后一条之后的下一条。
 * 例如当前到第 6 条，应加第 7 条，而不是回填池首未选中的第 1 条。
 */
export function nextItemFromPool(params: {
  pool: CorpusItem[];
  current: CorpusItem[];
}): CorpusItem | null {
  const selected = new Set(params.current.map((item) => item.id));
  if (params.current.length === 0) {
    return params.pool.find((item) => !selected.has(item.id)) ?? null;
  }

  const lastId = params.current[params.current.length - 1]?.id;
  const lastIdx = params.pool.findIndex((item) => item.id === lastId);
  const start = lastIdx >= 0 ? lastIdx + 1 : 0;

  for (let i = start; i < params.pool.length; i += 1) {
    const item = params.pool[i];
    if (!selected.has(item.id)) return item;
  }
  return null;
}

export function resolveLimitCount(
  poolSize: number,
  limit: ScopeLimitOption,
): number {
  if (limit === "all") return poolSize;
  return Math.min(poolSize, limit);
}
