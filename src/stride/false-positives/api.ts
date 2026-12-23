import type { StrideThreat } from "@/stride/engine/types";
import type { MarkOrigin } from "@/components/threats/mark-author";
import { ApiError } from "@/lib/api/errors";

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/** Uma ameaça marcada como falso positivo, pelo utilizador ou pela equipa do repositório. */
export interface StrideFalsePositive extends MarkOrigin {
  id: string;
  threat_id: string;
  component_id: string;
  reason: string | null;
}

const URL_PATH = "/api/backend/stride/false-positives"; // pelo proxy de sessão: o browser nunca vê o token
const UNREACHABLE = "Could not reach RepoPrint. Check your connection and try again.";
const SERVER_ERROR = "RepoPrint had a problem with the false positives. Try again later.";

export function falsePositiveErrorMessage(status: number): string {
  if (status === 401) return "Your session expired. Sign in again.";
  if (status === 422) return "Could not save the false positive. Try again.";
  if (status >= 500) return SERVER_ERROR; // respondeu: o problema não é a ligação do utilizador
  return UNREACHABLE;
}

async function send(path: string, init: RequestInit, fetcher: Fetcher): Promise<Response> {
  let response: Response;
  try {
    response = await fetcher(path, init);
  } catch {
    throw new ApiError(UNREACHABLE);
  }
  if (!response.ok) throw new ApiError(falsePositiveErrorMessage(response.status), response.status);
  return response;
}

const isFalsePositive = (v: unknown): v is StrideFalsePositive =>
  typeof v === "object" && v !== null && ["id", "threat_id", "component_id"].every((k) => typeof (v as Record<string, unknown>)[k] === "string");

export async function listStrideFalsePositives(repository: string, fetcher: Fetcher = fetch, shared?: string): Promise<StrideFalsePositive[]> {
  const response = await send(`${URL_PATH}?${new URLSearchParams(shared ? { repository, shared } : { repository })}`, { method: "GET" }, fetcher);
  const body: unknown = await response.json().catch(() => null);
  if (!Array.isArray(body) || !body.every(isFalsePositive)) throw new ApiError(UNREACHABLE, 502);
  return body;
}

/** Só o que o backend guarda: o texto da regra está no catálogo. */
function stored(t: StrideThreat) {
  const { threat_id, component_id, component_name, file_path, source, target, category, evidence } = t;
  return { threat_id, component_id, component_name, file_path, source, target, category, evidence };
}

export async function markStrideFalsePositive(
  params: { repository: string; threat: StrideThreat; reason: string; shared?: string },
  fetcher: Fetcher = fetch,
): Promise<StrideFalsePositive> {
  const { repository, threat, reason, shared } = params;
  const body = JSON.stringify({ repository, threat: stored(threat), reason, shared });
  const response = await send(URL_PATH, { method: "POST", headers: { "Content-Type": "application/json" }, body }, fetcher);
  const saved: unknown = await response.json().catch(() => null);
  if (!isFalsePositive(saved)) throw new ApiError(UNREACHABLE, 502);
  return saved;
}

export async function removeStrideFalsePositive(id: string, fetcher: Fetcher = fetch): Promise<void> {
  await send(`${URL_PATH}/${encodeURIComponent(id)}`, { method: "DELETE" }, fetcher);
}
