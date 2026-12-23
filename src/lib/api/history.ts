import { isDfdGraph, type DfdGraph } from "@/lib/dfd/schema";
import { ApiError } from "./errors";
import { isBackendActivity, type BackendActivity } from "./git-analysis";
import type { SavedRepository } from "./types";

/**
 * Uma entrada do histórico é uma análise inteira: o diagrama e as estatísticas do Git, tal como estavam quando o utilizador abriu o
 * repositório. Guarda-se sozinha (ver use-record-analysis.ts); aqui só se lê, se abre e se apaga.
 */

export type DfdSummary= {
  nodes: number; edges: number; flows: number; processes: number; dataStores: number; externalEntities: number;
  filesParsed: number; routes: number; sampled: boolean; languages: { name: string; files: number }[];
};

export type GitSummary= {
  totalCommits: number; activeContributors: number; medianPrMergeTime: number | null; openIssues: number;
  ciPassing: boolean | null; license: string | null; branches: number | null;
};

/** O resumo (só números) de cada parte que a entrada tem. Partes que esta versão ainda não conhece (STRIDE, LINDDUN) ignoram-se. */
export type SnapshotParts= { dfd?: DfdSummary; git?: GitSummary };

export type SnapshotSummary= {
  id: string; schemaVersion: number; createdAt: string; expiresAt: string; commitSha: string | null; branch: string | null; parts: SnapshotParts;
};

/**
 * O diagrama tal como a página do repositório o usa para se desenhar: o overview (inferido da configuração), o grafo do código (se
 * a análise de código correu) e se a leitura ficou incompleta. Guarda-se isto, e não os dois já juntos, para a página guardada passar
 * pelo mesmo código da página de todos os dias e ficar igual.
 */
export type SavedDfd= { overview: DfdGraph; detail: DfdGraph | null; partial: boolean };

export type SnapshotDetail= SnapshotSummary & { dfd: SavedDfd | null; git: BackendActivity | null };

type Fetcher= (input: string, init?: RequestInit) => Promise<Response>;

const SESSION_EXPIRED= "Your session expired. Sign in again.";
const UNREACHABLE= "Could not reach RepoPrint. Check your connection and try again.";
const UNAVAILABLE= "The history is not available right now. Try again later.";
const GONE= "This saved analysis no longer exists. It may have been deleted or expired.";
const LOAD_FAILED= "Could not load the history. Please try again.";
const RECORD_FAILED= "Could not save the analysis to the history.";
const UNREADABLE= "This saved analysis could not be read.";
const DELETE_FAILED= "Could not delete the analysis. Please try again.";

