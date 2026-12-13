// O DFD que os motores de ameaças (STRIDE e LINDDUN) analisam. Os dois pedem-no aqui, por isso no mesmo ecrã só se carrega uma vez.
import { BACKEND_URL } from "@/lib/config";
import { combineGraphs } from "./combine";
import { forgetDetail, getDetail } from "./detail-cache";
import { withoutAuxiliary } from "./focus";
import { forgetOverview } from "./overview/get-overview";
import { scopeSuffix } from "./scope";
import type { DfdScope } from "./scope";
import type { OverviewData } from "./overview/get-overview";
import { SESSION_BACKEND, overviewFor } from "./overview/session-overview";
import type { DfdGraph } from "./schema";

const pending = new Map<string, Promise<DfdGraph>>();

/** Esquece o DFD guardado deste repositório (configuração e código), para a próxima leitura ir buscá-lo outra vez. */
export function forgetDfd(repository: string, scope?: DfdScope): void {
  const [owner, repo]= repository.split("/");
  forgetOverview(owner, repo, undefined, scope?.ref);
  forgetDetail(owner, repo, scope);
}

async function load(owner: string, repo: string, code: boolean, signedIn: boolean, scope?: DfdScope): Promise<DfdGraph> {
  const { graph, partial } = await (scope?.ref ? overviewFor(owner, repo, signedIn, undefined, scope.ref) : overviewFor(owner, repo, signedIn));
  // Faltaram ficheiros: vai no grafo, para o relatório em PDF o poder dizer
  const marked = (g: DfdGraph): DfdGraph => (partial ? { ...g, meta: { ...g.meta, partial: true } } : g);
  // Com sessão, pelo proxy: só assim o backend lê o código de um repositório privado (token da App)
  const backendUrl = signedIn ? SESSION_BACKEND : BACKEND_URL;
  if (!code || !backendUrl) return marked(graph);
  try {
    return marked(combineGraphs(graph, await getDetail(owner, repo, { backendUrl, ...(scope?.ref ? { ref: scope.ref } : {}), ...(scope?.submodules ? { submodules: true } : {}) })));
  } catch (error) {
    // Sem o DFD do código analisa-se o da configuração; o relatório diz qual foi (`scope`).
    console.warn("Threat analysis: code-level DFD unavailable", error);
    return marked(graph);
  }
}

/**
 * O DFD de um repositório: da configuração, no navegador, ou (`code`) juntando o do código, se houver serviço que o dê.
 * `signedIn`: os pedidos que precisam passam pela sessão, e então também os repositórios privados se leem.
 */
export function loadDfd(repository: string, code: boolean, signedIn = false, scope?: DfdScope): Promise<DfdGraph> {
  const [owner, repo] = repository.split("/");
  const key = `${repository.toLowerCase()}|${code}|${signedIn}${scopeSuffix(scope)}`;
  const current = pending.get(key);
  if (current) return current;
  const promise = load(owner, repo, code, signedIn, scope).finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}

type CodeDfdDeps = {
  overview?: (owner: string, repo: string) => Promise<OverviewData>;
  detail?: typeof getDetail;
};

/**
 * O DFD da configuração junto com o do código, sem plano B: se o do código falhar, o erro passa (ao contrário de `loadDfd`).
 * É o que conta como análise feita na etapa STRIDE/LINDDUN. Só com sessão: tudo o que precisa dela passa pelo proxy.
 */
export async function loadCodeDfd(repository: string, deps: CodeDfdDeps = {}): Promise<DfdGraph> {
  const [owner, repo] = repository.split("/");
  const { graph } = await (deps.overview ?? ((o: string, r: string) => overviewFor(o, r, true)))(owner, repo);
  return combineGraphs(graph, await (deps.detail ?? getDetail)(owner, repo, { backendUrl: SESSION_BACKEND }));
}

// Em Java e Kotlin, o que vem depois de src/main é o nome do pacote: "examples" aí não quer dizer que seja um exemplo.
const beforePackage = (path: string) => path.replace(/(^|\/)src\/main\/.*$/, "$1src/main");

/** Testes, documentação e exemplos não são o sistema: não têm ameaças. */
export function analyzable(graph: DfdGraph): DfdGraph {
  const paths = new Map(graph.nodes.map((n) => [n.id, n.path]));
  const kept = withoutAuxiliary({ ...graph, nodes: graph.nodes.map((n) => (n.path ? { ...n, path: beforePackage(n.path) } : n)) });
  return { ...kept, nodes: kept.nodes.map((n) => ({ ...n, path: paths.get(n.id) })) };
}
