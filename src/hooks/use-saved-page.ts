import { useMemo } from "react";
import { useRepositories } from "@/hooks/use-repositories";
import { useSnapshot } from "@/hooks/use-snapshot";
import { findRepositoryId } from "@/lib/api/history";
import type { RepositoryAnalysis } from "@/lib/api/types";
import { savedPageOf } from "@/lib/saved-page";
import type { SavedAnalysis } from "@/lib/saved-analysis";

export type SavedPage=
  | { status: "loading" }
  | { status: "not-associated" }
  | { status: "failed"; message: string }
  | { status: "ready"; analysis: RepositoryAnalysis; saved: SavedAnalysis };

const UNREADABLE= "This saved analysis could not be read.";

/** Carrega uma análise guardada (os repositórios do utilizador e a própria análise, já decifrada pelo backend) e prepara-a para as páginas. */
export function useSavedPage(repository: string, slug: string, snapshotId: string): SavedPage {
  const repositories= useRepositories();
  const repositoryId= repositories.state.status === "ready" ? findRepositoryId(repositories.state.repositories, repository) : null;
  const snapshot= useSnapshot(repositoryId, snapshotId);
  const detail= snapshot.state.status === "ready" ? snapshot.state.detail : null;
  const page= useMemo(() => (detail ? savedPageOf(repository, slug, detail) : null), [detail, repository, slug]);

  if (repositories.state.status === "failed") return { status: "failed", message: repositories.state.message };
  if (repositories.state.status === "loading") return { status: "loading" };
  if (!repositoryId) return { status: "not-associated" };
  if (snapshot.state.status === "failed") return { status: "failed", message: snapshot.state.message };
  if (snapshot.state.status === "loading") return { status: "loading" };
  return page ? { status: "ready", ...page } : { status: "failed", message: UNREADABLE };
}
