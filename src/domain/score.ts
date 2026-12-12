import DiffMatchPatch from "diff-match-patch";
import { normalizeText, splitSentences } from "@/domain/normalize";
import {
  enumeratePassageForms,
  listNormalizedForms,
  listPlainForms,
  stripMarkers,
} from "@/domain/textVariant";
import type {
  ComparePart,
  CorpusItem,
  ErrorSpan,
  HintSpan,
  ItemSessionResult,
} from "@/types/corpus";

const dmp = new DiffMatchPatch();

export type PassageSegment = {
  item: CorpusItem;
  start: number;
  end: number;
  normalized: string;
  sentences: string[];
};

function sentencesOf(item: CorpusItem): string[] {
  return splitSentences(stripMarkers(item.text));
}

export function buildPassage(
  items: CorpusItem[],
  plainForms?: string[],
): {
  normalized: string;
  segments: PassageSegment[];
} {
  const segments: PassageSegment[] = [];
  let cursor = 0;
  let normalized = "";

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const plain =
      plainForms?.[i] ??
      listPlainForms(item.text)[0] ??
      stripMarkers(item.text);
    const n = normalizeText(plain).normalized;
    segments.push({
      item,
      start: cursor,
      end: cursor + n.length,
      normalized: n,
      sentences: sentencesOf(item),
    });
    normalized += n;
    cursor += n.length;
  }

  return { normalized, segments };
}

function overlapSentence(
  segment: PassageSegment,
  rangeStart: number,
  rangeEnd: number,
): number[] {
  const hits: number[] = [];
  let offset = segment.start;
  for (let i = 0; i < segment.sentences.length; i += 1) {
    const sn = normalizeText(segment.sentences[i]).normalized;
    const s = offset;
    const e = offset + sn.length;
    if (Math.max(s, rangeStart) < Math.min(e, rangeEnd)) hits.push(i);
    offset = e;
  }
  return hits;
}

function pushPart(
  parts: ComparePart[],
  kind: ComparePart["kind"],
  text: string,
) {
  if (!text) return;
  const last = parts[parts.length - 1];
  if (last && last.kind === kind) {
    last.text += text;
    return;
  }
  parts.push({ kind, text });
}

function alignmentEqualCount(passageNorm: string, draftNorm: string): number {
  const diffs = dmp.diff_main(passageNorm, draftNorm);
  dmp.diff_cleanupSemantic(diffs);
  let equal = 0;
  for (const [type, text] of diffs) {
    if (type === DiffMatchPatch.DIFF_EQUAL) equal += text.length;
  }
  return equal;
}

function pickBestPlainForms(items: CorpusItem[], draftNorm: string): string[] {
  const combos = enumeratePassageForms(items.map((i) => i.text));
  if (combos.length === 0) {
    return items.map((i) => stripMarkers(i.text));
  }
  let best = combos[0];
  let bestScore = -1;
  for (const combo of combos) {
    const passageNorm = combo
      .map((plain) => normalizeText(plain).normalized)
      .join("");
    const score = alignmentEqualCount(passageNorm, draftNorm);
    if (score > bestScore) {
      bestScore = score;
      best = combo;
    }
  }
  return best;
}

function scoreAgainstPassage(
  items: CorpusItem[],
  plainForms: string[],
  draftNorm: string,
  revealed: Set<string>,
): ItemSessionResult[] {
  const passage = buildPassage(items, plainForms);
  const diffs = dmp.diff_main(passage.normalized, draftNorm);
  dmp.diff_cleanupSemantic(diffs);

  const equalMask = new Array(passage.normalized.length).fill(false);
  const missingMask = new Array(passage.normalized.length).fill(false);
  const extras: { at: number; text: string }[] = [];
  const compareBySegment = passage.segments.map(() => [] as ComparePart[]);

  let oi = 0;
  for (const [type, text] of diffs) {
    if (type === DiffMatchPatch.DIFF_EQUAL) {
      for (let i = 0; i < text.length; i += 1) equalMask[oi + i] = true;
      passage.segments.forEach((segment, index) => {
        const start = Math.max(oi, segment.start);
        const end = Math.min(oi + text.length, segment.end);
        if (end > start) {
          pushPart(
            compareBySegment[index],
            "same",
            text.slice(start - oi, end - oi),
          );
        }
      });
      oi += text.length;
    } else if (type === DiffMatchPatch.DIFF_DELETE) {
      for (let i = 0; i < text.length; i += 1) missingMask[oi + i] = true;
      passage.segments.forEach((segment, index) => {
        const start = Math.max(oi, segment.start);
        const end = Math.min(oi + text.length, segment.end);
        if (end > start) {
          pushPart(
            compareBySegment[index],
            "missing",
            text.slice(start - oi, end - oi),
          );
        }
      });
      oi += text.length;
    } else {
      extras.push({ at: oi, text });
      let owner = 0;
      for (let i = 0; i < passage.segments.length; i += 1) {
        const segment = passage.segments[i];
        if (oi >= segment.start && oi < segment.end) {
          owner = i;
          break;
        }
        if (oi === segment.end) owner = i;
      }
      if (oi === passage.normalized.length && passage.segments.length > 0) {
        owner = passage.segments.length - 1;
      }
      pushPart(compareBySegment[owner], "extra", text);
    }
  }

  return passage.segments.map((segment, index) => {
    let equal = 0;
    for (let i = segment.start; i < segment.end; i += 1) {
      if (equalMask[i]) equal += 1;
    }
    const reached = equal > 0;
    const hintCount = [...revealed].filter((k) =>
      k.startsWith(`${segment.item.id}:`),
    ).length;

    const errorSpans: ErrorSpan[] = [];
    const hintSpans: HintSpan[] = [];
    const hinted = new Set<number>();

    let runStart = -1;
    for (let i = segment.start; i <= segment.end; i += 1) {
      const missing = i < segment.end && missingMask[i];
      if (missing && runStart < 0) runStart = i;
      if ((!missing || i === segment.end) && runStart >= 0) {
        const end = i;
        const text = passage.normalized.slice(runStart, end);
        const hits = overlapSentence(segment, runStart, end);
        const allHinted =
          hits.length > 0 &&
          hits.every((idx) => revealed.has(`${segment.item.id}:${idx}`));
        if (allHinted) {
          for (const idx of hits) {
            if (!hinted.has(idx)) {
              hinted.add(idx);
              hintSpans.push({
                itemId: segment.item.id,
                sentenceIndex: idx,
                text: segment.sentences[idx],
              });
            }
          }
        } else if (text) {
          errorSpans.push({ itemId: segment.item.id, kind: "missing", text });
        }
        runStart = -1;
      }
    }

    for (const extra of extras) {
      const belongsHere =
        (extra.at >= segment.start && extra.at < segment.end) ||
        (extra.at === segment.end && segment.end === passage.normalized.length);
      if (!belongsHere) continue;
      errorSpans.push({
        itemId: segment.item.id,
        kind: "extra",
        text: extra.text,
      });
    }

    for (const key of revealed) {
      if (!key.startsWith(`${segment.item.id}:`)) continue;
      const idx = Number(key.split(":")[1]);
      if (!hinted.has(idx) && segment.sentences[idx]) {
        hintSpans.push({
          itemId: segment.item.id,
          sentenceIndex: idx,
          text: segment.sentences[idx],
        });
      }
    }

    const len = Math.max(1, segment.normalized.length);
    const isPerfect =
      reached && equal === segment.normalized.length && hintCount === 0;

    return {
      itemId: segment.item.id,
      originalText: segment.item.text,
      reached,
      hintCount,
      hintSpans,
      errorSpans: isPerfect ? [] : errorSpans,
      compareParts: compareBySegment[index],
      alignmentRate: equal / len,
      perfect: isPerfect,
      selfAssessed: false,
    };
  });
}

