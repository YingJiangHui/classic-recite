import DiffMatchPatch from "diff-match-patch";
import { normalizeText } from "@/domain/normalize";
import { buildPassage } from "@/domain/score";
import type { CorpusItem } from "@/types/corpus";

const FILLERS = ["嗯", "啊", "呃", "哦", "那个", "就是", "然后"];

const dmp = new DiffMatchPatch();

export function cleanSpeechText(raw: string): string {
  let text = raw.normalize("NFKC");
  text = text.replace(/[\p{P}\p{S}]/gu, "");
  for (const filler of FILLERS) {
    text = text.split(filler).join("");
  }
  return text.trim();
}

function overlapSuffixPrefix(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  for (let len = max; len > 0; len -= 1) {
    if (a.slice(-len) === b.slice(0, len)) return len;
  }
  return 0;
}

function alignmentScore(candidate: string, target: string): number {
  if (!candidate || !target) return 0;
  const diffs = dmp.diff_main(target, candidate);
  dmp.diff_cleanupSemantic(diffs);
  let equal = 0;
  for (const [type, text] of diffs) {
    if (type === DiffMatchPatch.DIFF_EQUAL) equal += text.length;
  }
  return equal / Math.max(target.length, 1);
}

export function mergeSpeechSegment(params: {
  currentDraft: string;
  incoming: string;
  items: CorpusItem[];
}): string {
  const cleaned = cleanSpeechText(params.incoming);
  if (!cleaned) return params.currentDraft;

  const current = cleanSpeechText(params.currentDraft);
  const passage = buildPassage(params.items);
  const cleanedNorm = normalizeText(cleaned).normalized;
  const currentNorm = normalizeText(current).normalized;

  const appendOverlap = overlapSuffixPrefix(currentNorm, cleanedNorm);
  const appendedNorm =
    currentNorm.slice(0, currentNorm.length - appendOverlap) + cleanedNorm;
  const appendScore = alignmentScore(appendedNorm, passage.normalized);

  let best = { score: appendScore, draft: current + cleaned.slice(appendOverlap) };
  if (!current) {
    best = { score: alignmentScore(cleanedNorm, passage.normalized), draft: cleaned };
  }

  // restart from beginning
  const restartScore = alignmentScore(cleanedNorm, passage.normalized);
  if (restartScore > best.score) {
    best = { score: restartScore, draft: cleaned };
  }

  // restart from item k
  for (let k = 1; k < passage.segments.length; k += 1) {
    const seg = passage.segments[k];
    const prefix = currentNorm.slice(0, seg.start);
    const score = alignmentScore(prefix + cleanedNorm, passage.normalized);
    if (score > best.score) {
      // keep raw prefix roughly by cutting current draft proportionally via norm map is hard;
      // use normalized rebuild only for scoring, keep readable draft as prefixRaw + cleaned
      const prefixRaw = current.slice(0, Math.min(current.length, seg.start + 8));
      // Better: find raw cut by scanning normalized length of current
      let normCount = 0;
      let cut = 0;
      const currentClean = cleanSpeechText(current);
      for (let i = 0; i < currentClean.length; i += 1) {
        const piece = normalizeText(currentClean[i]).normalized;
        if (normCount + piece.length > seg.start) break;
        normCount += piece.length;
        cut = i + 1;
      }
      best = {
        score,
        draft: currentClean.slice(0, cut) + cleaned,
      };
      void prefixRaw;
    }
  }

  return best.draft;
}
