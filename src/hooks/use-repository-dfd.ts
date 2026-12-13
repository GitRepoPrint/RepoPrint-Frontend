import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage } from "@/lib/api/errors";
import type { SavedDfd } from "@/lib/api/history";
import type { DfdModel } from "@/lib/api/types";
import { useOptionalAuth } from "@/lib/auth/auth-provider";
import { BACKEND_URL } from "@/lib/config";
import { getDetail, peekDetail } from "@/lib/dfd/detail-cache";
import { SESSION_BACKEND, overviewFor } from "@/lib/dfd/overview/session-overview";
import { overviewView } from "@/lib/dfd/project";
import type { DfdGraph } from "@/lib/dfd/schema";
import { scopeSuffix } from "@/lib/dfd/scope";
import type { DfdScope } from "@/lib/dfd/scope";
import { graphToDfdModel } from "@/lib/dfd/to-model";
import { overallFraction, rising } from "@/lib/progress";
import { useSavedAnalysis } from "@/lib/saved-analysis";
import type { LoadProgress } from "@/lib/progress";

export type RepositoryDfd =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; model: DfdModel; graph: DfdGraph; partial: boolean; cached: boolean; fetchedAt: string };

/** O grafo ao nível do código, que só se pede quando o utilizador quer (lê o repositório inteiro, demora). */
export type DetailState =
  | { status: "idle" }
  /** `progress` é a fase em que o backend vai e `fraction` (0 a 1) o total já feito; nunca diminui. */
  | { status: "loading"; fraction: number; progress?: LoadProgress }
  | { status: "error"; message: string }
  | { status: "ready"; graph: DfdGraph };

function useLiveRepositoryDfd(repository: string, enabled: boolean, scope?: DfdScope) {
  const auth= useOptionalAuth();
  const ready= auth?.ready ?? true;
  const signedIn= auth?.authenticated ?? false;
  const detailBase= auth?.authenticated ? SESSION_BACKEND : BACKEND_URL;
  const [dfd, setDfd] = useState<RepositoryDfd>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [detail, setDetail] = useState<DetailState>(() => {
    const [owner, repo] = repository.split("/");
    const cached = enabled ? peekDetail(owner, repo, Date.now(), scope) : null;
    return cached ? { status: "ready", graph: cached } : { status: "idle" };
  });
  const alive = useRef(true);

  const scopeKey = `${repository}${scopeSuffix(scope)}`;
  const [seenScope, setSeenScope] = useState(scopeKey);
  if (seenScope !== scopeKey) {
    setSeenScope(scopeKey);
    setDfd({ status: "loading" });
    setDetail({ status: "idle" });
  }

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const startDetail = useCallback((owner: string, repo: string) => {
    if (!detailBase) return;
    setDetail({ status: "loading", fraction: 0 });
    const onProgress = (progress: LoadProgress) =>
      alive.current && setDetail((current) => (current.status === "loading" ? { status: "loading", progress, fraction: rising(current.fraction, overallFraction(progress)) } : current));
    getDetail(owner, repo, { backendUrl: detailBase, onProgress, ...(scope?.ref ? { ref: scope.ref } : {}), ...(scope?.submodules ? { submodules: true } : {}) })
      .then((graph) => alive.current && setDetail({ status: "ready", graph }))
      .catch((error: unknown) => {
        console.error("Code analysis failed", error);
        if (alive.current) setDetail({ status: "error", message: errorMessage(error, "The code analysis failed. Please try again.") });
      });
  }, [detailBase, scope]);

  useEffect(() => {
    if (!ready || !enabled) return;
    let cancelled = false;
    const [owner, repo] = repository.split("/");
    (scope?.ref ? overviewFor(owner, repo, signedIn, undefined, scope.ref) : overviewFor(owner, repo, signedIn))
      .then((data) => {
        if (cancelled) return;
        setDfd({ status: "ready", model: graphToDfdModel(overviewView(data.graph)), graph: data.graph, partial: data.partial, cached: data.cached, fetchedAt: data.fetchedAt });
        // Sem compose, Dockerfiles nem manifestos de serviços a configuração quase nada diz (um só componente): o que
        // mostra a arquitetura é o código, por isso pede-se já, em vez de esperar que o utilizador carregue no botão.
        const hit = peekDetail(owner, repo, Date.now(), scope);
        if (hit) setDetail((current) => (current.status === "idle" ? { status: "ready", graph: hit } : current));
        else if (data.graph.meta.fallback === "application") startDetail(owner, repo);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("DFD overview failed", error);
        setDfd({ status: "error", message: errorMessage(error, "The diagram could not be inferred. Please try again.") });
      });
    return () => {
      cancelled = true;
    };
  }, [repository, attempt, startDetail, ready, signedIn, enabled, scope]);

  const retry = useCallback(() => {
    setDfd({ status: "loading" });
    setDetail({ status: "idle" });
    setAttempt((n) => n + 1);
  }, []);

  const loadDetail = useCallback(() => {
    const [owner, repo] = repository.split("/");
    startDetail(owner, repo);
  }, [repository, startDetail]);

  return { dfd, retry, detail, loadDetail, detailAvailable: detailBase !== null };
}

export type RepositoryDfdHook= ReturnType<typeof useLiveRepositoryDfd>;

/**
 * O que a página do repositório lê quando o diagrama é o de uma análise guardada: o overview, o código (se houve) e se a leitura ficou
 * incompleta, tal como estavam. Não se vai a lado nenhum, por isso não há nada para pedir outra vez.
 */
export function frozenRepositoryDfd(saved: SavedDfd | null): RepositoryDfdHook {
  const noop = () => {};
  if (!saved) {
    return { dfd: { status: "error", message: "The diagram could not be built when this analysis was saved." }, retry: noop, detail: { status: "idle" }, loadDetail: noop, detailAvailable: false };
  }
  return {
    dfd: { status: "ready", model: graphToDfdModel(overviewView(saved.overview)), graph: saved.overview, partial: saved.partial, cached: true, fetchedAt: saved.overview.meta.generated_at },
    retry: noop,
    detail: saved.detail ? { status: "ready", graph: saved.detail } : { status: "idle" },
    loadDetail: noop,
    // Só há "código por pedir" se houve código: sem ele não se mostra o botão que o pede
    detailAvailable: saved.detail !== null,
  };
}

/**
 * O DFD de um repositório, inferido no navegador a partir da configuração que ele tem no GitHub (compose, Dockerfiles,
 * manifestos). Sem servidor nosso: os pedidos vão direitos ao GitHub e o resultado fica 10 minutos no localStorage.
 *
 * Se o backend de análise de código estiver configurado (NEXT_PUBLIC_BACKEND_URL), `loadDetail` pede-lhe o grafo ao nível
 * do código, para juntar ao anterior (ver combineGraphs).
 * `enabled: false` não pede nada (um repositório de demonstração não está no GitHub).
 */
export function useRepositoryDfd(repository: string, options: { enabled?: boolean; scope?: DfdScope } = {}): RepositoryDfdHook {
  const { enabled = true, scope } = options;
  const saved = useSavedAnalysis();
  // O hook "vivo" corre sempre (as regras dos hooks), mas dentro de uma análise guardada (ou com `enabled` a false) não faz nenhum pedido
  const live = useLiveRepositoryDfd(repository, saved === null && enabled, scope);
  const frozen = useMemo(() => (saved ? frozenRepositoryDfd(saved.dfd) : null), [saved]);
  return frozen ?? live;
}
