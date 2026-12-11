"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

type CanvasToolbarProps = {
  repository: ReactNode;
  branch: ReactNode;
  dirty: boolean;
  onBack: () => void;
  onSave: () => void;
  onExport: () => void;
};

/**
 * A barra de cima do editor: compacta, numa só linha, mas com as peças do dashboard. O botão de voltar, o branch e os dois botões
 * (o roxo para guardar e o de contorno para exportar) são os mesmos do cabeçalho do dashboard; o estado aparece ao lado de "Save
 * Diagram" como o "Last scanned" aparece ao lado de "Scan Now".
 */
export function CanvasToolbar({ repository, branch, dirty, onBack, onSave, onExport }: CanvasToolbarProps) {
  return (
    <header className="canvas-bar flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
      <button type="button" className="dashboard-back-button" aria-label="Back to overview" title="Back to overview" onClick={onBack}>
        <Icon name="arrow" size={18} />
      </button>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 className="canvas-title">Data Flow Diagram</h1>
        <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Icon name="github" size={14} /> <span className="truncate">{repository}</span>
        </span>
      </div>
      <span className="branch-button" title="Branch"><Icon name="branch" size={14} /> {branch}</span>

      <div className="dashboard-heading-actions ml-auto items-center!">
        <span className="scan-time" role="status">{dirty ? "Unsaved changes" : "All changes saved"}</span>
        <Button type="button" className="button scan-now" onClick={onSave}><Icon name="save" size={16} /> Save Diagram</Button>
        <Button type="button" variant="outline" className="button export-report self-center!" onClick={onExport}>
          <Icon name="download" size={17} /> Export SVG
        </Button>
      </div>
    </header>
  );
}
