import { validateCorpus } from "@/domain/corpusSchema";
import { classicIdFromCorpusId } from "@/theme/classics";
import type { Corpus } from "@/types/corpus";

export type BuiltinCorpusMeta = {
  id: string;
  url: string;
  title: string;
};

/** 内置语料清单（应用磁盘 / public/samples） */
export const BUILTIN_CORPORA: BuiltinCorpusMeta[] = [
  {
    id: "shanghan-song",
    url: "/samples/shanghan-song.json",
    title: "宋本伤寒论",
  },
  {
    id: "suwen",
    url: "/samples/suwen.json",
    title: "黄帝内经·素问",
  },
];

/** @deprecated 兼容旧调用：默认伤寒 */
export const BUILTIN_CORPUS_ID = BUILTIN_CORPORA[0].id;

const DEFAULT_ACTIVE_CORPUS_ID = BUILTIN_CORPORA[0].id;

const cache = new Map<string, Corpus>();
const loading = new Map<string, Promise<Corpus>>();

export function isBuiltinCorpusId(id: string | null | undefined): boolean {
  return Boolean(id && BUILTIN_CORPORA.some((c) => c.id === id));
}

export function defaultBuiltinCorpusId(): string {
  return DEFAULT_ACTIVE_CORPUS_ID;
}

async function loadCorpus(meta: BuiltinCorpusMeta): Promise<Corpus> {
  const hit = cache.get(meta.id);
  if (hit) return hit;

  let pending = loading.get(meta.id);
  if (!pending) {
    pending = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20_000);
      try {
        const res = await fetch(meta.url, { signal: controller.signal });
        if (!res.ok) {
          throw new Error(`加载内置语料失败：${meta.id} (${res.status})`);
        }
        const json: unknown = await res.json();
        const validated = validateCorpus(json);
        if (!validated.ok) {
          throw new Error(validated.errors.join("；"));
        }
        if (validated.corpus.id !== meta.id) {
          throw new Error(`内置语料 id 应为 ${meta.id}`);
        }
        cache.set(meta.id, validated.corpus);
        return validated.corpus;
      } catch (error) {
        const aborted =
          (error instanceof DOMException || error instanceof Error) &&
          error.name === "AbortError";
        throw aborted ? new Error(`加载内置语料超时：${meta.id}`) : error;
      } finally {
        clearTimeout(timer);
      }
    })().finally(() => {
      loading.delete(meta.id);
    });
    loading.set(meta.id, pending);
  }
  return pending;
}

export async function getBuiltinCorpus(id?: string): Promise<Corpus> {
  const targetId = id && isBuiltinCorpusId(id) ? id : DEFAULT_ACTIVE_CORPUS_ID;
  const meta = BUILTIN_CORPORA.find((c) => c.id === targetId)!;
  return loadCorpus(meta);
}

export async function listBuiltinCorpora(): Promise<Corpus[]> {
  return Promise.all(BUILTIN_CORPORA.map((meta) => loadCorpus(meta)));
}

export function classicForCorpusId(corpusId: string) {
  return classicIdFromCorpusId(corpusId);
}
