"use client";

import { useCallback } from "react";
import { HistoryContent, type HistoryPhase } from "@/components/history/history-content";
import { useToast } from "@/components/ui/toast";
import { useAnalysisHistory } from "@/hooks/use-analysis-history";
import { useRepositories } from "@/hooks/use-repositories";
import { findRepositoryId, type SnapshotKind, type SnapshotSummary } from "@/lib/api/history";

/** Junta os dados (repositórios do utilizador e histórico do repositório) com o ecrã. Toda a apresentação está em HistoryContent. */
export function HistoryView({ repository, slug }: { repository: string; slug: string }) {
  const { notify }= useToast();
  const repositories= useRepositories();
  const repositoryId= repositories.state.status === "ready" ? findRepositoryId(repositories.state.repositories, repository) : null;
  const history= useAnalysisHistory(repositoryId);

  let phase: HistoryPhase;
  if (repositories.state.status === "failed") phase= { status: "failed", message: repositories.state.message };
  else if (repositories.state.status === "loading") phase= { status: "loading" };
  else if (!repositoryId) phase= { status: "not-associated" };
  else phase= history.state;

  const save= useCallback(async (kinds: SnapshotKind[]) => {
    const created= await history.save(kinds);
    notify(created.length === 1 ? "Snapshot saved." : `${created.length} snapshots saved.`);
  }, [history, notify]);

  const remove= useCallback(async (snapshot: SnapshotSummary) => {
    await history.remove(snapshot.id);
    notify("Snapshot deleted.");
  }, [history, notify]);

  return (
    <HistoryContent
      repository={repository}
      slug={slug}
      phase={phase}
      onSave={save}
      onDelete={remove}
      onRetry={repositories.state.status === "failed" ? repositories.retry : history.retry}
    />
  );
}