const isRecord= (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText= (value: unknown): value is string => typeof value === "string";
const isCount= (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isDate= (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));
const isBoolean= (value: unknown): value is boolean => typeof value === "boolean";
const nullable= <T>(check: (value: unknown) => value is T) => (value: unknown): value is T | null => value === null || check(value);

/** Procura o id do repositório associado (o que o backend usa) pelo nome "dono/repo", sem distinguir maiúsculas. */
export function findRepositoryId(repositories: SavedRepository[], name: string): string | null {
  const wanted= name.toLowerCase();
  return repositories.find((repository) => repository.name.toLowerCase() === wanted)?.id ?? null;
}

function toDfdSummary(value: unknown): DfdSummary | null {
  if (!isRecord(value)) return null;
  const { nodes, edges, flows, processes, data_stores, external_entities, files_parsed, routes, sampled, languages }= value;
  if (![nodes, edges, flows, processes, data_stores, external_entities, files_parsed, routes].every(isCount) || !isBoolean(sampled)) return null;
  if (!Array.isArray(languages) || !languages.every((item) => isRecord(item) && isText(item.name) && isCount(item.files))) return null;
  return {
    nodes: nodes as number, edges: edges as number, flows: flows as number, processes: processes as number,
    dataStores: data_stores as number, externalEntities: external_entities as number, filesParsed: files_parsed as number, routes: routes as number,
    sampled, languages: (languages as { name: string; files: number }[]).map(({ name, files }) => ({ name, files })),
  };
}

function toGitSummary(value: unknown): GitSummary | null {
  if (!isRecord(value)) return null;
  const { total_commits, active_contributors, median_pr_merge_time, open_issues, ci_passing, license, branches }= value;
  if (![total_commits, active_contributors, open_issues].every(isCount)) return null;
  if (!nullable(isCount)(median_pr_merge_time) || !nullable(isBoolean)(ci_passing) || !nullable(isText)(license) || !nullable(isCount)(branches)) return null;
  return {
    totalCommits: total_commits as number, activeContributors: active_contributors as number, medianPrMergeTime: median_pr_merge_time,
    openIssues: open_issues as number, ciPassing: ci_passing, license, branches,
  };
}

/** null se a linha está mal formada; "skip" se é de um formato que esta versão não conhece (um backend mais novo não parte a página). */
function toSummary(value: unknown): SnapshotSummary | null | "skip" {
  if (!isRecord(value)) return null;
  if (value.kind !== "analysis") return isText(value.kind) ? "skip" : null;
  if (!isText(value.id) || !isCount(value.schema_version) || !isDate(value.created_at) || !isDate(value.expires_at)) return null;
  if (!nullable(isText)(value.commit_sha) || !nullable(isText)(value.branch) || !isRecord(value.summary)) return null;
  const { summary }= value;
  if (!Array.isArray(summary.parts)) return null;

  const parts: SnapshotParts= {};
  if (summary.parts.includes("dfd")) {
    const dfd= toDfdSummary(summary.dfd);
    if (!dfd) return null;
    parts.dfd= dfd;
  }
  if (summary.parts.includes("git")) {
    const git= toGitSummary(summary.git);
    if (!git) return null;
    parts.git= git;
  }
  if (!parts.dfd && !parts.git) return null;
  return { id: value.id, schemaVersion: value.schema_version, createdAt: value.created_at, expiresAt: value.expires_at, commitSha: value.commit_sha, branch: value.branch, parts };
}

export function toSummaries(body: unknown): SnapshotSummary[] | null {
  if (!Array.isArray(body)) return null;
  const result: SnapshotSummary[]= [];
  for (const item of body) {
    const summary= toSummary(item);
    if (summary === null) return null;
    if (summary !== "skip") result.push(summary);
  }
  return result;
}

function toSavedDfd(value: unknown): SavedDfd | null {
  if (!isRecord(value) || !isDfdGraph(value.overview) || !isBoolean(value.partial)) return null;
  if (value.detail !== null && value.detail !== undefined && !isDfdGraph(value.detail)) return null;
  return { overview: value.overview, detail: (value.detail as DfdGraph | null | undefined) ?? null, partial: value.partial };
}

export function toDetail(body: unknown): SnapshotDetail | null {
  const summary= toSummary(body);
  if (summary === null || summary === "skip" || !isRecord(body) || !isRecord(body.payload)) return null;
  const { dfd, git }= body.payload;
  // O backend não guarda `cached` nem `refresh_available_at` (dizem como se serviu um pedido, não o que o repositório tem)
  const activity= isRecord(git) ? { ...git, cached: true, refresh_available_at: git.fetched_at } : null;
  const savedDfd= summary.parts.dfd ? toSavedDfd(dfd) : null;
  if (summary.parts.dfd && !savedDfd) return null;
  if (summary.parts.git && !isBackendActivity(activity)) return null;
  return { ...summary, dfd: savedDfd, git: summary.parts.git ? (activity as BackendActivity) : null };
}

async function request(path: string, init: RequestInit, fetcher: Fetcher): Promise<Response> {
  try {
    return await fetcher(path, init);
  } catch {
    throw new ApiError(UNREACHABLE);
  }
}

const historyPath= (repositoryId: string) => `/api/backend/repositories/${encodeURIComponent(repositoryId)}/history/snapshots`;

function mapStatus(status: number, specific: Record<number, string>, fallback: string): string {
  if (status === 401) return SESSION_EXPIRED;
  if (status === 503) return UNAVAILABLE;
  return specific[status] ?? fallback;
}

export function recordErrorMessage(status: number, rawBody: string= ""): string {
  if (status === 404) {
    try {
      const detail= (JSON.parse(rawBody) as { detail?: { code?: unknown } } | null)?.detail;
      if (isRecord(detail) && detail.code === "app_not_installed") return "Install the RepoPrint GitHub App on this repository to analyze it.";
    } catch {
      // sem corpo legível: vale a mensagem geral
    }
  }
  return mapStatus(status, {
    404: "Repository not found, or it is not yours.",
    413: "This analysis is too large to keep in the history.",
    422: "This analysis could not be kept in the history.",
    429: "Too many saves in a short time. Try again in a minute.",
    502: "GitHub did not respond. Please try again.",
  }, RECORD_FAILED);
}

export async function listSnapshots(repositoryId: string, fetcher: Fetcher= fetch): Promise<SnapshotSummary[]> {
  const response= await request(historyPath(repositoryId), { cache: "no-store" }, fetcher);
  if (!response.ok) throw new ApiError(mapStatus(response.status, { 404: "Repository not found." }, LOAD_FAILED), response.status);
  const summaries= toSummaries(await response.json().catch(() => null));
  if (!summaries) throw new ApiError(LOAD_FAILED, 500);
  return summaries;
}

/**
 * Guarda a análise: o diagrama que o navegador acabou de construir (ou nada, se não se conseguiu) e, do lado do servidor, as
 * estatísticas do Git. `created` é falso quando já havia uma entrada recente do mesmo commit com tudo isto.
 */
export async function recordSnapshot(repositoryId: string, dfd: SavedDfd | null, fetcher: Fetcher= fetch): Promise<{ snapshot: SnapshotSummary; created: boolean }> {
  const init= { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dfd ? { dfd } : {}) };
  const response= await request(historyPath(repositoryId), init, fetcher);
  if (!response.ok) throw new ApiError(recordErrorMessage(response.status, await response.text().catch(() => "")), response.status);
  const snapshot= toSummary(await response.json().catch(() => null));
  if (!snapshot || snapshot === "skip") throw new ApiError(RECORD_FAILED, 502);
  return { snapshot, created: response.status === 201 };
}

export async function getSnapshot(repositoryId: string, snapshotId: string, fetcher: Fetcher= fetch): Promise<SnapshotDetail> {
  const response= await request(`${historyPath(repositoryId)}/${encodeURIComponent(snapshotId)}`, { cache: "no-store" }, fetcher);
  if (!response.ok) throw new ApiError(mapStatus(response.status, { 404: GONE }, UNREADABLE), response.status);
  const detail= toDetail(await response.json().catch(() => null));
  if (!detail) throw new ApiError(UNREADABLE, 500);
  return detail;
}

export async function deleteSnapshot(repositoryId: string, snapshotId: string, fetcher: Fetcher= fetch): Promise<void> {
  const response= await request(`${historyPath(repositoryId)}/${encodeURIComponent(snapshotId)}`, { method: "DELETE" }, fetcher);
  if (!response.ok) throw new ApiError(mapStatus(response.status, { 404: GONE }, DELETE_FAILED), response.status);
}
