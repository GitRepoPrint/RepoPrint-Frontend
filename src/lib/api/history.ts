import { isDfdGraph, type DfdGraph } from "@/lib/dfd/schema";
import { ApiError } from "./errors";
import { isBackendActivity, type BackendActivity } from "./git-analysis";
import type { SavedRepository } from "./types";

/** Os tipos de análise que o histórico sabe guardar hoje, e os que já estão previstos mas o backend ainda não produz. */
export const AVAILABLE_KINDS= ["dfd", "git"] as const;
export const RESERVED_KINDS= ["stride", "linddun"] as const;
export type SnapshotKind= (typeof AVAILABLE_KINDS)[number];
export type ReservedKind= (typeof RESERVED_KINDS)[number];

const KIND_LABELS: Record<SnapshotKind | ReservedKind, string>= {
  dfd: "Data flow diagram",
  git: "Git statistics",
  stride: "STRIDE security analysis",
  linddun: "LINDDUN privacy analysis",
};

export const kindLabel= (kind: SnapshotKind | ReservedKind) => KIND_LABELS[kind];

export type DfdSummary= {
  nodes: number; edges: number; flows: number; processes: number; dataStores: number; externalEntities: number;
  filesParsed: number; routes: number; sampled: boolean; languages: { name: string; files: number }[];
};

export type GitSummary= {
  totalCommits: number; activeContributors: number; medianPrMergeTime: number | null; openIssues: number;
  ciPassing: boolean | null; license: string | null; branches: number | null;
};

type SnapshotBase= { id: string; schemaVersion: number; createdAt: string; expiresAt: string; commitSha: string | null; branch: string | null };

export type SnapshotSummary= SnapshotBase & ({ kind: "dfd"; summary: DfdSummary } | { kind: "git"; summary: GitSummary });
export type SnapshotDetail= SnapshotBase & (
  | { kind: "dfd"; summary: DfdSummary; graph: DfdGraph }
  | { kind: "git"; summary: GitSummary; activity: BackendActivity }
);

type Fetcher= (input: string, init?: RequestInit) => Promise<Response>;

const SESSION_EXPIRED= "Your session expired. Sign in again.";
const UNREACHABLE= "Could not reach RepoPrint. Check your connection and try again.";
const UNAVAILABLE= "The history is not available right now. Try again later.";
const GONE= "This saved analysis no longer exists. It may have been deleted or expired.";
const LOAD_FAILED= "Could not load the history. Please try again.";
const SAVE_FAILED= "Could not save the analysis. Please try again.";
const UNREADABLE= "This saved analysis could not be read.";
const DELETE_FAILED= "Could not delete the analysis. Please try again.";

const isRecord= (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText= (value: unknown): value is string => typeof value === "string";
const isCount= (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isDate= (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));
const nullable= <T>(check: (value: unknown) => value is T) => (value: unknown): value is T | null => value === null || check(value);
const isBoolean= (value: unknown): value is boolean => typeof value === "boolean";

/** Procura o id do repositório associado (o que o backend usa) pelo nome "dono/repo", sem distinguir maiúsculas. */
export function findRepositoryId(repositories: SavedRepository[], name: string): string | null {
  const wanted= name.toLowerCase();
  return repositories.find((repository) => repository.name.toLowerCase() === wanted)?.id ?? null;
}

function toDfdSummary(value: unknown): DfdSummary | null {
  if (!isRecord(value)) return null;
  const { nodes, edges, flows, processes, data_stores, external_entities, files_parsed, routes, sampled, languages }= value;
  const counts= [nodes, edges, flows, processes, data_stores, external_entities, files_parsed, routes];
  if (!counts.every(isCount) || !isBoolean(sampled)) return null;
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

function toBase(value: Record<string, unknown>): SnapshotBase | null {
  if (!isText(value.id) || !isCount(value.schema_version) || !isDate(value.created_at) || !isDate(value.expires_at)) return null;
  if (!nullable(isText)(value.commit_sha) || !nullable(isText)(value.branch)) return null;
  return { id: value.id, schemaVersion: value.schema_version, createdAt: value.created_at, expiresAt: value.expires_at, commitSha: value.commit_sha, branch: value.branch };
}

/** null se a linha está mal formada; "skip" se é de um tipo que esta versão não conhece (um backend mais novo não parte a página). */
function toSummary(value: unknown): SnapshotSummary | null | "skip" {
  if (!isRecord(value)) return null;
  if (value.kind !== "dfd" && value.kind !== "git") return isText(value.kind) ? "skip" : null;
  const base= toBase(value);
  if (!base) return null;
  if (value.kind === "dfd") {
    const summary= toDfdSummary(value.summary);
    return summary ? { ...base, kind: "dfd", summary } : null;
  }
  const summary= toGitSummary(value.summary);
  return summary ? { ...base, kind: "git", summary } : null;
}

function toSummaries(body: unknown): SnapshotSummary[] | null {
  if (!Array.isArray(body)) return null;
  const result: SnapshotSummary[]= [];
  for (const item of body) {
    const summary= toSummary(item);
    if (summary === null) return null;
    if (summary !== "skip") result.push(summary);
  }
  return result;
}

function toDetail(body: unknown): SnapshotDetail | null {
  const summary= toSummary(body);
  if (summary === null || summary === "skip" || !isRecord(body)) return null;
  if (summary.kind === "dfd") return isDfdGraph(body.payload) ? { ...summary, kind: "dfd", graph: body.payload } : null;
  // O backend não guarda `cached` nem `refresh_available_at` (dizem como se serviu um pedido, não o que o repositório tem)
  const stored= body.payload;
  const activity= isRecord(stored) ? { ...stored, cached: true, refresh_available_at: stored.fetched_at } : null;
  return isBackendActivity(activity) ? { ...summary, kind: "git", activity } : null;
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

export function saveErrorMessage(status: number, rawBody: string= ""): string {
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
    409: "You reached the limit of saved analyses for this repository. Delete an old one first.",
    413: "This analysis is too large to save.",
    429: "Too many saves in a short time. Try again in a minute.",
    502: "GitHub did not respond. Please try again.",
  }, SAVE_FAILED);
}

export async function listSnapshots(repositoryId: string, kind?: SnapshotKind, fetcher: Fetcher= fetch): Promise<SnapshotSummary[]> {
  const query= kind ? `?kind=${encodeURIComponent(kind)}` : "";
  const response= await request(`${historyPath(repositoryId)}${query}`, { cache: "no-store" }, fetcher);
  if (!response.ok) throw new ApiError(mapStatus(response.status, { 404: "Repository not found." }, LOAD_FAILED), response.status);
  const summaries= toSummaries(await response.json().catch(() => null));
  if (!summaries) throw new ApiError(LOAD_FAILED, 500);
  return summaries;
}

export async function createSnapshots(repositoryId: string, kinds: SnapshotKind[], fetcher: Fetcher= fetch): Promise<SnapshotSummary[]> {
  const init= { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kinds }) };
  const response= await request(historyPath(repositoryId), init, fetcher);
  if (!response.ok) throw new ApiError(saveErrorMessage(response.status, await response.text().catch(() => "")), response.status);
  const summaries= toSummaries(await response.json().catch(() => null));
  if (!summaries) throw new ApiError(SAVE_FAILED, 502);
  return summaries;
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
