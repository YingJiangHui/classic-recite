"use client";

import { toDisplaySpans } from "@/domain/textVariant";

/** 渲染含 #{n>c} / #{n-} 的条辩：下划线 + 箭头或减号角标 */
export function ClauseText({
  text,
  className = "passage-text",
}: {
  text: string;
  className?: string;
}) {
  const spans = toDisplaySpans(text);
  if (spans.length === 0) {
    return <p className={className}>{text}</p>;
  }

  return (
    <p className={className}>
      {spans.map((span, i) => {
        if (span.kind === "text") {
          return <span key={i}>{span.text}</span>;
        }
        if (span.kind === "replace") {
          return (
            <span key={i} className="whitespace-nowrap">
              <span className="underline decoration-2 underline-offset-2">
                {span.text}
              </span>
              <span className="mx-0.5 text-primary">→</span>
              <span className="font-bold text-primary">{span.replacement}</span>
            </span>
          );
        }
        return (
          <span key={i} className="relative inline whitespace-nowrap">
            <span className="underline decoration-2 underline-offset-2">
              {span.text}
            </span>
            <sup className="ml-0.5 text-[0.65em] font-bold text-muted-foreground">
              −
            </sup>
          </span>
        );
      })}
    </p>
  );
}
