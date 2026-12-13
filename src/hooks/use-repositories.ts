import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/api/errors";
import { POLL_INTERVAL_MS, needsPolling } from "@/lib/analysis-progress";
import { forgetLegacyRepositories, listRepositories } from "@/lib/api/repositories";
import type { AnalysisProgress, SavedRepository } from "@/lib/api/types";

export type RepositoriesState=
  | { status: "loading" }
  | { status: "ready"; repositories: SavedRepository[] }
  | { status: "failed"; message: string };

const LOADING: RepositoriesState= { status: "loading" };

export function useRepositories() {
  const [state, setState]= useState<RepositoriesState>(LOADING);
  const [attempt, setAttempt]= useState(0);

  useEffect(() => {
    let active= true;
    forgetLegacyRepositories();
    listRepositories().then(
      (repositories) => { if (active) setState({ status: "ready", repositories }); },
      (error) => { if (active) setState({ status: "failed", message: errorMessage(error, "Could not load your repositories. Please try again.") }); },
    );
    return () => { active= false; };
  }, [attempt]);

  useEffect(() => {
    if (state.status !== "ready" || !needsPolling(state.repositories)) return;
    let active= true;
    const timer= window.setInterval(() => {
      if (document.hidden) return;
      listRepositories().then(
        (repositories) => {
          if (!active) return;
          setState((current) => (current.status === "ready" && JSON.stringify(current.repositories) !== JSON.stringify(repositories) ? { status: "ready", repositories } : current));
        },
        () => undefined,
      );
    }, POLL_INTERVAL_MS);
    return () => { active= false; window.clearInterval(timer); };
  }, [state]);

  const retry= useCallback(() => {
    setState(LOADING);
    setAttempt((n) => n + 1);
  }, []);

  const add= useCallback((repository: SavedRepository) => {
    setState((current) => (current.status === "ready" ? { status: "ready", repositories: [repository, ...current.repositories] } : current));
  }, []);

  const updateAnalysis= useCallback((id: string, analysis: AnalysisProgress) => {
    setState((current) => (current.status === "ready"
      ? { status: "ready", repositories: current.repositories.map((repository) => (repository.id === id ? { ...repository, analysis } : repository)) }
      : current));
  }, []);

  return { state, add, retry, updateAnalysis };
}
