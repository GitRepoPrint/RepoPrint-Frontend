"use client";

import { KIND_NAME, KindGlyph } from "@/components/dfd/kind-glyph";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import type { DfdEvidence, DfdNodeData, Finding } from "@/lib/api/types";
import type { DfdFlowNode } from "@/lib/dfd/graph";
import { countBySeverity, prioritize, SEVERITY_LABEL } from "@/lib/findings";
import { cn } from "@/lib/utils";

type InspectorProps = {
  node: DfdFlowNode;
  findings: Finding[];
  /** O mesmo componente na análise (tecnologia, de onde vem): um nó acrescentado à mão não o tem. */
  details?: DfdNodeData;
  repository: string;
  onClose: () => void;
  className?: string;
};

const githubLink = (repository: string, evidence: DfdEvidence) =>
  `https://github.com/${repository}/blob/HEAD/${evidence.file!.split("/").map(encodeURIComponent).join("/")}${evidence.line ? `#L${evidence.line}` : ""}`;

function SectionTitle({ id, children, count }: { id?: string; children: string; count?: number }) {
  return (
    <h3 id={id} className="m-0 flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
      {children}
      {count !== undefined && <span className="text-foreground">{count}</span>}
    </h3>
  );
}

/** Um finding, fechado: severidade e o nome. Aberto: o impacto e como mitigar (divulgação progressiva). */
function FindingItem({ finding, open }: { finding: Finding; open: boolean }) {
  return (
    <Collapsible defaultOpen={open} className="group rounded-lg border border-border bg-background/40">
      <CollapsibleTrigger className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg p-3 text-left outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring/60">
        {finding.severity ? <Badge variant={finding.severity}>{SEVERITY_LABEL[finding.severity]}</Badge> : <Badge variant="outline">Info</Badge>}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm leading-snug font-semibold text-foreground">{finding.category}</span>
          <span className="text-xs text-muted-foreground">{finding.framework} · {finding.ref}</span>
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

/**
 * Painel do componente selecionado. Só aparece com uma seleção (o canvas fica com o espaço todo no resto do tempo) e segue a
 * ordem do que interessa: o que é, quantos problemas tem e quais, e só depois de onde vem.
 */
export function Inspector({ node, findings, details, repository, onClose, className }: InspectorProps) {
  const nodeFindings = prioritize(findings.filter((f) => node.data.findingIds.includes(f.id)));
  const severities = countBySeverity(nodeFindings);
  const evidence = details?.evidence?.filter((item) => item.file || item.note) ?? [];

  return (
    <aside className={cn("flex w-[360px] shrink-0 flex-col border-l border-border bg-card", className)} aria-labelledby="inspector-title">
      <header className="flex items-start gap-3 border-b border-border p-4">
        <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
          <KindGlyph kind={node.data.kind} size={20} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id="inspector-title" className="m-0 text-base leading-snug font-semibold [overflow-wrap:anywhere] text-foreground">{node.data.title}</h2>
          <span className="text-xs text-muted-foreground">{KIND_NAME[node.data.kind]} · {node.data.classification}</span>
        </div>
        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground" aria-label="Close" onClick={onClose}>
          <Icon name="close" size={16} />
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className="font-mono">{node.data.code}</Badge>
          {details?.technology && <Badge variant="outline">{details.technology}</Badge>}
          {details?.confidence && <Badge variant="outline" className="capitalize">{details.confidence} confidence</Badge>}
        </div>

        <section className="flex flex-col gap-3" aria-labelledby="inspector-findings">
          <div className="flex items-center justify-between gap-2">
            <SectionTitle id="inspector-findings" count={nodeFindings.length}>Findings</SectionTitle>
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
            <p className="m-0 flex items-center gap-2 rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">
              <Icon name="shield" size={16} /> No findings on this component.
            </p>
          )}
        </section>

        {(evidence.length > 0 || (details?.facts?.length ?? 0) > 0) && (
          <>
            <Separator />
            <section className="flex flex-col gap-3">
              <SectionTitle>Where this comes from</SectionTitle>
              {details?.facts && details.facts.length > 0 && (
                <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                  {details.facts.map((fact) => <li key={fact}><Badge variant="secondary" className="font-normal">{fact}</Badge></li>)}
                </ul>
              )}
              {evidence.length > 0 && (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
                  {evidence.map((item, index) => (
                    <li key={index} className="flex min-w-0 flex-col gap-0.5">
                      {item.file && (
                        <a href={githubLink(repository, item)} target="_blank" rel="noreferrer" className="truncate font-mono text-xs text-primary no-underline hover:underline">
                          {item.file}{item.line ? `:${item.line}` : ""}
                        </a>
                      )}
                      {item.note && <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.note}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
