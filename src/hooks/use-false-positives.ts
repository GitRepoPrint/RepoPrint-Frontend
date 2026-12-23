import { useCallback, useEffect, useMemo, useState } from "react";
import { threatKey } from "@/lib/api/false-positives";
import type { FalsePositive, FalsePositivesApi } from "@/lib/api/false-positives";

type Loaded = { repository: string; items: FalsePositive[]; failed: boolean };

/** Os falsos positivos do utilizador num repositório, por ameaça (ver `threatKey`). Uma string vazia não pede nada. */
export function useFalsePositives<Threat>(label: string, api: FalsePositivesApi<Threat>, repository: string, shared?: string) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!repository) return;
    let cancelled = false;
    api.list(repository, undefined, shared).then(
      (items) => !cancelled && setLoaded({ repository, items, failed: false }),
      (error: unknown) => {
        console.warn(`${label} false positives unavailable`, error);
        if (!cancelled) setLoaded({ repository, items: [], failed: true });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [label, api, repository, shared]);

  const current = loaded?.repository === repository ? loaded : null;
  const byThreat = useMemo(() => new Map((current?.items ?? []).map((i) => [threatKey(i), i])), [current]);

  const change = useCallback(
    (edit: (items: FalsePositive[]) => FalsePositive[]) =>
      setLoaded((l) => (l && l.repository !== repository ? l : { repository, items: edit(l?.items ?? []), failed: l?.failed ?? false })),
    [repository],
  );
  const mark = useCallback(async (threat: Threat, reason: string) => {
    const saved = await api.mark({ repository, threat, reason, shared });
    change((items) => [...items.filter((i) => threatKey(i) !== threatKey(saved)), saved]);
  }, [api, repository, shared, change]);
  const remove = useCallback(async (id: string) => {
    await api.remove(id);
    change((items) => items.filter((i) => i.id !== id));
  }, [api, change]);

  return { byThreat, loading: repository !== "" && current === null, failed: current?.failed ?? false, mark, remove };
}
