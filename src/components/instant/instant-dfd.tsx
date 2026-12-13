"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DfdPanel } from "@/components/dashboard/dfd-tab";
import { Icon } from "@/components/ui/icon";
import { LoadingPanel } from "@/components/ui/loading-panel";
import { errorMessage } from "@/lib/api/errors";
import { codeReadSummary } from "@/lib/dfd/code-read";
import type { CodeStats } from "@/lib/dfd/code-read";
import { withoutAuxiliary } from "@/lib/dfd/focus";
import { overviewFor } from "@/lib/dfd/overview/session-overview";
import { initiallyOpen as openAtStart, previewModel } from "@/lib/dfd/preview";
import type { DfdGraph } from "@/lib/dfd/schema";
import { attachLinddunFindingsToDfdModel, repositoryLinddunFindings } from "@/linddun";
import type { LinddunReport } from "@/linddun/engine/types";
import { attachStrideFindingsToDfdModel, repositoryStrideFindings } from "@/stride";
import type { ThreatFocus } from "@/stride/components/stride-results";
import type { StrideReport } from "@/stride/engine/types";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; graph: DfdGraph; partial: boolean };

/** A ameaça a mostrar no diagrama. É um objeto novo em cada pedido, para pedir a mesma outra vez também contar. */
export type DiagramTarget = { findingId: string };

type Analysis = {
  /** O DFD que os motores analisaram (configuração e código). Sem ele desenha-se só o da configuração. */
  analysisGraph?: DfdGraph | null;
  strideReport?: StrideReport | null;
  linddunReport?: LinddunReport | null;
  target?: DiagramTarget | null;
  onOpenThreats?: (focus: ThreatFocus) => void;
};

function Diagram({ repository, overview, partial, analysisGraph, strideReport, linddunReport, target, onOpenThreats }: { repository: string; overview: DfdGraph; partial: boolean } & Analysis) {
  // o que se escolheu à mão deixa de contar quando a tabela pede outra ameaça
  const [picked, setPicked]= useState<{ id: string; target: DiagramTarget | null } | null>(null);
  const [chosen, setChosen]= useState<ReadonlySet<string> | null>(null);
  const initiallyOpen= useMemo(() => openAtStart(overview), [overview]);
  const expanded= chosen ?? initiallyOpen;
  const graph= useMemo(() => withoutAuxiliary(analysisGraph ?? overview), [analysisGraph, overview]);
  const focused= useMemo(() => previewModel(graph, expanded), [graph, expanded]);
  const findings= useMemo(() => [...repositoryStrideFindings(strideReport), ...repositoryLinddunFindings(linddunReport)], [strideReport, linddunReport]);
  const model= useMemo(() => {
    const withStride= attachStrideFindingsToDfdModel(focused.model, strideReport, findings.filter((f) => f.framework === "STRIDE"));
    return attachLinddunFindingsToDfdModel(withStride, linddunReport, findings.filter((f) => f.framework === "LINDDUN"));
  }, [focused, findings, strideReport, linddunReport]);

  const toggle= (id: string) =>
    setChosen((current) => {
      const next= new Set(current ?? initiallyOpen);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const asked= target ?? null;
  const holding= asked ? model.nodes.filter((n) => n.findingIds.includes(asked.findingId)) : [];
  const targetNode= holding.find((n) => n.kind === "process") ?? holding[0];
  const selected= picked && picked.target === asked ? picked.id : targetNode?.id;
  const first= model.nodes.find((n) => n.kind === "process") ?? model.nodes[0];
  const missing= asked && !targetNode && picked?.target !== asked ? "The component of that threat is not in this overview." : "";
  const overflow= focused.shown < focused.total ? `The overview shows the ${focused.shown} components the data flows through most, out of ${focused.total}.` : "";
  return (
    <DfdPanel
      repository={repository}
      model={model}
      findings={findings}
      nodeId={selected ?? first?.id ?? ""}
      onSelectNode={(id) => setPicked({ id, target: asked })}
      onOpenThreats={(_, focus) => focus && onOpenThreats?.(focus)}
      onToggleExpand={toggle}
      caption={[missing, overflow].filter(Boolean).join(" ") || undefined}
      inferred={{
        partial,
        files: (overview.meta.inputs as string[] | undefined)?.length ?? 0,
        fallback: overview.meta.fallback as string | undefined,
        // se a leitura do código falhou, a análise é só da configuração e o aviso diz isso
        codeRead: strideReport?.scope === "code" ? codeReadSummary(analysisGraph?.meta.stats as CodeStats | undefined) : undefined,
      }}
    />
  );
}

export function InstantDfd({ repository, ...analysis }: { repository: string } & Analysis) {
  const [state, setState]= useState<State>({ status: "loading" });
  const [attempt, setAttempt]= useState(0);

  useEffect(() => {
    let cancelled= false;
    const [owner, repo]= repository.split("/");
    overviewFor(owner, repo, false)
      .then((data) => {
        if (!cancelled) setState({ status: "ready", graph: data.graph, partial: data.partial });
      })
      .catch((error: unknown) => {
        console.error("DFD overview failed", error);
        if (!cancelled) setState({ status: "error", message: errorMessage(error, "The diagram could not be inferred. Please try again.") });
      });
    return () => {
      cancelled= true;
    };
  }, [repository, attempt]);

  const retry= useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  if (state.status === "loading") return <LoadingPanel title="Inferring the architecture" detail="Reading the configuration…" />;

  if (state.status === "error") {
    return (
      <div className="dfd-state dfd-state-error" role="alert">
        <Icon name="warning" size={22} />
        <div>
          <strong>Could not infer the diagram</strong>
          <span>{state.message}</span>
        </div>
        <button type="button" className="button button-outline" onClick={retry}>Try again</button>
      </div>
    );
  }

  return <Diagram repository={repository} overview={state.graph} partial={state.partial} {...analysis} />;
}
