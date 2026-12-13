import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Badge do shadcn com as cores de severidade da aplicação (as mesmas de .threat-report-severity). */
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold leading-[1.3] whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border bg-card text-muted-foreground",
        high: "border-destructive/30 bg-destructive-soft text-destructive",
        critical: "border-transparent bg-destructive text-destructive-foreground",
        medium: "border-warn/30 bg-warn-soft text-warn",
        low: "border-border bg-muted text-muted-foreground",
        good: "border-good/30 bg-good-soft text-good",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Badge({ className, variant, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
