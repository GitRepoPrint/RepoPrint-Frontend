import { useEffect, useRef } from "react";
import type { AnalysisProgress, SavedRepository } from "@/lib/api/types";
import { createThreatStageQueue, type ThreatStageQueue } from "@/lib/threat-stage";

/**
 * Na página Repositories: corre o STRIDE e o LINDDUN dos repositórios com o DFD pronto e avisa o backend, para a etapa
 * "Stride-Linddun" ficar concluída sem abrir cada repositório. `onAnalysis` recebe o progresso novo de cada um.
 */
export function useThreatStage(repositories: SavedRepository[], onAnalysis: (id: string, analysis: AnalysisProgress) => void) {
  const queue = useRef<ThreatStageQueue | null>(null);

  useEffect(() => {
    const created = createThreatStageQueue({ onAnalysis });
    queue.current = created;
    return () => {
      created.stop();
      queue.current = null;
    };
  }, [onAnalysis]);

  useEffect(() => {
    queue.current?.offer(repositories);
  }, [repositories, onAnalysis]);
}
