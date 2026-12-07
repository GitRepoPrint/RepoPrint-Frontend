import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/api/errors";
import { getSnapshot, type SnapshotDetail } from "@/lib/api/history";

export type SnapshotState=
  | { status: "loading" }
  | { status: "ready"; detail: SnapshotDetail }
  | { status: "failed"; message: string };

const LOADING: SnapshotState= { status: "loading" };

/** Um registo do histórico, já decifrado pelo backend. Só se pede quando o utilizador o abre (listar nunca traz o conteúdo). */
export function useSnapshot(repositoryId: string | null, snapshotId: string) {
  const [state, setState]= useState<SnapshotState>(LOADING);
  const [attempt, setAttempt]= useState(0);

  useEffect(() => {
    if (!repositoryId) return;
    let active= true;
    getSnapshot(repositoryId, snapshotId).then(
      (detail) => { if (active) setState({ status: "ready", detail }); },
      (error) => { if (active) setState({ status: "failed", message: errorMessage(error, "This saved analysis could not be read.") }); },
    );
    return () => { active= false; };
  }, [repositoryId, snapshotId, attempt]);

  const retry= useCallback(() => {
    setState(LOADING);
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}
