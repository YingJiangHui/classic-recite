import type { ComparePart } from "@/types/corpus";
import { cn } from "@/lib/utils";

export function ComparePassage({
  parts,
  className,
}: {
  parts: ComparePart[];
  className?: string;
}) {
  if (!parts.length) {
    return <p className="text-sm text-muted-foreground">暂无对照</p>;
  }

  return (
    <p className={cn("passage-text break-words leading-relaxed", className)}>
      {parts.map((part, index) => {
        if (part.kind === "same") {
          return <span key={index}>{part.text}</span>;
        }
        if (part.kind === "missing") {
          return (
            <span
              key={index}
              className="mx-0.5 rounded bg-emerald-100 px-0.5 font-bold text-emerald-700"
              title="漏写"
            >
              {part.text}
            </span>
          );
        }
        return (
          <span
            key={index}
            className="mx-0.5 font-bold text-danger line-through decoration-2"
            title="多写"
          >
            {part.text}
          </span>
        );
      })}
    </p>
  );
}

export function CompareLegend() {
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-bold text-emerald-700">绿底字</span>
      =漏写补上 ·{" "}
      <span className="font-bold text-danger line-through">红删线</span>
      =多写
    </p>
  );
}
