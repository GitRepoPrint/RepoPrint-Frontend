import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Junta nomes de classes e resolve conflitos de Tailwind (a última utilidade ganha). Usado por todos os componentes de `components/ui`. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
