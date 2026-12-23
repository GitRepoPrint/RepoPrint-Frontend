"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { HistoryBodySkeleton } from "@/components/history/history-skeleton";
import { HistoryTable } from "@/components/history/history-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import type { SnapshotSummary } from "@/lib/api/history";

export type HistoryPhase=
  | { status: "loading" }
  | { status: "not-associated" }
  | { status: "failed"; message: string }
  | { status: "ready"; snapshots: SnapshotSummary[] };

export type HistoryContentProps= {
  repository: string;
  slug: string;
  phase: HistoryPhase;
  onDelete: (snapshot: SnapshotSummary) => Promise<void>;
  onRetry: () => void;
};

function StateCard({ title, message, role, children }: { title: string; message: string; role?: "alert" | "status"; children?: ReactNode }) {
  return (
    <Card className="mt-8" role={role}>
      <CardContent className="py-6 text-center">
        <p className="font-heading text-base font-semibold text-foreground">{title}</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{message}</p>
        {children && <div className="mt-5 flex justify-center">{children}</div>}
      </CardContent>
    </Card>
  );
}

export function HistoryContent({ repository, slug, phase, onDelete, onRetry }: HistoryContentProps) {
  const snapshots= phase.status === "ready" ? phase.snapshots : [];

  return (
    <main className="repositories-main" aria-busy={phase.status === "loading"}>
      <div className="repositories-intro">
        <div>
          <Link href={`/repositories/${slug}`} className="dashboard-back-button" aria-label="Back to the repository dashboard" title="Back to the repository dashboard">
            <Icon name="arrow" size={18} />
          </Link>
          <h1>Analysis history</h1>
          <p>{repository}</p>
        </div>
      </div>

      {phase.status === "loading" && <HistoryBodySkeleton />}

      {phase.status === "failed" && (
        <StateCard title="The history did not load" message={phase.message} role="alert">
          <Button onClick={onRetry}>Try again</Button>
        </StateCard>
      )}

      {phase.status === "not-associated" && (
        <StateCard title="Associate this repository first" message="The history is saved per repository, so it has to be one of your repositories. Associate it and come back.">
          <Button asChild><Link href="/repositories">Go to your repositories</Link></Button>
        </StateCard>
      )}

      {phase.status === "ready" && snapshots.length === 0 && (
        <StateCard title="No saved analyses yet" message="Each analysis is saved automatically when you open this repository's dashboard. Open it and it will show up here." />
      )}

      {phase.status === "ready" && snapshots.length > 0 && (
        <section className="mt-8" aria-label="Saved analyses">
          <p className="mb-4 text-sm text-muted-foreground">
            <strong className="font-semibold text-foreground">{snapshots.length} saved {snapshots.length === 1 ? "analysis" : "analyses"}.</strong>{" "}
            Each one is saved automatically when you open the dashboard (at most once per commit per hour) and keeps the diagram and the Git statistics exactly as they were.
          </p>
          <Card className="gap-0 overflow-hidden py-0">
            <HistoryTable snapshots={snapshots} base={`/repositories/${slug}/history`} onDelete={onDelete} />
          </Card>
        </section>
      )}
    </main>
  );
}
