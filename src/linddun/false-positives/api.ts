import type { LinddunThreat } from "@/linddun/engine/types";
import { ApiError } from "@/lib/api/errors";

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/** Uma ameaça que o utilizador marcou como falso positivo. Só vale para ele. */
export interface LinddunFalsePositive {
  id: string;
  threat_id: string;
  component_id: string;
  reason: string | null;
}

export const REASON_MAX_LENGTH = 2000;

const URL_PATH = "/api/backend/linddun/false-positives"; // pelo proxy de sessão: o browser nunca vê o token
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

const isFalsePositive = (v: unknown): v is LinddunFalsePositive =>
  typeof v === "object" && v !== null && ["id", "threat_id", "component_id"].every((k) => typeof (v as Record<string, unknown>)[k] === "string");

export async function listLinddunFalsePositives(repository: string, fetcher: Fetcher = fetch): Promise<LinddunFalsePositive[]> {
  const response = await send(`${URL_PATH}?${new URLSearchParams({ repository })}`, { method: "GET" }, fetcher);
  const body: unknown = await response.json().catch(() => null);
  if (!Array.isArray(body) || !body.every(isFalsePositive)) throw new ApiError(UNREACHABLE, 502);
  return body;
}

export async function markLinddunFalsePositive(
  params: { repository: string; threat: LinddunThreat; reason: string },
  fetcher: Fetcher = fetch,
): Promise<LinddunFalsePositive> {
  const { repository, threat, reason } = params;
  const body = JSON.stringify({ repository, threat, reason });
  const response = await send(URL_PATH, { method: "POST", headers: { "Content-Type": "application/json" }, body }, fetcher);
  const saved: unknown = await response.json().catch(() => null);
  if (!isFalsePositive(saved)) throw new ApiError(UNREACHABLE, 502);
  return saved;
}

export async function removeLinddunFalsePositive(id: string, fetcher: Fetcher = fetch): Promise<void> {
  await send(`${URL_PATH}/${encodeURIComponent(id)}`, { method: "DELETE" }, fetcher);
}
