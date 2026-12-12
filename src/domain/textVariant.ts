import { normalizeText } from "@/domain/normalize";

export type VariantOp =
  | { kind: "replace"; start: number; n: number; replacement: string }
  | { kind: "omit"; start: number; n: number };

export type DisplaySpan =
  | { kind: "text"; text: string }
  | {
      kind: "replace";
      text: string;
      replacement: string;
    }
  | { kind: "omit"; text: string };

const MARKER_RE = /#\{(\d+)>([^}]+)\}|#\{(\d+)-\}/g;

export type ParsedVariants = {
  /** 去掉标记后的正文（保留可替换/可删的原文 n 字） */
  plain: string;
  ops: VariantOp[];
};

/** 解析 `#{n>c}` / `#{n-}` */
export function parseVariants(raw: string): ParsedVariants {
  const ops: VariantOp[] = [];
  let plain = "";
  let last = 0;
  const re = new RegExp(MARKER_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    plain += raw.slice(last, m.index);
    const isReplace = m[1] != null;
    const n = Number(isReplace ? m[1] : m[3]);
    if (!Number.isInteger(n) || n <= 0) {
      last = re.lastIndex;
      continue;
    }
    const start = plain.length - n;
    if (start < 0) {
      last = re.lastIndex;
      continue;
    }
    if (isReplace) {
      ops.push({
        kind: "replace",
        start,
        n,
        replacement: m[2] ?? "",
      });
    } else {
      ops.push({ kind: "omit", start, n });
    }
    last = re.lastIndex;
  }
  plain += raw.slice(last);
  return { plain, ops };
}

/** 仅去掉标记，保留全部原文用字 */
export function stripMarkers(raw: string): string {
  return parseVariants(raw).plain;
}

function applyOps(
  plain: string,
  ops: VariantOp[],
  applyMask: boolean[],
): string {
  const steps = ops
    .map((op, i) => ({ op, apply: applyMask[i] === true }))
    .filter((s) => s.apply)
    .sort((a, b) => b.op.start - a.op.start);
  let s = plain;
  for (const { op } of steps) {
    if (op.kind === "replace") {
      s = s.slice(0, op.start) + op.replacement + s.slice(op.start + op.n);
    } else {
      s = s.slice(0, op.start) + s.slice(op.start + op.n);
    }
  }
  return s;
}

/** 条目所有合法原文形（未 normalize） */
export function listPlainForms(raw: string): string[] {
  const { plain, ops } = parseVariants(raw);
  if (ops.length === 0) return [plain];
  const total = 1 << ops.length;
  const out: string[] = [];
  const seen = new Set<string>();
  for (let mask = 0; mask < total; mask += 1) {
    const applyMask = ops.map((_, i) => ((mask >> i) & 1) === 1);
    const form = applyOps(plain, ops, applyMask);
    if (!seen.has(form)) {
      seen.add(form);
      out.push(form);
    }
  }
  return out.length > 0 ? out : [plain];
}

export function listNormalizedForms(raw: string): string[] {
  return [
    ...new Set(
      listPlainForms(raw)
        .map((f) => normalizeText(f).normalized)
        .filter(Boolean),
    ),
  ];
}

/** 渲染用片段（按 plain 坐标切分） */
export function toDisplaySpans(raw: string): DisplaySpan[] {
  const { plain, ops } = parseVariants(raw);
  if (ops.length === 0) {
    return plain ? [{ kind: "text", text: plain }] : [];
  }
  const sorted = [...ops].sort((a, b) => a.start - b.start);
  const spans: DisplaySpan[] = [];
  let cursor = 0;
  for (const op of sorted) {
    if (op.start < cursor) continue;
    if (op.start > cursor) {
      spans.push({ kind: "text", text: plain.slice(cursor, op.start) });
    }
    const text = plain.slice(op.start, op.start + op.n);
    if (op.kind === "replace") {
      spans.push({ kind: "replace", text, replacement: op.replacement });
    } else {
      spans.push({ kind: "omit", text });
    }
    cursor = op.start + op.n;
  }
  if (cursor < plain.length) {
    spans.push({ kind: "text", text: plain.slice(cursor) });
  }
  return spans;
}

const MAX_PASSAGE_FORMS = 16;

/** 各条合法形笛卡尔积（截断），用于整篇评分 */
export function enumeratePassageForms(texts: string[]): string[][] {
  const perItem = texts.map((t) => {
    const forms = listPlainForms(t);
    return forms.length > 0 ? forms : [""];
  });
  let combos: string[][] = [[]];
  for (const forms of perItem) {
    const next: string[][] = [];
    for (const prefix of combos) {
      for (const f of forms) {
        next.push([...prefix, f]);
        if (next.length >= MAX_PASSAGE_FORMS) break;
      }
      if (next.length >= MAX_PASSAGE_FORMS) break;
    }
    combos = next.length > 0 ? next : combos;
    if (combos.length >= MAX_PASSAGE_FORMS) {
      combos = combos.slice(0, MAX_PASSAGE_FORMS);
      break;
    }
  }
  return combos;
}
