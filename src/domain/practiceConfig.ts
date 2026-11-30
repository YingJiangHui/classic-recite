import type { Corpus, CorpusPractice, PracticeUnit } from "@/types/corpus";

const FALLBACK_BY_UNIT: Record<PracticeUnit, CorpusPractice> = {
  clause: {
    unit: "clause",
    unitLabel: "条",
    dailyCountOptions: [1, 3, 5, 10],
    dailyCountDefault: 3,
    allowCustomDailyCount: true,
  },
  formula: {
    unit: "formula",
    unitLabel: "方",
    dailyCountOptions: [1, 3, 5, 10],
    dailyCountDefault: 3,
    allowCustomDailyCount: true,
  },
  chapter: {
    unit: "chapter",
    unitLabel: "篇",
    dailyCountOptions: [1, 3, 5],
    dailyCountDefault: 1,
    allowCustomDailyCount: true,
  },
  nan: {
    unit: "nan",
    unitLabel: "难",
    dailyCountOptions: [1, 3, 5],
    dailyCountDefault: 1,
    allowCustomDailyCount: true,
  },
  herb: {
    unit: "herb",
    unitLabel: "味",
    dailyCountOptions: [1, 3, 5],
    dailyCountDefault: 1,
    allowCustomDailyCount: true,
  },
};

/** 按语料 id 推断默认单位（无 practice 字段时） */
function inferUnit(corpusId: string): PracticeUnit {
  if (corpusId.includes("suwen") || corpusId.includes("neijing")) {
    return "chapter";
  }
  if (corpusId.includes("nanjing")) return "nan";
  if (corpusId.includes("bencao")) return "herb";
  if (corpusId.includes("jingui") || corpusId.includes("jinkui")) {
    return "formula";
  }
  return "clause";
}

export function resolvePracticeConfig(corpus: Corpus): CorpusPractice {
  const inferred = FALLBACK_BY_UNIT[inferUnit(corpus.id)];
  const raw = corpus.practice;
  if (!raw) return inferred;

  const options = Array.isArray(raw.dailyCountOptions)
    ? raw.dailyCountOptions
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n > 0)
    : inferred.dailyCountOptions;

  const dailyCountOptions =
    options.length > 0
      ? [...new Set(options)].sort((a, b) => a - b)
      : inferred.dailyCountOptions;

  let dailyCountDefault = Number(raw.dailyCountDefault);
  if (!Number.isInteger(dailyCountDefault) || dailyCountDefault <= 0) {
    dailyCountDefault = inferred.dailyCountDefault;
  }

  return {
    unit: raw.unit || inferred.unit,
    unitLabel:
      typeof raw.unitLabel === "string" && raw.unitLabel.trim()
        ? raw.unitLabel.trim()
        : inferred.unitLabel,
    dailyCountOptions,
    dailyCountDefault,
    allowCustomDailyCount: raw.allowCustomDailyCount !== false,
  };
}

export function clampDailyCount(
  value: number,
  practice: CorpusPractice,
): number {
  if (!Number.isInteger(value) || value <= 0) return practice.dailyCountDefault;
  if (practice.allowCustomDailyCount !== false) return value;
  if (practice.dailyCountOptions.includes(value)) return value;
  return practice.dailyCountDefault;
}
