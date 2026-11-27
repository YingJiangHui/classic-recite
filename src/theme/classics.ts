export const CLASSIC_IDS = [
  "neijing",
  "shanghan",
  "jingui",
  "nanjing",
  "bencao",
] as const;

export type ClassicId = (typeof CLASSIC_IDS)[number];

export const COLOR_MODES = ["light", "dark", "system"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

export const DEFAULT_CLASSIC_ID: ClassicId = "shanghan";
export const DEFAULT_COLOR_MODE: ColorMode = "system";

export const CLASSIC_LABEL: Record<ClassicId, string> = {
  neijing: "内经",
  shanghan: "伤寒论",
  jingui: "金匮要略",
  nanjing: "难经",
  bencao: "本草",
};

/** corpus id → classic theme id */
const CORPUS_CLASSIC_MAP: Record<string, ClassicId> = {
  "shanghan-song": "shanghan",
  shanghan: "shanghan",
  neijing: "neijing",
  suwen: "neijing",
  jingui: "jingui",
  nanjing: "nanjing",
  bencao: "bencao",
};

export function classicIdFromCorpusId(
  corpusId: string | null | undefined,
): ClassicId {
  if (!corpusId) return DEFAULT_CLASSIC_ID;
  if (corpusId in CORPUS_CLASSIC_MAP) return CORPUS_CLASSIC_MAP[corpusId];
  if (corpusId.includes("shanghan")) return "shanghan";
  if (corpusId.includes("neijing") || corpusId.includes("suwen"))
    return "neijing";
  if (corpusId.includes("jingui") || corpusId.includes("jinkui"))
    return "jingui";
  if (corpusId.includes("nanjing")) return "nanjing";
  if (corpusId.includes("bencao")) return "bencao";
  return DEFAULT_CLASSIC_ID;
}

export function isColorMode(value: unknown): value is ColorMode {
  return (
    typeof value === "string" &&
    (COLOR_MODES as readonly string[]).includes(value)
  );
}

export function resolveDark(mode: ColorMode, prefersDark = false): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  return prefersDark;
}

export const COLOR_MODE_STORAGE_KEY = "corpus-recite:colorMode";
export const CLASSIC_STORAGE_KEY = "corpus-recite:classic";
