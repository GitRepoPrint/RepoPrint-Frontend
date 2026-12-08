// A etapa "Stride-Linddun" da página Repositories: o STRIDE e o LINDDUN correm aqui, no navegador, sobre o DFD do repositório,
// e o backend só fica a saber o resultado (ver hooks/use-threat-stage.ts).
import { analyzeLinddun } from "@/linddun/engine/engine";
import { analyzable, loadCodeDfd } from "@/lib/dfd/analysis-graph";
import type { DfdGraph } from "@/lib/dfd/schema";
import type { StrideLinddunOutcome } from "@/lib/api/repositories";
import { analyzeStride } from "@/stride/engine/engine";

/** Pela sessão: o backend precisa dela para ler o código dos repositórios privados (token da App). */
export const SESSION_BACKEND = "/api/backend";

export type ThreatStageDeps = {
  load?: (repository: string) => Promise<DfdGraph>;
  stride?: (graph: DfdGraph) => unknown;
  linddun?: (graph: DfdGraph) => unknown;
};

/**
 * Corre os dois motores sobre o DFD (configuração + código) de `repository` ("owner/repo").
 * `completed`: correram os dois; `failed`: um deles lançou uma exceção; null: não há DFD do código, e então não se avisa
 * (a etapa fica "pending" até haver).
 */
export async function runThreatStage(repository: string, deps: ThreatStageDeps = {}): Promise<StrideLinddunOutcome | null> {
  const load = deps.load ?? ((name: string) => loadCodeDfd(name, SESSION_BACKEND));
  let graph: DfdGraph;
  try {
    graph = analyzable(await load(repository));
  } catch {
    return null;
  }
  try {
    (deps.stride ?? analyzeStride)(graph);
    (deps.linddun ?? analyzeLinddun)(graph);
    return "completed";
  } catch (error) {
    console.warn("Threat analysis failed", repository, error);
    return "failed";
  }
}
