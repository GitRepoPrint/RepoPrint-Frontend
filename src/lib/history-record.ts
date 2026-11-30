import type { DetailState, RepositoryDfd } from "@/hooks/use-repository-dfd";
import type { SnapshotSummary } from "@/lib/api/history";
import { combineGraphs } from "@/lib/dfd/combine";
import type { DfdGraph } from "@/lib/dfd/schema";

/** O mesmo commit só volta a entrar no histórico passada esta hora (o backend aplica a mesma regra: aqui serve para nem enviar o diagrama). */
export const RECORD_INTERVAL_MS= 60 * 60 * 1000;

/** Já há uma entrada recente deste commit com tudo (diagrama e estatísticas)? O dashboard mostra o commit abreviado, o histórico guarda-o inteiro. */
export function isRecentlyRecorded(snapshots: SnapshotSummary[], commit: string | null, now: number= Date.now()): boolean {
  if (!commit) return false;
  return snapshots.some(
    (snapshot) =>
      snapshot.commitSha !== null && snapshot.commitSha.startsWith(commit) &&
      now - Date.parse(snapshot.createdAt) < RECORD_INTERVAL_MS &&
      Boolean(snapshot.parts.dfd && snapshot.parts.git),
  );
}

/** Já se pode guardar? Espera pelo diagrama e, se há serviço de análise de código, por ela; se o diagrama falhou guarda-se só o Git. */
export function recordingSettled(dfd: RepositoryDfd, detail: DetailState, detailAvailable: boolean): boolean {
  if (dfd.status === "error") return true;
  if (dfd.status !== "ready") return false;
  return !detailAvailable || detail.status === "ready" || detail.status === "error";
}

/** O diagrama completo: a configuração e, se a análise do código correu, o código por cima (o mesmo que a página do diagrama mostra). */
export function graphToRecord(dfd: RepositoryDfd, detail: DetailState): DfdGraph | null {
  if (dfd.status !== "ready") return null;
  return detail.status === "ready" ? combineGraphs(dfd.graph, detail.graph) : dfd.graph;
}
