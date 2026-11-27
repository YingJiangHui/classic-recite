import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl text-base font-bold transition-all disabled:pointer-events-none disabled:opacity-50 min-h-11 px-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[4px_4px_0_0_var(--primary-shadow)] active:translate-x-1 active:translate-y-1 active:shadow-none",
        secondary:
          "bg-card text-foreground border-2 border-border shadow-[4px_4px_0_0_var(--secondary-shadow)] hover:bg-muted active:translate-x-1 active:translate-y-1 active:shadow-none",
        ghost: "bg-transparent text-muted-foreground hover:bg-muted",
        outline:
          "bg-card text-foreground border-2 border-border shadow-[4px_4px_0_0_var(--secondary-shadow)] hover:border-primary hover:text-primary active:translate-x-1 active:translate-y-1 active:shadow-none",
      },
      size: {
        default: "h-12 px-5",
        sm: "h-11 px-4 text-sm",
        lg: "h-14 px-6 text-lg",
        wide: "h-14 w-full px-6 text-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
