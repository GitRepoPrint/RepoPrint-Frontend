"use client";

import Link from "next/link";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { CanvasLoader } from "@/components/canvas/canvas-loader";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { LockedPanel } from "@/components/dashboard/locked-panel";
import { HistoryTable } from "@/components/history/history-table";
import { HistoryBodySkeleton } from "@/components/history/history-skeleton";
import { StatusPanel } from "@/components/repositories/status-panel";
import { CanvasSkeleton, DashboardSkeleton } from "@/components/skeletons/page-skeletons";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { errorMessage } from "@/lib/api/errors";
import { getSharedAnalysis, getSharedHistory, type SharedAnalysis, type SharedHistory } from "@/lib/api/shared";
import type { RepositoryAnalysis } from "@/lib/api/types";
import { SavedAnalysisProvider, type SavedAnalysis } from "@/lib/saved-analysis";
import { sharedPageOf } from "@/lib/saved-page";

type Loaded<T>= { status: "loading" } | { status: "failed"; message: string } | { status: "ready"; data: T };
type PageProps= { repositoryId: string; snapshotId?: string };

function useLoaded<T>(load: () => Promise<T>): Loaded<T> {
  const [state, setState]= useState<Loaded<T>>({ status: "loading" });
  const [start]= useState(() => load);
  useEffect(() => {
    let active= true;
    start().then(
      (data) => { if (active) setState({ status: "ready", data }); },
      (error) => { if (active) setState({ status: "failed", message: errorMessage(error, "The shared analysis did not load. Please try again.") }); },
    );
    return () => { active= false; };
  }, [start]);
  return state;
}

function Closed({ title, message }: { title: string; message: string }) {
  return (
    <StatusPanel title={title} message={message}>
      <Link href="/repositories" className="button button-primary">Back to repositories</Link>
    </StatusPanel>
  );
}

function Frame({ repositoryId, snapshotId, loading, children }: PageProps & { loading: ReactNode; children: (analysis: RepositoryAnalysis, saved: SavedAnalysis) => ReactNode }) {
  const state= useLoaded<SharedAnalysis>(() => getSharedAnalysis(repositoryId, snapshotId));
  if (state.status === "loading") return <>{loading}</>;
  if (state.status === "failed") return <Closed title="This analysis did not open" message={state.message} />;
  const page= sharedPageOf(state.data, snapshotId);
  if (!page) return <Closed title="No analysis yet" message={`${state.data.name} has no saved analysis. It appears here after the team owner opens its dashboard.`} />;
  return <SavedAnalysisProvider value={page.saved}>{children(page.analysis, page.saved)}</SavedAnalysisProvider>;
}

export function SharedDashboardPage(props: PageProps) {
  return (
    <Frame {...props} loading={<DashboardSkeleton />}>
      {(analysis) => <Suspense fallback={null}><DashboardView analysis={analysis} /></Suspense>}
    </Frame>
  );
}

export function SharedCanvasPage(props: PageProps) {
  return (
    <Frame {...props} loading={<CanvasSkeleton />}>
      {(analysis, saved) => (saved.shared?.permissions.threats ? <CanvasLoader analysis={analysis} branch={analysis.defaultBranch} /> : <main className="dashboard-main"><LockedPanel /></main>)}
    </Frame>
  );
}

export function SharedHistoryPage({ repositoryId }: { repositoryId: string }) {
  const state= useLoaded<SharedHistory>(() => getSharedHistory(repositoryId));
  if (state.status === "failed") return <Closed title="The history did not open" message={state.message} />;
  const base= `/shared/${repositoryId}`;
  return (
    <main className="repositories-main" aria-busy={state.status === "loading"}>
      <div className="repositories-intro">
        <div>
          <Link href={base} className="dashboard-back-button" aria-label="Back to the shared analysis" title="Back to the shared analysis"><Icon name="arrow" size={18} /></Link>
          <h1>Analysis history</h1>
          {state.status === "ready" && <p>{state.data.name}</p>}
        </div>
      </div>
      {state.status === "loading" && <HistoryBodySkeleton />}
      {state.status === "ready" && state.data.snapshots.length === 0 && <p className="mt-8 text-sm text-muted-foreground">No saved analyses yet. They appear here after the team owner opens the dashboard.</p>}
      {state.status === "ready" && state.data.snapshots.length > 0 && (
        <Card className="mt-8 gap-0 overflow-hidden py-0"><HistoryTable snapshots={state.data.snapshots} base={`${base}/history`} /></Card>
      )}
    </main>
  );
}
