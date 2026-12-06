import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Input({ className, type= "text", ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "h-[45px] w-full rounded-[7px] border border-input bg-field px-[13px] text-sm text-field-foreground outline-none placeholder:text-placeholder focus:border-field-ring focus:shadow-[0_0_0_3px_#a38bf025]",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
