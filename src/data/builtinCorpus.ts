import { validateCorpus } from "@/domain/corpusSchema";
import type { Corpus } from "@/types/corpus";

export const BUILTIN_CORPUS_ID = "shanghan-song";
const BUILTIN_CORPUS_URL = "/samples/shanghan-song.json";

let cache: Corpus | null = null;
let loading: Promise<Corpus> | null = null;

export async function getBuiltinCorpus(): Promise<Corpus> {
  if (cache) return cache;
  if (!loading) {
    loading = (async () => {
      const res = await fetch(BUILTIN_CORPUS_URL);
      if (!res.ok) {
        throw new Error(`加载内置语料失败：${res.status}`);
      }
      const json: unknown = await res.json();
      const validated = validateCorpus(json);
      if (!validated.ok) {
        throw new Error(validated.errors.join("；"));
      }
      if (validated.corpus.id !== BUILTIN_CORPUS_ID) {
        throw new Error(`内置语料 id 应为 ${BUILTIN_CORPUS_ID}`);
      }
      cache = validated.corpus;
      return cache;
    })().finally(() => {
      loading = null;
    });
  }
  return loading;
}

export async function listBuiltinCorpora(): Promise<Corpus[]> {
  return [await getBuiltinCorpus()];
}
