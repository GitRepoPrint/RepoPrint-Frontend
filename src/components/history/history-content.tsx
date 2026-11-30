"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { HistoryBodySkeleton } from "@/components/history/history-skeleton";
import { HistoryTable } from "@/components/history/history-table";
import { SaveSnapshotDialog } from "@/components/history/save-snapshot-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { filterSnapshots } from "@/hooks/analysis-history-state";
import { AVAILABLE_KINDS, RESERVED_KINDS, kindLabel, type SnapshotKind, type SnapshotSummary } from "@/lib/api/history";

export type HistoryPhase=
  | { status: "loading" }
  | { status: "not-associated" }
  | { status: "failed"; message: string }
  | { status: "ready"; snapshots: SnapshotSummary[] };

type Filter= SnapshotKind | "all";

export type HistoryContentProps= {
  repository: string;
  slug: string;
  phase: HistoryPhase;
  onSave: (kinds: SnapshotKind[]) => Promise<void>;
  onDelete: (snapshot: SnapshotSummary) => Promise<void>;
  onRetry: () => void;
  defaultFilter?: Filter;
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

function Count({ value }: { value: number }) {
  return <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{value}</span>;
}

export function HistoryContent({ repository, slug, phase, onSave, onDelete, onRetry, defaultFilter= "all" }: HistoryContentProps) {
  const [filter, setFilter]= useState<Filter>(defaultFilter);
  const snapshots= phase.status === "ready" ? phase.snapshots : [];
  const visible= filterSnapshots(snapshots, filter);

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
        <SaveSnapshotDialog onSave={onSave} disabled={phase.status !== "ready"} />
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
        <StateCard title="No saved analyses yet" message="Save a snapshot to keep the data flow diagram and the Git statistics as they are today, and compare with them later." />
      )}

      {phase.status === "ready" && snapshots.length > 0 && (
        <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)} className="mt-8">
          <TabsList>
            <TabsTrigger value="all">All <Count value={snapshots.length} /></TabsTrigger>
            {AVAILABLE_KINDS.map((kind) => (
              <TabsTrigger key={kind} value={kind}>{kindLabel(kind)} <Count value={filterSnapshots(snapshots, kind).length} /></TabsTrigger>
            ))}
            {RESERVED_KINDS.map((kind) => (
              <TabsTrigger key={kind} value={kind} disabled>{kindLabel(kind)} <Badge variant="outline">Soon</Badge></TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={filter}>
            {visible.length > 0 ? (
              <Card className="gap-0 overflow-hidden py-0">
                <HistoryTable snapshots={visible} slug={slug} onDelete={onDelete} />
              </Card>
            ) : (
              <StateCard title={`No ${filter === "all" ? "analyses" : kindLabel(filter)} saved yet`} message="Use Save snapshot to keep one." />
            )}
          </TabsContent>
        </Tabs>
      )}
    </main>
  );
}
