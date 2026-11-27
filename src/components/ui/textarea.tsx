import * as React from "react";
import { cn } from "@/lib/utils";

export function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "flex min-h-28 w-full rounded-2xl border-2 border-border bg-card px-4 py-3 text-base leading-relaxed text-foreground outline-none focus:border-primary",
        className,
      )}
      {...props}
    />
  );
}
