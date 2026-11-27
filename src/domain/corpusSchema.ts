import { CORPUS_SCHEMA_VERSION, type Corpus, type CorpusItem } from "@/types/corpus";

export type CorpusValidation =
  | { ok: true; corpus: Corpus }
  | { ok: false; errors: string[] };

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateCorpus(input: unknown): CorpusValidation {
  const errors: string[] = [];
  if (!input || typeof input !== "object") {
    return { ok: false, errors: ["根对象必须是 JSON object"] };
  }
  const data = input as Record<string, unknown>;

  if (data.schemaVersion !== CORPUS_SCHEMA_VERSION) {
    errors.push(`schemaVersion 必须是 "${CORPUS_SCHEMA_VERSION}"`);
  }
  if (!isNonEmptyString(data.id)) errors.push("id 必须是非空字符串");
  if (!isNonEmptyString(data.title)) errors.push("title 必须是非空字符串");
  if (!Array.isArray(data.items) || data.items.length === 0) {
    errors.push("items 必须是非空数组");
  }

  const ids = new Set<string>();
  const items: CorpusItem[] = [];

  if (Array.isArray(data.items)) {
    data.items.forEach((raw, index) => {
      if (!raw || typeof raw !== "object") {
        errors.push(`items[${index}] 必须是对象`);
        return;
      }
      const item = raw as Record<string, unknown>;
      if (!isNonEmptyString(item.id)) {
        errors.push(`items[${index}].id 必须是非空字符串`);
        return;
      }
      if (ids.has(item.id)) {
        errors.push(`重复的 id: ${item.id}`);
      }
      ids.add(item.id);
      if (!isNonEmptyString(item.text)) {
        errors.push(`items[${index}].text 不能为空`);
        return;
      }
      items.push({
        id: item.id,
        text: item.text,
        no: typeof item.no === "string" ? item.no : undefined,
        chapter: typeof item.chapter === "string" ? item.chapter : undefined,
        note: typeof item.note === "string" ? item.note : undefined,
      });
    });
  }

  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    corpus: {
      schemaVersion: CORPUS_SCHEMA_VERSION,
      id: String(data.id),
      title: String(data.title),
      items,
    },
  };
}

export const CORPUS_TEMPLATE: Corpus = {
  schemaVersion: CORPUS_SCHEMA_VERSION,
  id: "example-corpus",
  title: "示例语料",
  items: [
    {
      id: "item-1",
      no: "1",
      chapter: "辨太阳病脉证并治上",
      text: "太阳之为病，脉浮，头项强痛而恶寒。",
      note: "提纲证。背诵时默认不展示。",
    },
    {
      id: "item-2",
      no: "2",
      chapter: "辨太阳病脉证并治上",
      text: "太阳病，发热，汗出，恶风，脉缓者，名为中风。",
    },
  ],
};
