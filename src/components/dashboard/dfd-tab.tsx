"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { ThreatFocus } from "@/stride/components/stride-results";
import { DfdScene, KIND_LABEL } from "@/components/dfd/dfd-scene";
import { InstallAppButton } from "@/components/dfd/install-app-button";
import { Icon } from "@/components/ui/icon";
import { LoadingPanel } from "@/components/ui/loading-panel";
import { ProgressRing } from "@/components/ui/progress-ring";
import type { DetailState, RepositoryDfdHook } from "@/hooks/use-repository-dfd";
import { codeReadSummary } from "@/lib/dfd/code-read";
import type { CodeStats } from "@/lib/dfd/code-read";
import { initiallyOpen as openAtStart, previewGraph, previewModel } from "@/lib/dfd/preview";
import { describeProgress } from "@/lib/progress";
import { isDemoRepository } from "@/lib/api/repositories";
import { risksByNode } from "@/lib/findings";
import { NodeFindings } from "@/components/dfd/node-findings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { attachLinddunFindingsToDfdModel } from "@/linddun";
import type { LinddunReport } from "@/linddun";
import { attachStrideFindingsToDfdModel } from "@/stride";
import type { StrideReport } from "@/stride";
import type { DfdEvidence, DfdModel, DfdNodeData, Finding } from "@/lib/api/types";

type DfdTabProps = {
  repository: string;
  /** O diagrama de demonstração: é o que se mostra nos repositórios de demonstração. */
  demoModel: DfdModel;
  /** O DFD do repositório real (useRepositoryDfd). Quem mostra o dashboard carrega-o, porque o relatório em PDF também o usa. */
  liveDfd?: RepositoryDfdHook;
  findings: Finding[];
  strideReport?: StrideReport | null;
  linddunReport?: LinddunReport | null;
  nodeId: string;
  onSelectNode: (id: string) => void;
  /** `focus`: as ameaças do componente, para a tabela mostrar só essas. */
  onOpenThreats: (id: string, focus?: ThreatFocus) => void;
  /** Vindo da tabela: a ameaça cujo componente se quer selecionado. */
  targetFinding?: string | null;
  onEdit: () => void;
};

export function DfdTab({ repository, demoModel, liveDfd, findings, strideReport, linddunReport, nodeId, onSelectNode, onOpenThreats, onEdit, targetFinding }: DfdTabProps) {
  if (isDemoRepository(repository) || !liveDfd) {
    return <DfdPanel repository={repository} model={demoModel} findings={findings} nodeId={nodeId} onSelectNode={onSelectNode} onOpenThreats={onOpenThreats} onEdit={onEdit} />;
  }
  return <LiveDfdTab repository={repository} liveDfd={liveDfd} findings={findings} strideReport={strideReport} linddunReport={linddunReport} onOpenThreats={onOpenThreats} onEdit={onEdit} targetFinding={targetFinding} />;
}

type LiveDfdTabProps = Pick<DfdTabProps, "repository" | "findings" | "strideReport" | "linddunReport" | "onOpenThreats" | "onEdit" | "targetFinding"> & { liveDfd: RepositoryDfdHook };

