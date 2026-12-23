import { toGitAnalysis } from "@/lib/api/git-analysis";
import type { SnapshotDetail } from "@/lib/api/history";
import type { SharedAnalysis } from "@/lib/api/shared";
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

const HIDDEN_ACTIVITY= {
  total_commits: 0, active_contributors: 0, contributors_window: { complete: true, commits_read: 0, since: "" }, bots_excluded: 0, median_pr_merge_time: null,
  open_issues: 0, refresh_available_at: "", cached: true,
  raw_metrics: { commits_last_30d: 0, commits_last_90d: 0, commits_per_week_90d: 0, open_prs: 0, merged_prs_sampled: 0, stars: 0 },
};

/** A análise partilhada por uma equipa. Sem acesso às estatísticas, os zeros nunca se mostram: a aba está trancada. */
export function sharedPageOf(result: SharedAnalysis, snapshotId?: string): { analysis: RepositoryAnalysis; saved: SavedAnalysis } | null {
  const { id, name, teams, permissions, history, snapshot }= result;
  if (!snapshot) return null;
  const base= `/shared/${id}`;
  const branch= snapshot.branch ?? "Not available";
  const git= snapshot.git ?? { ...HIDDEN_ACTIVITY, default_branch: branch, fetched_at: snapshot.createdAt, commit_sha: snapshot.commitSha };
  return {
    analysis: toGitAnalysis(name, git),
    saved: {
      id: snapshot.id,
      base: snapshotId ? `${base}/history/${snapshotId}` : base,
      historyHref: history ? `${base}/history` : null,
      savedAt: snapshot.createdAt,
      expiresAt: snapshot.expiresAt,
      commitSha: snapshot.commitSha,
      branch: snapshot.branch,
      dfd: snapshot.dfd,
      shared: { repositoryId: id, teams, permissions: { git_stats: permissions.git_stats && snapshot.git !== null, threats: permissions.threats }, latest: !snapshotId },
    },
  };
}
