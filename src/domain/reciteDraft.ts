import type { ActiveRecite } from "@/lib/sessionDraft";
import type { WriteLayout } from "@/domain/writeLayout";
import type { ReciteMode } from "@/types/corpus";

export type ReciteDraftType = "learn" | "review" | "full" | "scope";

export type ReciteDraft = {
  id: string;
  draftType: ReciteDraftType;
  corpusId: string;
  updatedAt: string;
  startedAt: string;
  active: ActiveRecite;
  mode: ReciteMode;
  draft: string;
  /** 逐条布局草稿，与 active.items 对齐 */
  drafts?: string[];
  writeLayout?: WriteLayout;
  revealed: string[];
  selfMarked: string[];
  recallDone: boolean;
  elapsedMs: number;
};

export function toDraftType(active: ActiveRecite): ReciteDraftType {
  if (active.kind === "fresh") return "learn";
  if (active.kind === "review") return "review";
  if (active.kind === "full") return "full";
  return "scope";
}

export function reciteDraftId(
  corpusId: string,
  draftType: ReciteDraftType,
): string {
  return `${corpusId}:${draftType}`;
}

export function isDraftWorthSaving(params: {
  draft: string;
  drafts?: string[];
  revealed: Iterable<string>;
  selfMarked: Iterable<string>;
  recallDone: boolean;
}): boolean {
  if (params.draft.trim() !== "") return true;
  if (params.drafts?.some((d) => d.trim() !== "")) return true;
  if (params.recallDone) return true;
  for (const _ of params.revealed) return true;
  for (const _ of params.selfMarked) return true;
  return false;
}

/** 入口有草稿时：继续 / 放弃开新 / 取消 */
export function promptResumeOrFresh(): "resume" | "fresh" | "abort" {
  const resume = window.confirm("检测到你有一次未完成的背诵，是否继续？");
  if (resume) return "resume";
  const discard = window.confirm("确认放弃未完成草稿并开始新的背诵？");
  if (discard) return "fresh";
  return "abort";
}
