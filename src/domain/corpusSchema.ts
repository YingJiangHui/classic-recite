import {
  CORPUS_SCHEMA_VERSION,
  type Corpus,
  type CorpusItem,
  type CorpusPractice,
  type PracticeUnit,
} from "@/types/corpus";

export type CorpusValidation =
  { ok: true; corpus: Corpus } | { ok: false; errors: string[] };

const PRACTICE_UNITS: PracticeUnit[] = [
  "clause",
  "chapter",
  "nan",
  "herb",
  "formula",
];

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function parsePractice(
  raw: unknown,
  errors: string[],
): CorpusPractice | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object") {
    errors.push("practice 必须是对象");
    return undefined;
  }
  const data = raw as Record<string, unknown>;
  if (
    !isNonEmptyString(data.unit) ||
    !(PRACTICE_UNITS as string[]).includes(data.unit)
  ) {
    errors.push(
      `practice.unit 必须是 ${PRACTICE_UNITS.map((u) => `"${u}"`).join(" | ")}`,
    );
  }
  if (!isNonEmptyString(data.unitLabel)) {
    errors.push("practice.unitLabel 必须是非空字符串");
  }
  if (
    !Array.isArray(data.dailyCountOptions) ||
    data.dailyCountOptions.length === 0
  ) {
    errors.push("practice.dailyCountOptions 必须是非空数字数组");
  }
  const options = Array.isArray(data.dailyCountOptions)
    ? data.dailyCountOptions
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n > 0)
    : [];
  if (Array.isArray(data.dailyCountOptions) && options.length === 0) {
    errors.push("practice.dailyCountOptions 需包含正整数");
  }
  const dailyCountDefault = Number(data.dailyCountDefault);
  if (!Number.isInteger(dailyCountDefault) || dailyCountDefault <= 0) {
    errors.push("practice.dailyCountDefault 必须是正整数");
  }

  if (errors.some((e) => e.startsWith("practice."))) return undefined;

  return {
    unit: data.unit as PracticeUnit,
    unitLabel: String(data.unitLabel),
    dailyCountOptions: [...new Set(options)].sort((a, b) => a - b),
    dailyCountDefault,
    allowCustomDailyCount:
      data.allowCustomDailyCount === undefined
        ? true
        : Boolean(data.allowCustomDailyCount),
  };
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

  const practice = parsePractice(data.practice, errors);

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
      const formulas = Array.isArray(item.formulas)
        ? item.formulas
            .filter((f): f is string => typeof f === "string")
            .map((f) => f.trim())
            .filter(Boolean)
        : undefined;
      items.push({
        id: item.id,
        text: item.text,
        no: typeof item.no === "string" ? item.no : undefined,
        chapter: typeof item.chapter === "string" ? item.chapter : undefined,
        note: typeof item.note === "string" ? item.note : undefined,
        ...(formulas && formulas.length > 0 ? { formulas } : {}),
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
      ...(practice ? { practice } : {}),
    },
  };
}

export const CORPUS_TEMPLATE: Corpus = {
  schemaVersion: CORPUS_SCHEMA_VERSION,
  id: "example-corpus",
  title: "示例语料",
  practice: {
    unit: "clause",
    unitLabel: "条",
    dailyCountOptions: [1, 3, 5, 10],
    dailyCountDefault: 3,
    allowCustomDailyCount: true,
  },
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
      text: "太阳中风，阳浮而阴弱……桂枝汤主之。",
      formulas: [
        "桂枝三两，去皮 芍药三两 甘草二两，炙 生姜三两，切 大枣十二枚，擘",
        "右五味，㕮咀三味，以水七升，微火煮取三升，去滓……",
      ],
    },
  ],
};