function LiveDfdTab({ repository, liveDfd, findings, strideReport, linddunReport, onOpenThreats, onEdit, targetFinding }: LiveDfdTabProps) {
  const { dfd, retry, detail, loadDetail, detailAvailable } = liveDfd;
  const [selected, setSelected] = useState<string | null>(null);
  // null = ainda não mexeu: aberto por defeito fica o "Application" (quando é só ele), para se ver o que tem dentro
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);

  // Com a análise do código junta-se ao overview; sem ela, o overview é o que há. O que está aberto decide o que se vê.
  const overview = dfd.status === "ready" ? dfd.graph : null;
  const initiallyOpen = useMemo<ReadonlySet<string>>(() => (overview ? openAtStart(overview) : new Set()), [overview]);
  const expanded = chosen ?? initiallyOpen;
  // A prévia é um resumo: sem testes, documentação nem exemplos (num repositório grande são a maior parte das pastas)
  const graph = useMemo(() => (overview ? previewGraph(overview, detail.status === "ready" ? detail.graph : null) : null), [overview, detail]);
  // Selecionar um componente não muda a prévia; abrir um muda (ver lib/dfd/preview.ts)
  const focused = useMemo(() => (graph ? previewModel(graph, expanded) : null), [graph, expanded]);
  const rawModel = focused?.model ?? null;
  const model = useMemo(() => {
    if (!rawModel) return null;
    const withStride = attachStrideFindingsToDfdModel(rawModel, strideReport, findings.filter((f) => f.framework === "STRIDE"));
    return attachLinddunFindingsToDfdModel(withStride, linddunReport, findings.filter((f) => f.framework === "LINDDUN"));
  }, [rawModel, findings, strideReport, linddunReport]);

  if (dfd.status === "loading") return <LoadingPanel title="Inferring the architecture" detail="Reading the configuration…" />;

  if (dfd.status === "error") {
    return (
      <div className="dfd-state dfd-state-error" role="alert">
        <Icon name="warning" size={22} />
        <div>
          <strong>Could not infer the diagram</strong>
          <span>{dfd.message}</span>
        </div>
        <InstallAppButton message={dfd.message} />
        <button type="button" className="button button-outline" onClick={retry}>Try again</button>
      </div>
    );
  }

  if (!graph || !model) return null;

  // Sem compose nem Dockerfiles o overview é um só componente: enquanto se lê o código não há nada de útil para mostrar,
  // por isso mostra-se o avanço (e não um desenho de um nó que depois muda)
  if (detail.status === "loading" && dfd.graph.meta.fallback === "application") {
    return <LoadingPanel title="Reading the source code" detail={detail.progress ? describeProgress(detail.progress) : "Starting…"} progress={detail.fraction} />;
  }

  const toggle = (id: string) =>
    setChosen((current) => {
      const next = new Set(current ?? initiallyOpen);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const stats = detail.status === "ready" ? (graph.meta.stats as CodeStats | undefined) : undefined;

  // Ao abrir, o primeiro processo: é onde a arquitetura começa a fazer sentido (as entidades externas vêm antes na lista)
  const first = model.nodes.find((n) => n.kind === "process") ?? model.nodes[0];
  // a prévia pode não ter o componente (mostra 10 no máximo): diz-se, em vez de selecionar outro sem aviso
  const holding = targetFinding ? model.nodes.filter((n) => n.findingIds.includes(targetFinding)) : [];
  const target = holding.find((n) => n.kind === "process") ?? holding[0];
  const missing = targetFinding && !target && selected === null ? "The component of that threat is not in this overview. Open the full diagram to find it." : "";
  const overflow = focused && focused.shown < focused.total ? `The overview shows the ${focused.shown} components the data flows through most, out of ${focused.total}. Open the full diagram to see the rest.` : "";
  return (
    <DfdPanel
      repository={repository}
      model={model}
      findings={findings}
      nodeId={selected ?? target?.id ?? first?.id ?? ""}
      onSelectNode={setSelected}
      onOpenThreats={onOpenThreats}
      onEdit={onEdit}
      onToggleExpand={toggle}
      caption={[missing, overflow].filter(Boolean).join(" ") || undefined}
      detail={{
        available: detailAvailable,
        state: detail,
        onLoad: loadDetail,
      }}
      inferred={{
        partial: dfd.partial,
        files: (dfd.graph.meta.inputs as string[] | undefined)?.length ?? 0,
        fallback: dfd.graph.meta.fallback as string | undefined,
        codeRead: detail.status === "ready" ? codeReadSummary(stats) : undefined,
      }}
    />
  );
}

type DetailControls = {
  /** Há um backend de análise de código configurado. */
  available: boolean;
  state: DetailState;
  onLoad: () => void;
};

type PanelProps = Omit<DfdTabProps, "demoModel" | "strideReport" | "linddunReport" | "onEdit" | "targetFinding"> & {
  model: DfdModel;
  onEdit?: () => void;
  inferred?: { partial: boolean; files: number; fallback?: string; codeRead?: string };
  detail?: DetailControls;
  onToggleExpand?: (id: string) => void;
  /** Quanto do diagrama se está a ver, por baixo do aviso. */
  caption?: string;
};

function DetailBar({ detail }: { detail: DetailControls }) {
  const { state } = detail;
  return (
    <div className="dfd-detail-controls">
      {state.status === "idle" && (
        <button type="button" className="button button-outline" onClick={detail.onLoad}><Icon name="code" size={15} /> Add code-level detail</button>
      )}
      {state.status === "loading" && (
        <span role="status" className="dfd-detail-progress">
          <ProgressRing value={state.fraction} size={36} label="Reading the source code" />
          {state.progress ? describeProgress(state.progress) : "Starting…"}
        </span>
      )}
      {state.status === "error" && (
        <>
          <span className="dfd-detail-error" role="alert">{state.message}</span>
          <InstallAppButton message={state.message} />
          <button type="button" className="button button-outline" onClick={detail.onLoad}>Try again</button>
        </>
      )}
    </div>
  );
}

const githubLink = (repository: string, evidence: DfdEvidence) =>
  `https://github.com/${repository}/blob/HEAD/${evidence.file!.split("/").map(encodeURIComponent).join("/")}${evidence.line ? `#L${evidence.line}` : ""}`;

function Evidence({ repository, node }: { repository: string; node: DfdNodeData }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label={`Where ${node.title} comes from`}>
      {node.evidence?.map((item, index) => (
        <li key={index} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
          {item.file ? (
            <a href={githubLink(repository, item)} target="_blank" rel="noreferrer" className="text-inherit no-underline hover:[&_code]:border-ring">
              <code>{item.file}{item.line ? `:${item.line}` : ""}</code>
            </a>
          ) : null}
          {item.note ? <span className="text-muted-foreground [overflow-wrap:anywhere]">{item.note}</span> : null}
        </li>
      ))}
    </ul>
  );
}

