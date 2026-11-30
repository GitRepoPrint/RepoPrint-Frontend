import { useCallback, useEffect, useReducer } from "react";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { createSnapshots, deleteSnapshot, listSnapshots, type SnapshotKind } from "@/lib/api/history";
import { historyReducer, INITIAL_HISTORY } from "./analysis-history-state";

/** O histórico de um repositório (pelo id que o backend lhe deu). Com `null` (ainda a descobrir o id) não pede nada. */
export function useAnalysisHistory(repositoryId: string | null) {
  const [state, dispatch]= useReducer(historyReducer, INITIAL_HISTORY);

  const load= useCallback((id: string, isActive: () => boolean) => {
    listSnapshots(id).then(
      (snapshots) => { if (isActive()) dispatch({ type: "loaded", snapshots }); },
      (error) => { if (isActive()) dispatch({ type: "failed", message: errorMessage(error, "Could not load the history. Please try again.") }); },
    );
  }, []);

  useEffect(() => {
    if (!repositoryId) return;
    let active= true;
    load(repositoryId, () => active);
    return () => { active= false; };
  }, [repositoryId, load]);

  const retry= useCallback(() => {
    if (!repositoryId) return;
    dispatch({ type: "loading" });
    load(repositoryId, () => true);
  }, [repositoryId, load]);

  /** Guarda as análises pedidas e acrescenta-as à lista. Quem chama mostra o erro (ApiError) ao utilizador. */
  const save= useCallback(async (kinds: SnapshotKind[]) => {
    if (!repositoryId) throw new ApiError("Repository not found, or it is not yours.");
    const created= await createSnapshots(repositoryId, kinds);
    dispatch({ type: "saved", snapshots: created });
    return created;
  }, [repositoryId]);

  const remove= useCallback(async (snapshotId: string) => {
    if (!repositoryId) throw new ApiError("Repository not found, or it is not yours.");
    try {
      await deleteSnapshot(repositoryId, snapshotId);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) dispatch({ type: "removed", id: snapshotId }); // já não existia: sai da lista na mesma
      throw error;
    }
    dispatch({ type: "removed", id: snapshotId });
  }, [repositoryId]);

  return { state, save, remove, retry };
}