function scoreOneItem(params: {
  item: CorpusItem;
  draft: string;
  revealed: Set<string>;
}): ItemSessionResult {
  const { item, draft, revealed } = params;
  const draftNorm = normalizeText(draft).normalized;
  const forms = listNormalizedForms(item.text);
  const plainForms = listPlainForms(item.text);
  let bestPlain = plainForms[0] ?? stripMarkers(item.text);
  let bestEqual = -1;
  for (let i = 0; i < forms.length; i += 1) {
    const eq = alignmentEqualCount(forms[i], draftNorm);
    if (eq > bestEqual) {
      bestEqual = eq;
      bestPlain = plainForms[i] ?? bestPlain;
    }
  }
  return scoreAgainstPassage([item], [bestPlain], draftNorm, revealed)[0];
}

export type ScoreInput = {
  items: CorpusItem[];
  draft: string;
  /** 逐条默写时与 items 对齐；优先于整篇 draft */
  drafts?: string[];
  revealed: Set<string>;
  selfMarked?: Set<string>;
  mode: "write" | "recall" | "voice";
};

export function scorePassage(input: ScoreInput): ItemSessionResult[] {
  const { items, draft, drafts, revealed, selfMarked, mode } = input;

  if (mode === "recall") {
    return items.map((item) => {
      const sentences = sentencesOf(item);
      const hintSpans: HintSpan[] = [];
      const errorSpans: ErrorSpan[] = [];
      let hintCount = 0;
      sentences.forEach((text, sentenceIndex) => {
        const key = `${item.id}:${sentenceIndex}`;
        if (revealed.has(key)) {
          hintCount += 1;
          hintSpans.push({ itemId: item.id, sentenceIndex, text });
        }
        if (selfMarked?.has(key)) {
          errorSpans.push({ itemId: item.id, kind: "missing", text });
        }
      });
      return {
        itemId: item.id,
        originalText: item.text,
        reached: true,
        hintCount,
        hintSpans,
        errorSpans,
        compareParts: [
          {
            kind: "same",
            text: normalizeText(stripMarkers(item.text)).normalized,
          },
        ],
        alignmentRate: 0,
        perfect: false,
        selfAssessed: true,
      };
    });
  }

  if (drafts && drafts.length === items.length) {
    return items.map((item, i) =>
      scoreOneItem({ item, draft: drafts[i] ?? "", revealed }),
    );
  }

  const draftNorm = normalizeText(draft).normalized;
  const plainForms = pickBestPlainForms(items, draftNorm);
  return scoreAgainstPassage(items, plainForms, draftNorm, revealed);
}

/** 判断 draft 是否更像 other 而非 self（顺序纠正） */
export function looksMoreLikeOther(params: {
  draft: string;
  selfText: string;
  otherText: string;
}): boolean {
  const draftNorm = normalizeText(params.draft).normalized;
  if (!draftNorm) return false;
  const selfBest = Math.max(
    0,
    ...listNormalizedForms(params.selfText).map((f) =>
      alignmentEqualCount(f, draftNorm),
    ),
  );
  const otherBest = Math.max(
    0,
    ...listNormalizedForms(params.otherText).map((f) =>
      alignmentEqualCount(f, draftNorm),
    ),
  );
  return otherBest > selfBest && otherBest >= Math.ceil(draftNorm.length * 0.6);
}
