const DIGIT_TO_CN: Record<string, string> = {
  "0": "零",
  "1": "一",
  "2": "二",
  "3": "三",
  "4": "四",
  "5": "五",
  "6": "六",
  "7": "七",
  "8": "八",
  "9": "九",
};

export type NormalizedText = {
  raw: string;
  normalized: string;
  /** normalized index -> raw index */
  map: number[];
};

export function normalizeText(raw: string): NormalizedText {
  const nfkc = raw.normalize("NFKC");
  let normalized = "";
  const map: number[] = [];

  for (let i = 0; i < nfkc.length; i += 1) {
    const ch = nfkc[i];
    if (/\s/u.test(ch)) continue;
    if (/[\p{P}\p{S}]/u.test(ch)) continue;

    const mapped = DIGIT_TO_CN[ch] ?? ch;
    for (const piece of mapped) {
      normalized += piece;
      map.push(i);
    }
  }

  return { raw: nfkc, normalized, map };
}

/** Split an item by punctuation into short sentences, keeping punctuation with each piece. */
export function splitSentences(text: string): string[] {
  // 去掉异文标记再分句，避免 #{} 干扰
  const cleaned = text.replace(/#\{\d+>[^}]+\}|#\{\d+-\}/g, "");
  const parts = cleaned.match(
    /[^。！？；，、：:；;,.!?]+[。！？；，、：:；;,.!?]?/gu,
  );
  if (!parts) return cleaned.trim() ? [cleaned.trim()] : [];
  return parts.map((p) => p.trim()).filter(Boolean);
}
