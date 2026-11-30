"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { TeamTab } from "@/components/dashboard/team-tab";
import { DfdScene } from "@/components/dfd/dfd-scene";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toGitAnalysis } from "@/lib/api/git-analysis";
import { kindLabel, type DfdSummary, type SnapshotDetail } from "@/lib/api/history";
import { applyOverview, withoutAuxiliary } from "@/lib/dfd/focus";
import { project } from "@/lib/dfd/project";
import type { DfdGraph, GraphNodeKind } from "@/lib/dfd/schema";
import { graphToDfdModel } from "@/lib/dfd/to-model";
import { formatExpires, formatSavedAt, shortCommit } from "@/lib/history-format";

export type SnapshotPhase=
  | { status: "loading" }
  | { status: "not-associated" }
  | { status: "failed"; message: string }
  | { status: "ready"; detail: SnapshotDetail };

export type SnapshotContentProps= { repository: string; slug: string; phase: SnapshotPhase };

const NODE_KIND: Record<GraphNodeKind, string>= { process: "Process", data_store: "Data store", external_entity: "External entity" };
const noop= () => {};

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

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="gap-1 py-4">
      <CardContent className="grid gap-1 px-5">
        <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">{label}</span>
        <strong className="font-heading text-2xl">{value}</strong>
      </CardContent>
    </Card>
  );
}

function DiagramPreview({ graph }: { graph: DfdGraph }) {
  // O mesmo caminho da prévia do dashboard (sem testes nem documentação, no máximo 10 componentes), só de leitura
  const model= useMemo(() => graphToDfdModel(applyOverview(project(withoutAuxiliary(graph), { expanded: new Set() })).view), [graph]);
  return <DfdScene model={model} risk={{}} selected="" onSelect={noop} fit />;
}

function DfdSnapshot({ graph, summary }: { graph: DfdGraph; summary: DfdSummary }) {
  return (
    <section className="mt-8 grid gap-6" aria-label="Data flow diagram as it was saved">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <Stat label="Components" value={summary.nodes} />
        <Stat label="Connections" value={summary.edges} />
        <Stat label="Data flows" value={summary.flows} />
        <Stat label="Files parsed" value={summary.filesParsed} />
        <Stat label="Routes" value={summary.routes} />
      </div>

      {(summary.languages.length > 0 || summary.sampled) && (
        <div className="flex flex-wrap items-center gap-2">
          {summary.languages.map((language) => <Badge key={language.name} variant="secondary">{language.name} · {language.files}</Badge>)}
          {summary.sampled && <span className="text-sm text-muted-foreground">The repository was sampled: not every file was read.</span>}
        </div>
      )}

      <DiagramPreview graph={graph} />

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="border-b border-border px-6 py-4">
          <CardTitle>All components</CardTitle>
        </CardHeader>
        <div className="max-h-96 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-6">Name</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Technology</TableHead>
                <TableHead className="pr-6">Path</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {graph.nodes.map((node) => (
                <TableRow key={node.id}>
                  <TableCell className="pl-6 font-medium">{node.name}</TableCell>
                  <TableCell><Badge variant="outline">{NODE_KIND[node.kind]}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{node.technology ?? "—"}</TableCell>
                  <TableCell className="pr-6 font-mono text-xs text-muted-foreground">{node.path ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </section>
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

export function SnapshotContent({ repository, slug, phase }: SnapshotContentProps) {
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
              <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
                <Fact label="Type"><Badge variant={detail.kind === "dfd" ? "info" : "default"}>{kindLabel(detail.kind)}</Badge></Fact>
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

          {detail.kind === "git" && <div className="mt-8"><TeamTab analysis={toGitAnalysis(repository, detail.activity)} /></div>}
          {detail.kind === "dfd" && <DfdSnapshot graph={detail.graph} summary={detail.summary} />}
        </>
      )}
    </main>
  );
}
