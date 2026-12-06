"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useRef } from "react";
import type { ComponentProps } from "react";
import { Icon } from "@/components/ui/icon";
import { portalContainer } from "@/components/ui/portal-container";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTitle = DialogPrimitive.Title;
const DialogDescription = DialogPrimitive.Description;

type DialogContentProps = ComponentProps<typeof DialogPrimitive.Content> & { closeDisabled?: boolean };

function DialogContent({ className, children, closeDisabled= false, ...props }: DialogContentProps) {
  const opener = useRef<HTMLElement | null>(null);

  return (
    <DialogPrimitive.Portal container={portalContainer()}>
      <DialogPrimitive.Overlay className="fixed inset-0 z-30 bg-overlay print:hidden" />
      <DialogPrimitive.Content
        className={cn(
          "modal-card fixed left-1/2 top-1/2 z-30 max-h-[calc(100dvh-40px)] w-[min(calc(100%-40px),440px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[14px] border border-modal-border bg-card p-8 shadow-[0_30px_100px_#0009] print:hidden",
          className,
        )}
        {...props}
        onOpenAutoFocus={(event) => {
          opener.current = document.activeElement as HTMLElement | null;
          props.onOpenAutoFocus?.(event);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
          props.onCloseAutoFocus?.(event);
        }}
      >
        {children}
        <DialogPrimitive.Close
          disabled={closeDisabled}
          aria-label="Close"
          className="absolute right-[18px] top-[18px] text-muted-foreground"
        >
          <Icon name="close" size={20} />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export { Dialog, DialogContent, DialogDescription, DialogTitle };