const CONFIDENCE_BADGE = { high: "good", medium: "medium", low: "high" } as const;

/** Caixa compacta com um título pequeno, para os detalhes do componente. */
function DetailBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">{title}</span>
      {children}
    </div>
  );
}

export function DfdPanel({ repository, model, findings, nodeId, onSelectNode, onOpenThreats, onEdit, inferred, detail, onToggleExpand, caption }: PanelProps) {
  const risks = risksByNode(model, findings);
  const current = risks.find((risk) => risk.node.id === nodeId) ?? risks[0];
  const summary = Object.fromEntries(risks.map((risk) => [risk.node.id, { severity: risk.severity, count: risk.findings.length }]));
  if (!current) return <p className="dfd-node-empty">There is nothing to show for this repository yet.</p>;
  const { node, findings: nodeFindings } = current;

  return (
    <div className="dfd-tab">
      {(inferred || caption || detail?.available || onEdit) && (
        <div className="dfd-tab-header">
          {(inferred || caption) && (
            <p className="dfd-notice" role="note">
              <Icon name="info" size={15} />
              <span>
                {inferred && (
                  <>
                    {inferred.fallback === "application"
                      ? `No compose files or Dockerfiles were found, so the configuration shows one application with what its dependencies reveal.${detail && !detail.available ? " Connect the code analysis service (NEXT_PUBLIC_BACKEND_URL) to see what the code does." : ""}`
                      : `Inferred from ${inferred.files} configuration file${inferred.files === 1 ? "" : "s"} (compose, Dockerfiles, manifests).`}{" "}
                    {inferred.codeRead === undefined
                      ? "Source code is not read here."
                      : `Combined with the code analysis (${inferred.codeRead}): open a component to see its parts.`}
                    {inferred.partial && " Some files could not be read, so the diagram may be incomplete."}
                  </>
                )}
                {caption && <span className="dfd-focus-caption"> {caption}</span>}
              </span>
            </p>
          )}
          {detail?.available && <DetailBar detail={detail} />}
          {onEdit && <button type="button" className="button dfd-edit-button" onClick={onEdit}><Icon name="external" size={16} /> Edit DFD in Full Canvas</button>}
        </div>
      )}
      <section className="dfd-preview-section" aria-label="Inferred Architecture and Data Flow Diagram">
        <div className="dfd-layout">
          <DfdScene model={model} risk={summary} selected={node.id} onSelect={onSelectNode} fit={Boolean(inferred)} />
          <aside className="dfd-node-panel" aria-live="polite" aria-labelledby="dfd-node-title">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="dfd-node-panel-kicker">Selected component</span>
                <h3 id="dfd-node-title">{node.title}</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="dfd-node-panel-meta">{KIND_LABEL[node.kind]} · {node.classification}</span>
                  <code>{node.code}</code>
                  {node.confidence && <Badge variant={CONFIDENCE_BADGE[node.confidence]} className="capitalize">{node.confidence} confidence</Badge>}
                  {node.technology && <Badge variant="outline">{node.technology}</Badge>}
                </div>
              </div>
              {(Boolean(node.expandable && onToggleExpand) || nodeFindings.length > 0) && (
                <div className="flex flex-wrap gap-2">
                  {node.expandable && onToggleExpand ? (
                    <Button type="button" variant="outline" onClick={() => onToggleExpand(node.id)} aria-expanded={node.expanded}>
                      {node.expanded ? "Collapse parts" : `Show ${node.expandable} ${node.expandable === 1 ? "part" : "parts"}`}
                    </Button>
                  ) : null}
                  {nodeFindings.length > 0 && (
                    <Button type="button" onClick={() => onOpenThreats(node.id, { label: node.title, findingIds: nodeFindings.map((f) => f.id) })}>Open in Threat Modeling</Button>
                  )}
                </div>
              )}
            </div>
            {(node.evidence || (node.facts && node.facts.length > 0)) && (
              <div className={cn("grid gap-3", node.evidence && node.facts && node.facts.length > 0 && "md:grid-cols-2")}>
                {node.evidence && (
                  <DetailBox title="Where this comes from">
                    <Evidence repository={repository} node={node} />
                  </DetailBox>
                )}
                {node.facts && node.facts.length > 0 && (
                  <DetailBox title="Details">
                    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-foreground">
                      {node.facts.map((fact) => <li key={fact} className="[overflow-wrap:anywhere]">{fact}</li>)}
                    </ul>
                  </DetailBox>
                )}
              </div>
            )}
            {nodeFindings.length > 0 ? (
              <NodeFindings key={node.id} findings={nodeFindings} />
            ) : !node.evidence ? (
              <p className="dfd-node-empty">No findings on this component.</p>
            ) : null}
          </aside>
        </div>
      </section>
    </div>
  );
}
