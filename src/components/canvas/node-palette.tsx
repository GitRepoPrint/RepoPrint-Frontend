"use client";

import type { DragEvent } from "react";
import { KIND_NAME, KindGlyph } from "@/components/dfd/kind-glyph";
import type { DfdNodeKind } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const KINDS: DfdNodeKind[] = ["external", "process", "store"];

type NodePaletteProps = { onAdd: (kind: DfdNodeKind) => void; className?: string };

/**
 * Acrescentar componentes: uma barra no canto do diagrama com o mesmo aspeto da barra de zoom (.dfd-preview-toolbar). Cada botão
 * mostra a forma que o componente vai ter; clica-se para o pôr no meio da vista ou arrasta-se para onde se quer.
 */
export function NodePalette({ onAdd, className }: NodePaletteProps) {
  // O tipo do nó viaja no próprio arrasto; o canvas lê-o no onDrop.
  const startDrag = (event: DragEvent, kind: DfdNodeKind) => {
    event.dataTransfer.setData("node-kind", kind);
    event.dataTransfer.effectAllowed = "move";
  };

  return (
    <div role="toolbar" aria-label="Add components" className={cn("dfd-preview-toolbar", className)}>
      {KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          draggable
          onDragStart={(event) => startDrag(event, kind)}
          onClick={() => onAdd(kind)}
          aria-label={`Add ${KIND_NAME[kind].toLowerCase()}`}
          title="Click to add, or drag onto the diagram"
          className="dfd-reset-button inline-flex! cursor-grab items-center gap-1.5 active:cursor-grabbing"
        >
          <KindGlyph kind={kind} size={15} /> {KIND_NAME[kind]}
        </button>
      ))}
    </div>
  );
}
