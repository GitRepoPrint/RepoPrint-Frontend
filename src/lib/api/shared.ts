import { ApiError } from "./errors";
import { toDetail, toSummaries, type SnapshotDetail, type SnapshotSummary } from "./history";
import type { Access } from "./teams";

export type SharedRepository= { id: string; name: string; is_private: boolean; teams: string[]; permissions: Access; history: boolean };
export type SharedAnalysis= SharedRepository & { snapshot: SnapshotDetail | null };
export type SharedHistory= SharedRepository & { snapshots: SnapshotSummary[] };

type Fetcher= (input: string, init?: RequestInit) => Promise<Response>;

const LOAD_FAILED= "The shared analysis did not load. Please try again.";
const MESSAGES: Record<number, string>= {
  401: "Your session expired. Sign in again.",
  404: "You cannot open this. It may no longer be shared with you. Ask your team owner.",
  503: "RepoPrint cannot open saved analyses right now. If this continues, tell your team owner.",
};

const isRecord= (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

function isShared(value: unknown): value is SharedRepository {
  return (
    isRecord(value) && typeof value.id === "string" && typeof value.name === "string" && typeof value.history === "boolean" &&
    Array.isArray(value.teams) && isRecord(value.permissions) &&
    typeof value.permissions.git_stats === "boolean" && typeof value.permissions.threats === "boolean"
  );
}

async function read(path: string, fetcher: Fetcher): Promise<unknown> {
  let response: Response;
  try {
    response= await fetcher(`/api/backend/shared/repositories${path}`, { cache: "no-store" });
  } catch {
    throw new ApiError("Could not reach RepoPrint. Check your connection and try again.");
  }
  if (!response.ok) throw new ApiError(MESSAGES[response.status] ?? LOAD_FAILED, response.status);
  return response.json().catch(() => null);
}

export async function listShared(fetcher: Fetcher= fetch): Promise<SharedRepository[]> {
  const body= await read("", fetcher);
  if (!Array.isArray(body) || !body.every(isShared)) throw new ApiError(LOAD_FAILED, 502);
  return body;
}

export async function getSharedAnalysis(repositoryId: string, snapshotId?: string, fetcher: Fetcher= fetch): Promise<SharedAnalysis> {
  const body= await read(`/${encodeURIComponent(repositoryId)}${snapshotId ? `/history/${encodeURIComponent(snapshotId)}` : ""}`, fetcher);
  if (!isShared(body)) throw new ApiError(LOAD_FAILED, 502);
  const raw= (body as SharedRepository & { snapshot?: unknown }).snapshot ?? null;
  const snapshot= raw === null ? null : toDetail(raw);
  if (raw !== null && !snapshot) throw new ApiError("This saved analysis could not be read.", 502);
  return { ...body, snapshot };
}

export async function getSharedHistory(repositoryId: string, fetcher: Fetcher= fetch): Promise<SharedHistory> {
  const body= await read(`/${encodeURIComponent(repositoryId)}/history`, fetcher);
  const snapshots= isShared(body) ? toSummaries((body as SharedRepository & { snapshots?: unknown }).snapshots) : null;
  if (!isShared(body) || !snapshots) throw new ApiError(LOAD_FAILED, 502);
  return { ...body, snapshots };
}
