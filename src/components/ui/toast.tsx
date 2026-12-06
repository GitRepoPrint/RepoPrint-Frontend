"use client";

import { useTheme } from "next-themes";
import { createContext, useCallback, useContext, useMemo } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Toaster, toast } from "sonner";
import { Icon } from "@/components/ui/icon";

type ToastContextValue = { notify: (message: string) => void };

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_ID = "app-toast";

const PALETTE = {
  dark: { "--normal-bg": "#302943", "--normal-text": "#e5dbff", "--normal-border": "#7962a9" },
  light: { "--normal-bg": "#fff", "--normal-text": "#40325f", "--normal-border": "#bba5e9" },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "light" ? "light" : "dark";

  const notify = useCallback((message: string) => {
    toast(message, { id: TOAST_ID, duration: 3400, icon: <Icon name="info" size={16} /> });
  }, []);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster
        position="bottom-center"
        theme={theme}
        offset={25}
        style={PALETTE[theme] as CSSProperties}
      />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
