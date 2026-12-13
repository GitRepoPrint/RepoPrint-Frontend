import type { DfdNodeKind } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/**
 * A forma de cada tipo de componente em ponto pequeno (notação Yourdon/DeMarco, a mesma dos diagramas): retângulo para uma
 * entidade externa, círculo para um processo e cilindro para um data store. Usa-se nos menus, na legenda e no inspector, para que a
 * forma que se escolhe seja a que aparece no diagrama.
 */
export function KindGlyph({ kind, size = 16, className }: { kind: DfdNodeKind; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" className={cn("shrink-0", className)}>
      {kind === "external" && <rect x="1.5" y="4" width="13" height="8" rx="1" />}
      {kind === "process" && <circle cx="8" cy="8" r="6" />}
      {kind === "store" && (
        <>
          <ellipse cx="8" cy="4.5" rx="6" ry="2" />
          <path d="M2 4.5v7c0 1.1 2.7 2 6 2s6-.9 6-2v-7" />
        </>
      )}
    </svg>
  );
}

export const KIND_NAME: Record<DfdNodeKind, string> = { external: "External entity", process: "Process", store: "Data store" };
