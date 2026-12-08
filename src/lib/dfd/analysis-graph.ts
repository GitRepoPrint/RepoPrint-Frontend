// O DFD que os motores de ameaças (STRIDE e LINDDUN) analisam. Os dois pedem-no aqui, por isso no mesmo ecrã só se carrega uma vez.
import { BACKEND_URL } from "@/lib/config";
import { combineGraphs } from "./combine";
import { getDetail } from "./detail-cache";
import { withoutAuxiliary } from "./focus";
import { getOverview } from "./overview/get-overview";
import type { DfdGraph } from "./schema";

const pending = new Map<string, Promise<DfdGraph>>();

async function load(owner: string, repo: string, code: boolean): Promise<DfdGraph> {
  const { graph } = await getOverview(owner, repo);
  if (!code || !BACKEND_URL) return graph;
  try {
    return combineGraphs(graph, await getDetail(owner, repo, { backendUrl: BACKEND_URL }));
  } catch (error) {
    // Sem o DFD do código analisa-se o da configuração; o relatório diz qual foi (`scope`).
    console.warn("Threat analysis: code-level DFD unavailable", error);
    return graph;
  }
}

/** O DFD de um repositório: da configuração, no navegador, ou (`code`) juntando o do código, se houver serviço que o dê. */
export function loadDfd(repository: string, code: boolean): Promise<DfdGraph> {
  const [owner, repo] = repository.split("/");
  const key = `${repository.toLowerCase()}|${code}`;
  const current = pending.get(key);
  if (current) return current;
  const promise = load(owner, repo, code).finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}

type CodeDfdDeps = { overview?: typeof getOverview; detail?: typeof getDetail };

/**
 * O DFD da configuração junto com o do código, sem plano B: se o do código falhar, o erro passa (ao contrário de `loadDfd`).
 * É o que conta como análise feita na etapa STRIDE/LINDDUN. `backendUrl`: "/api/backend" leva a sessão (e o token da App).
 */
export async function loadCodeDfd(repository: string, backendUrl: string, deps: CodeDfdDeps = {}): Promise<DfdGraph> {
  const [owner, repo] = repository.split("/");
  const { graph } = await (deps.overview ?? getOverview)(owner, repo);
  return combineGraphs(graph, await (deps.detail ?? getDetail)(owner, repo, { backendUrl }));
}

// Em Java e Kotlin, o que vem depois de src/main é o nome do pacote: "examples" aí não quer dizer que seja um exemplo.
const beforePackage = (path: string) => path.replace(/(^|\/)src\/main\/.*$/, "$1src/main");

/** Testes, documentação e exemplos não são o sistema: não têm ameaças. */
export function analyzable(graph: DfdGraph): DfdGraph {
  const paths = new Map(graph.nodes.map((n) => [n.id, n.path]));
  const kept = withoutAuxiliary({ ...graph, nodes: graph.nodes.map((n) => (n.path ? { ...n, path: beforePackage(n.path) } : n)) });
  return { ...kept, nodes: kept.nodes.map((n) => ({ ...n, path: paths.get(n.id) })) };
}
