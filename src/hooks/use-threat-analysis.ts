"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/lib/api/errors";
import { useOptionalAuth } from "@/lib/auth/auth-provider";
import type { DfdGraph } from "@/lib/dfd/schema";
import { scopeSuffix } from "@/lib/dfd/scope";
import type { DfdScope } from "@/lib/dfd/scope";
import { analyzable, loadDfd } from "@/lib/dfd/analysis-graph";

export interface ThreatAnalysis<Report> {
  status: "idle" | "loading" | "ready" | "error";
  report: Report | null;
  graph: DfdGraph | null;
  error: string | null;
  refetch: () => void;
}

export type ThreatAnalysisOptions= { code?: boolean; graph?: DfdGraph | null; scope?: DfdScope };

type Loaded = { key: string; graph?: DfdGraph; error?: string };

/**
 * Análise de ameaças no navegador, sem servidor. Uma string vazia não analisa nada.
 * `code`: usar também o DFD do código. `graph`: usar este DFD em vez de ir buscar um (null: ainda não está pronto).
 */
export function useThreatAnalysis<Report>(repository: string, options: ThreatAnalysisOptions, analyze: (graph: DfdGraph) => Report, failed: string): ThreatAnalysis<Report> {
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
      (error: unknown) => !cancelled && setLoaded({ key, error: errorMessage(error, failed) }),
    );
    return () => {
      cancelled = true;
    };
  }, [loads, repository, code, signedIn, scope, key, failed]);

  const current = loaded?.key === key ? loaded : null; // o de outro repositório não conta
  const graph = given === undefined ? current?.graph : given;
  const report = useMemo(() => (repository && graph ? analyze(analyzable(graph)) : null), [repository, graph, analyze]);
  const refetch = useCallback(() => setAttempt((n) => n + 1), []);

  const error = loads ? (current?.error ?? null) : null;
  const status = !repository ? "idle" : report ? "ready" : error ? "error" : "loading";
  return { status, report, graph: graph ?? null, error, refetch };
}
