"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/lib/api/errors";
import { useOptionalAuth } from "@/lib/auth/auth-provider";
import type { DfdGraph } from "@/lib/dfd/schema";
import { scopeSuffix } from "@/lib/dfd/scope";
import type { DfdScope } from "@/lib/dfd/scope";
import { analyzeLinddun } from "./engine/engine";
import { analyzable, loadDfd } from "@/lib/dfd/analysis-graph";
import type { LinddunReport } from "./engine/types";

export interface UseLinddunResult {
  status: "idle" | "loading" | "ready" | "error";
  report: LinddunReport | null;
  graph: DfdGraph | null;
  error: string | null;
  refetch: () => void;
}

type Loaded = { key: string; graph?: DfdGraph; error?: string };

/**
 * Análise LINDDUN no navegador, sem servidor. Uma string vazia não analisa nada.
 * `code`: usar também o DFD do código. `graph`: usar este DFD em vez de ir buscar um (null: ainda não está pronto).
 */
export function useLinddun(repository: string, options: { code?: boolean; graph?: DfdGraph | null; scope?: DfdScope } = {}): UseLinddunResult {
  const { code = false, graph: given, scope } = options;
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Com sessão, os pedidos passam pelo proxy (repositórios privados); espera-se por ela para não os fazer sem
  const auth = useOptionalAuth();
  const signedIn = auth?.authenticated ?? false;
  const loads = repository !== "" && given === undefined && (auth?.ready ?? true);
  const key = `${repository}|${code}|${signedIn}|${attempt}${scopeSuffix(scope)}`;

  useEffect(() => {
    if (!loads) return;
    let cancelled = false;
    loadDfd(repository, code, signedIn, scope).then(
      (graph) => !cancelled && setLoaded({ key, graph }),
      (error: unknown) => !cancelled && setLoaded({ key, error: errorMessage(error, "The privacy analysis failed. Please try again.") }),
    );
    return () => {
      cancelled = true;
    };
  }, [loads, repository, code, signedIn, scope, key]);

  const current = loaded?.key === key ? loaded : null; // o de outro repositório não conta
  const graph = given === undefined ? current?.graph : given;
  const report = useMemo(() => (repository && graph ? analyzeLinddun(analyzable(graph)) : null), [repository, graph]);
  const refetch = useCallback(() => setAttempt((n) => n + 1), []);

  const error = loads ? (current?.error ?? null) : null;
  const status = !repository ? "idle" : report ? "ready" : error ? "error" : "loading";
  return { status, report, graph: graph ?? null, error, refetch };
}
