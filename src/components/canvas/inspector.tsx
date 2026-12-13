"use client";

import type { ReactNode } from "react";
import { KIND_NAME } from "@/components/dfd/kind-glyph";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Icon } from "@/components/ui/icon";
import type { DfdEvidence, DfdNodeData, Finding } from "@/lib/api/types";
import type { DfdFlowNode } from "@/lib/dfd/graph";
import { countBySeverity, prioritize, SEVERITY_LABEL } from "@/lib/findings";
import { cn } from "@/lib/utils";

type InspectorProps = {
  /** Sem seleção, o painel fica e diz o que fazer (como na prévia, o espaço não muda ao selecionar). */
  node: DfdFlowNode | undefined;
  findings: Finding[];
  /** O mesmo componente na análise (tecnologia, de onde vem): um nó acrescentado à mão não o tem. */
  details?: DfdNodeData;
  repository: string;
  /** Esconde o painel (o canvas fica com o espaço todo). */
  onClose: () => void;
  className?: string;
};

const githubLink = (repository: string, evidence: DfdEvidence) =>
  `https://github.com/${repository}/blob/HEAD/${evidence.file!.split("/").map(encodeURIComponent).join("/")}${evidence.line ? `#L${evidence.line}` : ""}`;

const CONFIDENCE_BADGE = { high: "good", medium: "medium", low: "high" } as const;

/** Caixa compacta com um título pequeno: a mesma dos detalhes do componente na prévia (DetailBox em dfd-tab.tsx). */
function DetailBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">{title}</span>
      {children}
    </div>
  );
}

/** Um finding, fechado: severidade e o nome. Aberto: o impacto e como mitigar. */
function FindingItem({ finding, open }: { finding: Finding; open: boolean }) {
  return (
    <Collapsible defaultOpen={open} className="group rounded-lg border border-border bg-card">
      <CollapsibleTrigger className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg p-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/60">
        {finding.severity ? <Badge variant={finding.severity}>{SEVERITY_LABEL[finding.severity]}</Badge> : <Badge variant="outline">Info</Badge>}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm leading-snug font-semibold text-foreground">{finding.category}</span>
          <span className="text-[13px] text-muted-foreground">{finding.framework} · {finding.ref}</span>
        </span>
        <Icon name="chevron" size={14} className="mt-1 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-3 px-3 pb-3 text-sm">
        <p className="m-0 leading-relaxed text-muted-foreground">{finding.impactDetail}</p>
        {finding.mitigation && (
          <div className="flex flex-col gap-1 rounded-md bg-muted p-2.5">
            <span className="text-xs font-semibold text-foreground">How to mitigate{finding.topic ? ` · ${finding.topic}` : ""}</span>
            <p className="m-0 leading-relaxed text-muted-foreground">{finding.mitigation}</p>
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

/** O título pequeno do painel, com o botão para o esconder. */
function PanelHeading({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="dfd-node-panel-kicker">Selected component</span>
      <Button type="button" variant="ghost" size="icon" className="-mr-2 size-8 text-muted-foreground" aria-label="Hide details" title="Hide details" onClick={onClose}>
        <Icon name="close" size={16} />
      </Button>
    </div>
  );
}

/**
 * O painel do componente selecionado, à direita do canvas: abre-se sozinho ao selecionar e fecha-se sozinho sem seleção (ver
 * canvas-view.tsx), e também se pode abrir e fechar à mão. Mostra o
 * mesmo que o painel da prévia do dashboard: "Selected component", o nome, o tipo e o código; depois os findings (os mais graves
 * primeiro, o primeiro aberto) e de onde vem o componente.
 */
export function Inspector({ node, findings, details, repository, onClose, className }: InspectorProps) {
  if (!node) {
    return (
      <aside className={cn("canvas-panel flex flex-col gap-3 p-5", className)} aria-label="Selected component">
        <PanelHeading onClose={onClose} />
        <p className="dfd-node-empty m-0 flex items-start gap-2">
          <Icon name="info" size={16} className="mt-0.5 shrink-0" /> Select a component in the diagram to see its findings and where it comes from.
        </p>
      </aside>
    );
  }

  const nodeFindings = prioritize(findings.filter((f) => node.data.findingIds.includes(f.id)));
  const severities = countBySeverity(nodeFindings);
  const evidence = details?.evidence?.filter((item) => item.file || item.note) ?? [];
  const facts = details?.facts ?? [];

  return (
    <aside className={cn("canvas-panel flex flex-col gap-5 p-5", className)} aria-live="polite" aria-labelledby="canvas-node-title">
      <div className="flex min-w-0 flex-col gap-1.5">
        <PanelHeading onClose={onClose} />
        <h2 id="canvas-node-title">{node.data.title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className="dfd-node-panel-meta">{KIND_NAME[node.data.kind]} · {node.data.classification}</span>
          <code>{node.data.code}</code>
          {details?.confidence && <Badge variant={CONFIDENCE_BADGE[details.confidence]} className="capitalize">{details.confidence} confidence</Badge>}
          {details?.technology && <Badge variant="outline">{details.technology}</Badge>}
        </div>
      </div>

      <section className="flex min-w-0 flex-col gap-3" aria-labelledby="canvas-node-findings">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="canvas-node-findings" className="m-0 text-base font-bold text-foreground">
            Findings <span className="font-mono text-sm font-semibold text-muted-foreground">{nodeFindings.length}</span>
          </h3>
          {severities.length > 0 && (
            <span className="flex gap-1">
              {severities.map(({ severity, count }) => <Badge key={severity} variant={severity}>{count} {SEVERITY_LABEL[severity]}</Badge>)}
            </span>
          )}
        </div>
        {nodeFindings.length > 0 ? (
          <div className="flex flex-col gap-2">
            {nodeFindings.map((finding, index) => <FindingItem key={finding.id} finding={finding} open={index === 0} />)}
          </div>
        ) : (
          <p className="dfd-node-empty m-0">No findings on this component.</p>
        )}
      </section>

      {facts.length > 0 && (
        <DetailBox title="Details">
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-foreground">
            {facts.map((fact) => <li key={fact} className="[overflow-wrap:anywhere]">{fact}</li>)}
          </ul>
        </DetailBox>
      )}
      {evidence.length > 0 && (
        <DetailBox title="Where this comes from">
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label={`Where ${node.data.title} comes from`}>
            {evidence.map((item, index) => (
              <li key={index} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                {item.file && (
                  <a href={githubLink(repository, item)} target="_blank" rel="noreferrer" className="text-inherit no-underline hover:[&_code]:border-ring">
                    <code>{item.file}{item.line ? `:${item.line}` : ""}</code>
                  </a>
                )}
                {item.note && <span className="text-muted-foreground [overflow-wrap:anywhere]">{item.note}</span>}
              </li>
            ))}
          </ul>
        </DetailBox>
      )}
    </aside>
  );
}
