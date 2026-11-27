import { cn } from "@/lib/utils";

export function Badge({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border-2 border-border px-2.5 py-0.5 text-xs font-bold",
        className,
      )}
      {...props}
    />
  );
}
