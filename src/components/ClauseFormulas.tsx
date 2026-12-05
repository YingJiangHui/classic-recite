"use client";

import { useState } from "react";

/** 条辩下附属方剂：默认折叠，展开仅供查阅，不参与背诵 */
export function ClauseFormulas({ formulas }: { formulas?: string[] }) {
  const [open, setOpen] = useState(false);
  if (!formulas?.length) return null;

  return (
    <div className="mt-2">
      <button
        type="button"
        className="text-sm font-bold text-primary underline-offset-2 hover:underline"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {open ? "收起方剂" : `展开方剂（${formulas.length}）`}
      </button>
      {open ? (
        <div className="mt-2 space-y-2 rounded-xl border border-border bg-muted/40 p-3">
          {formulas.map((block, index) => (
            <p
              key={`${index}-${block.slice(0, 12)}`}
              className="text-sm leading-relaxed text-foreground/90"
            >
              {block}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
