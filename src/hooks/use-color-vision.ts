import { useMemo, useSyncExternalStore } from "react";
import { parseColorVision } from "@/lib/color-vision";
import type { ColorVision } from "@/lib/color-vision";

const STORAGE_KEY= "repoprint-color-vision";
const listeners= new Set<() => void>();
let unsaved: string | null= null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? unsaved;
  } catch {
    return unsaved;
  }
}

function save(next: ColorVision) {
  unsaved= JSON.stringify(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, unsaved);
    unsaved= null;
  } catch {
    /* kept in memory for this page */
  }
  listeners.forEach((listener) => listener());
}

export function useColorVision() {
  const raw= useSyncExternalStore(subscribe, read, () => null);
  const colorVision= useMemo(() => parseColorVision(raw), [raw]);
  return { colorVision, setColorVision: save };
}
