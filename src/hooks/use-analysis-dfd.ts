"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/api/errors";
import { useOptionalAuth } from "@/lib/auth/auth-provider";
import { loadDfd } from "@/lib/dfd/analysis-graph";
import type { DfdGraph } from "@/lib/dfd/schema";

type Loaded = { key: string; graph?: DfdGraph; error?: string };

/**
 * O DFD que os motores de ameaças (useStride, useLinddun) analisam, para o mostrar no relatório. Pede-o pelo mesmo loadDfd, por
 * isso não se lê o repositório outra vez (o overview e o código ficam em cache). Uma string vazia não carrega nada.
 */
export function useAnalysisDfd(repository: string): { status: "idle" | "loading" | "ready" | "error"; graph: DfdGraph | null; error: string | null } {
  const auth = useOptionalAuth();
  const signedIn = auth?.authenticated ?? false;
  const loads = repository !== "" && (auth?.ready ?? true);
  const key = `${repository}|${signedIn}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!loads) return;
    let cancelled = false;
    loadDfd(repository, true, signedIn).then(
      (graph) => !cancelled && setLoaded({ key, graph }),
      (error: unknown) => !cancelled && setLoaded({ key, error: errorMessage(error, "The diagram could not be inferred.") }),
    );
    return () => {
      cancelled = true;
    };
  }, [loads, repository, signedIn, key]);

  const current = loaded?.key === key ? loaded : null;
  if (!repository) return { status: "idle", graph: null, error: null };
  if (current?.graph) return { status: "ready", graph: current.graph, error: null };
  if (current?.error) return { status: "error", graph: null, error: current.error };
  return { status: "loading", graph: null, error: null };
}
