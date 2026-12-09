"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DfdPanel } from "@/components/dashboard/dfd-tab";
import { Icon } from "@/components/ui/icon";
import { LoadingPanel } from "@/components/ui/loading-panel";
import { errorMessage } from "@/lib/api/errors";
import { applyOverview, withoutAuxiliary } from "@/lib/dfd/focus";
import { overviewFor } from "@/lib/dfd/overview/session-overview";
import { project } from "@/lib/dfd/project";
import type { DfdGraph } from "@/lib/dfd/schema";
import { graphToDfdModel } from "@/lib/dfd/to-model";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; graph: DfdGraph; partial: boolean };

const noop= () => undefined;

function Diagram({ repository, graph, partial }: { repository: string; graph: DfdGraph; partial: boolean }) {
  const [selected, setSelected]= useState<string | null>(null);
  const [chosen, setChosen]= useState<ReadonlySet<string> | null>(null);
  const initiallyOpen= useMemo<ReadonlySet<string>>(() => new Set(graph.meta.fallback === "application" ? ["process:application"] : []), [graph]);
  const expanded= chosen ?? initiallyOpen;
  const trimmed= useMemo(() => withoutAuxiliary(graph), [graph]);
  const view= useMemo(() => project(trimmed, { expanded }), [trimmed, expanded]);
  const boost= useMemo<ReadonlySet<string>>(() => new Set(trimmed.nodes.filter((n) => n.parent && expanded.has(n.parent)).map((n) => n.id)), [trimmed, expanded]);
  const focused= useMemo(() => applyOverview(view, { boost }), [view, boost]);
  const model= useMemo(() => graphToDfdModel(focused.view), [focused]);

  const toggle= (id: string) =>
    setChosen((current) => {
      const next= new Set(current ?? initiallyOpen);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const first= model.nodes.find((n) => n.kind === "process") ?? model.nodes[0];
  return (
    <DfdPanel
      repository={repository}
      model={model}
      findings={[]}
      nodeId={selected ?? first?.id ?? ""}
      onSelectNode={setSelected}
      onOpenThreats={noop}
      onToggleExpand={toggle}
      caption={focused.shown < focused.total ? `The overview shows the ${focused.shown} components the data flows through most, out of ${focused.total}.` : undefined}
      inferred={{
        partial,
        files: (graph.meta.inputs as string[] | undefined)?.length ?? 0,
        fallback: graph.meta.fallback as string | undefined,
      }}
    />
  );
}

export function InstantDfd({ repository }: { repository: string }) {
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

  return <Diagram repository={repository} graph={state.graph} partial={state.partial} />;
}
