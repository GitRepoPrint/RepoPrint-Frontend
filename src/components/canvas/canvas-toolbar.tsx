"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type CanvasToolbarProps = {
  repository: ReactNode;
  branch: ReactNode;
  dirty: boolean;
  /** O diagrama é o de uma análise guardada (e não o de agora). */
  saved?: boolean;
  onBack: () => void;
  onSave: () => void;
  onExport: () => void;
  /** O que o diagrama mostra (FocusBar), entre o título e as ações. */
  children?: ReactNode;
};

/**
 * Barra de cima, numa só linha: onde se está (à esquerda), o que se vê (ao meio) e as ações sobre o documento (à direita).
 * Só uma ação é principal: guardar, e só quando há alterações; sem alterações o botão diz que está guardado. O zoom e o arrumar
 * estão no próprio canvas (CanvasControls), junto do que mudam.
 */
export function CanvasToolbar({ repository, branch, dirty, saved = false, onBack, onSave, onExport, children }: CanvasToolbarProps) {
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="Back to overview" onClick={onBack}>
              <Icon name="arrow" size={16} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Back to overview</TooltipContent>
        </Tooltip>
        <Separator orientation="vertical" className="h-5!" />
        <div className="flex min-w-0 flex-col leading-tight">
          <h1 className="m-0 truncate text-sm font-semibold text-foreground">Data flow diagram</h1>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="truncate">{repository}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono"><Icon name="branch" size={12} /><span className="sr-only">Branch </span>{branch}</span>
          </span>
        </div>
        {saved && <Badge variant="outline" className="ml-1">Saved copy</Badge>}
      </div>

      {children && <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-2">{children}</div>}

      <div className="ml-auto flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onExport}>
          <Icon name="download" size={14} /> Export SVG
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            {/* Desativado o botão continua a receber o rato (o tooltip explica porquê), por isso fica dentro de um span */}
            <span tabIndex={dirty ? -1 : 0} className="inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
              <Button type="button" size="sm" variant={dirty ? "default" : "outline"} onClick={onSave} disabled={!dirty} className="min-w-[84px]">
                <Icon name={dirty ? "save" : "check"} size={14} /> {dirty ? "Save" : "Saved"}
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent side="bottom" align="end">
            {dirty ? "Save your changes in this browser (Ctrl+S)" : "No unsaved changes. Edits are kept in this browser."}
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
