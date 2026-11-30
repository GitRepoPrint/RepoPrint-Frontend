"use client";

import { SnapshotContent, type SnapshotPhase } from "@/components/history/snapshot-content";
import { useRepositories } from "@/hooks/use-repositories";
import { useSnapshot } from "@/hooks/use-snapshot";
import { findRepositoryId } from "@/lib/api/history";

/** Junta os dados (repositórios do utilizador e o registo) com o ecrã. A apresentação está toda em SnapshotContent. */
export function SnapshotView({ repository, slug, snapshotId }: { repository: string; slug: string; snapshotId: string }) {
  const repositories= useRepositories();
  const repositoryId= repositories.state.status === "ready" ? findRepositoryId(repositories.state.repositories, repository) : null;
  const snapshot= useSnapshot(repositoryId, snapshotId);

  let phase: SnapshotPhase;
  if (repositories.state.status === "failed") phase= { status: "failed", message: repositories.state.message };
  else if (repositories.state.status === "loading") phase= { status: "loading" };
  else if (!repositoryId) phase= { status: "not-associated" };
  else phase= snapshot.state;

  return <SnapshotContent repository={repository} slug={slug} phase={phase} />;
}
