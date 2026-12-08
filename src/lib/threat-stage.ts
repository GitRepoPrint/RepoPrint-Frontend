// A etapa "Stride-Linddun" da página Repositories: o STRIDE e o LINDDUN correm aqui, no navegador, sobre o DFD do repositório,
// e o backend só fica a saber o resultado (ver hooks/use-threat-stage.ts).
import { analyzeLinddun } from "@/linddun/engine/engine";
import { analyzable, loadCodeDfd } from "@/lib/dfd/analysis-graph";
import type { DfdGraph } from "@/lib/dfd/schema";
import { reportStrideLinddun, type StrideLinddunOutcome } from "@/lib/api/repositories";
import type { AnalysisProgress, SavedRepository } from "@/lib/api/types";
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

/** Falta correr os motores: o DFD está pronto e o backend ainda não sabe de nenhum resultado sobre ele. */
export const needsThreatStage = ({ analysis }: SavedRepository) =>
  analysis.stages.dfd === "completed" && analysis.stages.stride_linddun === "pending";

export type ThreatStageQueueOptions = {
  onAnalysis: (id: string, analysis: AnalysisProgress) => void;
  run?: (repository: string) => Promise<StrideLinddunOutcome | null>;
  report?: (repository: string, outcome: StrideLinddunOutcome) => Promise<AnalysisProgress>;
  /** Antes de cada repositório: deixa a página desenhar-se (os motores correm na thread principal). */
  pause?: () => Promise<void>;
};

export interface ThreatStageQueue {
  /** Põe na fila os repositórios que precisam, cada um só uma vez. */
  offer: (repositories: SavedRepository[]) => void;
  /** A página fechou: pára, e o que ainda estiver a correr já não avisa ninguém. */
  stop: () => void;
}

const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Os repositórios correm um de cada vez: cada um pode ir buscar o DFD do código ao backend e o overview ao GitHub. */
export function createThreatStageQueue(options: ThreatStageQueueOptions): ThreatStageQueue {
  const { onAnalysis, run = runThreatStage, report = reportStrideLinddun, pause = nextFrame } = options;
  const tried = new Set<string>();
  const waiting: SavedRepository[] = [];
  let busy = false;
  let stopped = false;

  async function drain() {
    busy = true;
    while (!stopped && waiting.length > 0) {
      const repository = waiting.shift()!;
      await pause();
      if (stopped) break;
      const outcome = await run(repository.name);
      if (stopped || outcome === null) continue;
      try {
        const analysis = await report(repository.name, outcome);
        if (!stopped) onAnalysis(repository.id, analysis);
      } catch {
        // Fica "pending": volta a tentar-se da próxima vez que a página abrir
      }
    }
    busy = false;
  }

  return {
    offer(repositories) {
      if (stopped) return;
      for (const repository of repositories) {
        if (tried.has(repository.id) || !needsThreatStage(repository)) continue;
        tried.add(repository.id);
        waiting.push(repository);
      }
      if (!busy && waiting.length > 0) void drain();
    },
    stop() {
      stopped = true;
      waiting.length = 0;
    },
  };
}
