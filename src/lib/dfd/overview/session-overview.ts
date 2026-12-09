import { ApiError } from "@/lib/api/errors";
import { backendSource } from "./backend-source";
import { getOverview, type OverviewData } from "./get-overview";

/** O proxy do Next: junta o token da sessão, e com ele o backend chega ao token da GitHub App (repositórios privados). */
export const SESSION_BACKEND = "/api/backend";

/**
 * O overview de um repositório: primeiro direto do GitHub (sem servidor nosso). Um repositório privado dá 404 aí; com sessão,
 * pede-se então ao backend, que lê a configuração com o token da App (sem cache no localStorage: é conteúdo privado).
 */
export function overviewFor(owner: string, repo: string, signedIn: boolean, get: typeof getOverview = getOverview, ref?: string | null): Promise<OverviewData> {
  return (ref ? get(owner, repo, { ref }) : get(owner, repo)).catch((error: unknown) =>
    signedIn && error instanceof ApiError && error.status === 404
      ? get(owner, repo, { backend: backendSource(SESSION_BACKEND), storage: null, ref })
      : Promise.reject(error),
  );
}
