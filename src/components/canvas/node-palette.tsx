"use client";

import type { DragEvent } from "react";
import { KIND_NAME, KindGlyph } from "@/components/dfd/kind-glyph";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { DfdNodeKind } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const TOOLS: { kind: DfdNodeKind; hint: string }[] = [
  { kind: "external", hint: "People and outside systems" },
  { kind: "process", hint: "Services and code that handle data" },
  { kind: "store", hint: "Databases, caches and files" },
];

type NodePaletteProps = { onAdd: (kind: DfdNodeKind) => void; className?: string };

/**
 * Paleta flutuante para acrescentar componentes, à esquerda do canvas (como nas ferramentas de desenho: Figma, Excalidraw, tldraw).
 * Editar é o caso menos comum, por isso fica compacta: só as formas, com o nome e a dica no tooltip.
 */
export function NodePalette({ onAdd, className }: NodePaletteProps) {
  // O tipo do nó viaja no próprio arrasto; o canvas lê-o no onDrop.
  const startDrag = (event: DragEvent, kind: DfdNodeKind) => {
    event.dataTransfer.setData("node-kind", kind);
    event.dataTransfer.effectAllowed = "move";
  };

  return (
    <div role="toolbar" aria-label="Add components" aria-orientation="vertical" className={cn("flex flex-col gap-1 rounded-lg border border-border bg-card p-1 shadow-md", className)}>
      {TOOLS.map((tool) => (
        <Tooltip key={tool.kind}>
          <TooltipTrigger asChild>
            <button
              type="button"
              draggable
              onDragStart={(event) => startDrag(event, tool.kind)}
              onClick={() => onAdd(tool.kind)}
              aria-label={`Add ${KIND_NAME[tool.kind].toLowerCase()}`}
              className="inline-flex size-9 cursor-grab items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 active:cursor-grabbing"
            >
              <KindGlyph kind={tool.kind} size={18} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            <strong className="block text-foreground">{KIND_NAME[tool.kind]}</strong>
            {tool.hint}. Click or drag onto the canvas.
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
