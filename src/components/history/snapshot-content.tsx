"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { TABS } from "@/components/dashboard/dashboard-view";
import { NotAvailableCard } from "@/components/dashboard/not-available-card";
import { TeamTab } from "@/components/dashboard/team-tab";
import { SavedDiagram } from "@/components/history/saved-diagram";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toGitAnalysis } from "@/lib/api/git-analysis";
import type { SnapshotDetail } from "@/lib/api/history";
import { formatExpires, formatSavedAt, shortCommit } from "@/lib/history-format";

export type SnapshotPhase=
  | { status: "loading" }
  | { status: "not-associated" }
  | { status: "failed"; message: string }
  | { status: "ready"; detail: SnapshotDetail };

type TabId= (typeof TABS)[number]["id"];

export type SnapshotContentProps= { repository: string; slug: string; phase: SnapshotPhase; defaultTab?: TabId };

function StateCard({ title, message, role, children }: { title: string; message: string; role?: "alert"; children?: ReactNode }) {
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

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <dt className="font-mono text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function Loading() {
  return (
    <>
      <span className="sr-only" role="status">Loading the saved analysis</span>
      <Card className="mt-8">
        <CardContent className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} width="80%" height={34} />)}
        </CardContent>
      </Card>
      <div className="mt-6"><Skeleton width="100%" height={280} /></div>
    </>
  );
}

/** As três abas do dashboard, com o que se guardou: o diagrama inteiro, a equipa e a higiene como estavam, e a modelação de ameaças ainda por haver. */
function SavedDashboard({ repository, detail, defaultTab }: { repository: string; detail: SnapshotDetail; defaultTab?: TabId }) {
  const [tab, setTab]= useState<TabId>(defaultTab ?? (detail.dfd ? "dfd" : "team"));

  return (
    <Tabs value={tab} onValueChange={(value) => setTab(value as TabId)} className="mt-8">
      <TabsList className="flex-wrap gap-x-8" aria-label="Saved analysis sections">
        {TABS.map(({ id, label }) => <TabsTrigger key={id} value={id}>{label}</TabsTrigger>)}
      </TabsList>
      <TabsContent value="threats">
        <NotAvailableCard title="Threat Modeling and Architectural Posture" reason="Threat modeling is not part of the saved analyses yet, so there is nothing to show here." />
      </TabsContent>
      <TabsContent value="dfd">
        {detail.dfd
          ? <SavedDiagram graph={detail.dfd} repository={repository} />
          : <NotAvailableCard title="Inferred Architecture and Data Flow Diagram" reason="The diagram could not be built when this analysis was saved, so only the Git statistics were kept." />}
      </TabsContent>
      <TabsContent value="team">
        {detail.git
          ? <TeamTab analysis={toGitAnalysis(repository, detail.git)} />
          : <NotAvailableCard title="Team Dynamics and Repository Hygiene" reason="The Git statistics were not part of this saved analysis." />}
      </TabsContent>
    </Tabs>
  );
}

export function SnapshotContent({ repository, slug, phase, defaultTab }: SnapshotContentProps) {
  const historyHref= `/repositories/${slug}/history`;
  const detail= phase.status === "ready" ? phase.detail : null;

  return (
    <main className="repositories-main" aria-busy={phase.status === "loading"}>
      <div className="repositories-intro">
        <div>
          <Link href={historyHref} className="dashboard-back-button" aria-label="Back to the history" title="Back to the history">
            <Icon name="arrow" size={18} />
          </Link>
          <h1>Saved analysis</h1>
          <p>{repository}</p>
        </div>
      </div>

      {phase.status === "loading" && <Loading />}

      {phase.status === "failed" && (
        <StateCard title="This saved analysis did not load" message={phase.message} role="alert">
          <Button asChild><Link href={historyHref}>Back to the history</Link></Button>
        </StateCard>
      )}

      {phase.status === "not-associated" && (
        <StateCard title="Associate this repository first" message="The history is saved per repository, so it has to be one of your repositories.">
          <Button asChild><Link href="/repositories">Go to your repositories</Link></Button>
        </StateCard>
      )}

      {detail && (
        <>
          <Card className="mt-8">
            <CardContent>
              <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <Fact label="Saved">{formatSavedAt(detail.createdAt)}</Fact>
                <Fact label="Commit"><span className="font-mono text-xs">{shortCommit(detail.commitSha)}</span></Fact>
                <Fact label="Branch">{detail.branch ?? "—"}</Fact>
                <Fact label="Expires">{formatExpires(detail.expiresAt)}</Fact>
              </dl>
              <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
                <Icon name="lock" size={14} /> This is a saved copy: it shows the repository as it was on that date, and it does not change.
              </p>
            </CardContent>
          </Card>
          <SavedDashboard repository={repository} detail={detail} defaultTab={defaultTab} />
        </>
      )}
    </main>
  );
}
