"use client";

import { useReactFlow, useStore } from "@xyflow/react";
import { DfdLegend } from "@/components/dfd/dfd-legend";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MAX_ZOOM, MIN_ZOOM } from "@/lib/dfd/graph";
import { cn } from "@/lib/utils";

const BUTTON =
  "inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-40";

function ControlButton({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className={BUTTON} aria-label={label} onClick={onClick} disabled={disabled}><Icon name={icon} size={16} /></button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}

type CanvasControlsProps = { onFit: () => void; onLayout: () => void; className?: string };

/** Controlos da vista, por cima do canvas em baixo à esquerda (onde as ferramentas de diagramas os põem): zoom, ajustar, arrumar e legenda. */
export function CanvasControls({ onFit, onLayout, className }: CanvasControlsProps) {
  const { zoomTo } = useReactFlow();
  const zoom = useStore((state) => state.transform[2]);
  // Passos de 10 pontos percentuais a partir do zoom atual (o "ajustar à vista" inicial pode dar 65%, por exemplo).
  const stepZoom = (delta: number) => zoomTo(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom + delta)), { duration: 150 });

  return (
    <div role="toolbar" aria-label="Diagram view" className={cn("flex items-center gap-0.5 rounded-lg border border-border bg-card p-1 shadow-md", className)}>
      <ControlButton icon="minus" label="Zoom out" onClick={() => stepZoom(-0.1)} disabled={zoom <= MIN_ZOOM} />
      <span className="w-11 text-center font-mono text-xs text-muted-foreground tabular-nums" aria-live="polite">{Math.round(zoom * 100)}%</span>
      <ControlButton icon="plus" label="Zoom in" onClick={() => stepZoom(0.1)} disabled={zoom >= MAX_ZOOM} />
      <ControlButton icon="fit" label="Fit to screen" onClick={onFit} />
      <Separator orientation="vertical" className="mx-1 h-5!" />
      <ControlButton icon="grid" label="Tidy up layout" onClick={onLayout} />
      <Popover>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button type="button" className={BUTTON} aria-label="Legend"><Icon name="info" size={16} /></button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="top">Legend</TooltipContent>
        </Tooltip>
        <PopoverContent side="top" align="start" className="w-80">
          <DfdLegend />
          <Separator className="my-4" />
          <p className="m-0 text-xs text-muted-foreground">
            Drag from the edge of a component to another one to connect them. Select a component or line and press Delete to remove it.
          </p>
        </PopoverContent>
      </Popover>
    </div>
  );
}
