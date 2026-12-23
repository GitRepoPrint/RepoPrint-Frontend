import type { MarkOrigin } from "@/components/threats/mark-author";
import { ApiError } from "@/lib/api/errors";

type Fetcher= (input: string, init?: RequestInit) => Promise<Response>;

export type ThreatPlace= { threat_id: string; component_id: string };

/** Uma ameaça marcada como falso positivo, pelo utilizador ou pela equipa do repositório. */
export interface FalsePositive extends MarkOrigin, ThreatPlace {
  id: string;
  reason: string | null;
}

export type FalsePositivesApi<Threat>= {
  list: (repository: string, fetcher?: Fetcher, shared?: string) => Promise<FalsePositive[]>;
  mark: (params: { repository: string; threat: Threat; reason: string; shared?: string }, fetcher?: Fetcher) => Promise<FalsePositive>;
  remove: (id: string, fetcher?: Fetcher) => Promise<void>;
};

const UNREACHABLE= "Could not reach RepoPrint. Check your connection and try again.";
const SERVER_ERROR= "RepoPrint had a problem with the false positives. Try again later.";

/** Identifica a mesma ameaça de uma análise para a outra: a regra ou a carta, e o sítio. */
export const threatKey= (t: ThreatPlace) => `${t.threat_id}|${t.component_id}`;

function errorText(status: number): string {
  if (status === 401) return "Your session expired. Sign in again.";
  if (status === 422) return "Could not save the false positive. Try again.";
  return status >= 500 ? SERVER_ERROR : UNREACHABLE;
}

async function send(path: string, init: RequestInit, fetcher: Fetcher): Promise<Response> {
  let response: Response;
  try {
    response= await fetcher(path, init);
  } catch {
    throw new ApiError(UNREACHABLE);
  }
  if (!response.ok) throw new ApiError(errorText(response.status), response.status);
  return response;
}

const isFalsePositive= (v: unknown): v is FalsePositive =>
  typeof v === "object" && v !== null && ["id", "threat_id", "component_id"].every((k) => typeof (v as Record<string, unknown>)[k] === "string");

/** `stored`: o que se envia de cada ameaça. */
export function falsePositivesApi<Threat>(framework: "stride" | "linddun", stored: (threat: Threat) => unknown= (threat) => threat): FalsePositivesApi<Threat> {
  const path= `/api/backend/${framework}/false-positives`;
  return {
    async list(repository, fetcher= fetch, shared) {
      const response= await send(`${path}?${new URLSearchParams(shared ? { repository, shared } : { repository })}`, { method: "GET" }, fetcher);
      const body: unknown= await response.json().catch(() => null);
      if (!Array.isArray(body) || !body.every(isFalsePositive)) throw new ApiError(UNREACHABLE, 502);
      return body;
    },
    async mark({ repository, threat, reason, shared }, fetcher= fetch) {
      const body= JSON.stringify({ repository, threat: stored(threat), reason, shared });
      const response= await send(path, { method: "POST", headers: { "Content-Type": "application/json" }, body }, fetcher);
      const saved: unknown= await response.json().catch(() => null);
      if (!isFalsePositive(saved)) throw new ApiError(UNREACHABLE, 502);
      return saved;
    },
    async remove(id, fetcher= fetch) {
      await send(`${path}/${encodeURIComponent(id)}`, { method: "DELETE" }, fetcher);
    },
  };
}
