import { combineGraphs } from "@/lib/dfd/combine";
import { getDetail } from "@/lib/dfd/detail-cache";
import { withoutAuxiliary } from "@/lib/dfd/focus";
import { getOverview } from "@/lib/dfd/overview/get-overview";
import type { DfdGraph } from "@/lib/dfd/schema";
import { BACKEND_URL } from "@/lib/config";

const pending = new Map<string, Promise<DfdGraph>>();

async function load(owner: string, repo: string, code: boolean): Promise<DfdGraph> {
  const { graph } = await getOverview(owner, repo);
  if (!code || !BACKEND_URL) return graph;
  try {
    return combineGraphs(graph, await getDetail(owner, repo, { backendUrl: BACKEND_URL }));
  } catch (error) {
    // Sem o DFD do código analisa-se o da configuração; o relatório diz qual foi (`scope`).
    console.warn("LINDDUN: code-level DFD unavailable", error);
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

// Em Java e Kotlin, o que vem depois de src/main é o nome do pacote: "examples" aí não quer dizer que seja um exemplo.
const beforePackage = (path: string) => path.replace(/(^|\/)src\/main\/.*$/, "$1src/main");

/** Testes, documentação e exemplos não são o sistema: não têm ameaças. */
export function analyzable(graph: DfdGraph): DfdGraph {
  const paths = new Map(graph.nodes.map((n) => [n.id, n.path]));
  const kept = withoutAuxiliary({ ...graph, nodes: graph.nodes.map((n) => (n.path ? { ...n, path: beforePackage(n.path) } : n)) });
  return { ...kept, nodes: kept.nodes.map((n) => ({ ...n, path: paths.get(n.id) })) };
}
