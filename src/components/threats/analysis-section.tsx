"use client";

import type { ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon";

/** Caixa de cada análise: um tom acima do painel, para se ver onde acaba uma e começa a outra. */
const ANALYSIS_BOX = "flex flex-col gap-3 rounded-2xl border border-border bg-[var(--c-surface-2)] p-3 sm:p-5";

/** O botão que abre e fecha uma secção, com a mesma seta dos cartões do topo. */
export function SectionToggle({ open, title }: { open: boolean; title: string }) {
  return (
    <CollapsibleTrigger className="section-toggle disclosure-pill" aria-label={`${open ? "Hide" : "Show"} ${title}`} title={open ? "Hide" : "Show"}>
      <span className="disclosure-icon"><Icon name="chevron" size={16} /></span>
    </CollapsibleTrigger>
  );
}

/**
 * Uma análise (STRIDE ou LINDDUN) que se pode recolher: o título fica sempre à vista. A mesma na análise sem login e no
 * separador Threat Modeling do dashboard.
 */
export function AnalysisSection({ icon, tone, title, method, open, onOpenChange, children }: {
  icon: IconName;
  tone: "red" | "orange";
  title: string;
  method: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className={`${ANALYSIS_BOX} group/analysis`}>
      <div className="flex items-center gap-3 border-b border-border pb-3 group-data-[state=closed]/analysis:border-b-0 group-data-[state=closed]/analysis:pb-0">
        <h4 className="m-0 flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 font-['Space_Grotesk'] text-xl font-bold text-foreground">
          <span className={`report-kpi-icon ${tone}`}><Icon name={icon} size={17} /></span>
          {title}
          <span className="rounded-full border border-border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-[0.08em] text-[var(--c-text-2)]">{method}</span>
        </h4>
        <SectionToggle open={open} title={title} />
      </div>
      {/* forceMount: fechada, a análise fica escondida mas guarda os filtros e a página em que estava */}
      <CollapsibleContent forceMount className="flex flex-col gap-3 data-[state=closed]:hidden">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
