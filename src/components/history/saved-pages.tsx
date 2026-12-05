"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { CanvasLoader } from "@/components/canvas/canvas-loader";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { StatusPanel } from "@/components/repositories/status-panel";
import { CanvasSkeleton, DashboardSkeleton } from "@/components/skeletons/page-skeletons";
import { useSavedPage, type SavedPage } from "@/hooks/use-saved-page";
import { SavedAnalysisProvider } from "@/lib/saved-analysis";

type PageProps= { repository: string; slug: string; snapshotId: string };

/** O que se vê quando a cópia guardada não se pode mostrar: o motivo e o caminho de volta. */
function Unavailable({ page, slug }: { page: Exclude<SavedPage, { status: "loading" | "ready" }>; slug: string }) {
  if (page.status === "not-associated") {
    return (
      <StatusPanel title="Associate this repository first" message="The history is saved per repository, so it has to be one of your repositories.">
        <Link href="/repositories" className="button button-primary">Go to your repositories</Link>
      </StatusPanel>
    );
  }
  return (
    <StatusPanel title="This saved analysis did not load" message={page.message}>
      <Link href={`/repositories/${slug}/history`} className="button button-primary">Back to the history</Link>
    </StatusPanel>
  );
}

function Frame({ page, slug, loading, children }: { page: SavedPage; slug: string; loading: ReactNode; children: (page: Extract<SavedPage, { status: "ready" }>) => ReactNode }) {
  if (page.status === "loading") return <>{loading}</>;
  if (page.status !== "ready") return <Unavailable page={page} slug={slug} />;
  return <SavedAnalysisProvider value={page.saved}>{children(page)}</SavedAnalysisProvider>;
}

/** O dashboard do repositório (o de todos os dias), com o que se guardou. */
export function SavedDashboardPage({ repository, slug, snapshotId }: PageProps) {
  const page= useSavedPage(repository, slug, snapshotId);
  return (
    <Frame page={page} slug={slug} loading={<DashboardSkeleton />}>
      {({ analysis }) => (
        // Suspense: o DashboardView lê ?tab= com useSearchParams (e não acrescenta nenhum elemento ao DOM)
        <Suspense fallback={null}>
          <DashboardView analysis={analysis} />
        </Suspense>
      )}
    </Frame>
  );
}

/** A página do diagrama completo (a de todos os dias), com o que se guardou. */
export function SavedCanvasPage({ repository, slug, snapshotId }: PageProps) {
  const page= useSavedPage(repository, slug, snapshotId);
  const wanted= useSearchParams().get("branch");
  return (
    <Frame page={page} slug={slug} loading={<CanvasSkeleton />}>
      {({ analysis }) => <CanvasLoader analysis={analysis} branch={wanted && analysis.branches.includes(wanted) ? wanted : analysis.defaultBranch} />}
    </Frame>
  );
}
