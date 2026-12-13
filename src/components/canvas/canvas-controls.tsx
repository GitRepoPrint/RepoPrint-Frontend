"use client";

import { useReactFlow, useStore } from "@xyflow/react";
import { Icon } from "@/components/ui/icon";
import { MAX_ZOOM, MIN_ZOOM } from "@/lib/dfd/graph";

type CanvasControlsProps = { onFit: () => void; onLayout: () => void };

/**
 * Os controlos da vista, por baixo do diagrama: a mesma barra da prévia do dashboard (.dfd-preview-toolbar em dfd-scene.tsx), com o
 * "Reset View" a ajustar o diagrama à caixa e, por ser o canvas, o "Auto Layout".
 */
export function CanvasControls({ onFit, onLayout }: CanvasControlsProps) {
  const { zoomTo } = useReactFlow();
  const zoom = useStore((state) => state.transform[2]);
  // Passos de 10 pontos percentuais a partir do zoom atual (o "ajustar à vista" inicial pode dar 65%, por exemplo).
  const stepZoom = (delta: number) => zoomTo(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom + delta)), { duration: 150 });

  return (
    <div className="dfd-preview-toolbar" role="toolbar" aria-label="Diagram controls">
      <button type="button" title="Zoom out" aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => stepZoom(-0.1)}><Icon name="minus" size={15} /></button>
      <span className="dfd-preview-zoom" aria-live="polite">{Math.round(zoom * 100)}%</span>
      <button type="button" title="Zoom in" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => stepZoom(0.1)}><Icon name="plus" size={15} /></button>
      <span className="dfd-toolbar-divider" />
      <button type="button" className="dfd-reset-button" onClick={onFit}>Reset View</button>
      <button type="button" className="dfd-reset-button" title="Arrange the components automatically" onClick={onLayout}>Auto Layout</button>
    </div>
  );
}
