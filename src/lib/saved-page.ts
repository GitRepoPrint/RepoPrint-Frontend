import { toGitAnalysis } from "@/lib/api/git-analysis";
import type { SnapshotDetail } from "@/lib/api/history";
import type { RepositoryAnalysis } from "@/lib/api/types";
import type { SavedAnalysis } from "@/lib/saved-analysis";

/**
 * O que as páginas de todos os dias precisam para mostrar uma análise guardada: a análise (feita pela mesma função que faz a de agora,
 * a partir das mesmas estatísticas) e onde vive a cópia. Null se faltam as estatísticas do Git, sem as quais a página não se desenha.
 */
export function savedPageOf(repository: string, slug: string, detail: SnapshotDetail): { analysis: RepositoryAnalysis; saved: SavedAnalysis } | null {
  if (!detail.git) return null;
  return {
    analysis: toGitAnalysis(repository, detail.git),
    saved: {
      id: detail.id,
      base: `/repositories/${slug}/history/${detail.id}`,
      historyHref: `/repositories/${slug}/history`,
      savedAt: detail.createdAt,
      expiresAt: detail.expiresAt,
      commitSha: detail.commitSha,
      branch: detail.branch,
      dfd: detail.dfd,
    },
  };
}
