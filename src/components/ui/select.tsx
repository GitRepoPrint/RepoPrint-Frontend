"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import type { ComponentProps } from "react";
import { Icon } from "@/components/ui/icon";
import { portalContainer } from "@/components/ui/portal-container";
import { cn } from "@/lib/utils";

const Select = SelectPrimitive.Root;
const SelectValue = SelectPrimitive.Value;

function SelectTrigger({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        "flex h-9 max-w-full items-center justify-between gap-2 rounded-md border border-input bg-field px-3 text-left text-[13px] text-field-foreground outline-none focus-visible:border-field-ring focus-visible:shadow-[0_0_0_3px_#a38bf025] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60 data-[placeholder]:text-placeholder",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild><Icon name="chevron" size={13} /></SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal container={portalContainer()}>
      <SelectPrimitive.Content
        position="popper"
        sideOffset={6}
        className={cn(
          "z-30 max-h-[min(320px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-border bg-popover p-[5px] text-popover-foreground shadow-[0_8px_24px_rgba(9,9,11,0.25)]",
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport>{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectItem({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        "flex w-full cursor-pointer select-none items-center justify-between gap-2 rounded-[5px] px-2.5 py-2 text-[13px] outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator><Icon name="check" size={14} /></SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue };
