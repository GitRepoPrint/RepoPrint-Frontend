import { useCallback, useEffect, useMemo, useState } from "react";
import { listStrideFalsePositives, markStrideFalsePositive, removeStrideFalsePositive } from "@/stride/false-positives/api";
import type { StrideFalsePositive } from "@/stride/false-positives/api";
import { threatKey } from "@/stride/findings";
import type { StrideThreat } from "@/stride/engine/types";

type Loaded = { repository: string; items: StrideFalsePositive[]; failed: boolean };

/** Os falsos positivos STRIDE do utilizador num repositório, por ameaça (ver `threatKey`). Uma string vazia não pede nada. */
export function useStrideFalsePositives(repository: string, shared?: string) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!repository) return;
    let cancelled = false;
    listStrideFalsePositives(repository, undefined, shared).then(
      (items) => !cancelled && setLoaded({ repository, items, failed: false }),
      (error: unknown) => {
        console.warn("STRIDE false positives unavailable", error);
        if (!cancelled) setLoaded({ repository, items: [], failed: true });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repository, shared]);

  const current = loaded?.repository === repository ? loaded : null;
  const byThreat = useMemo(() => new Map((current?.items ?? []).map((i) => [threatKey(i), i])), [current]);

  const change = useCallback(
    (edit: (items: StrideFalsePositive[]) => StrideFalsePositive[]) =>
      setLoaded((l) => (l && l.repository !== repository ? l : { repository, items: edit(l?.items ?? []), failed: l?.failed ?? false })),
    [repository],
  );
  const mark = useCallback(async (threat: StrideThreat, reason: string) => {
    const saved = await markStrideFalsePositive({ repository, threat, reason, shared });
    change((items) => [...items.filter((i) => threatKey(i) !== threatKey(saved)), saved]);
  }, [repository, shared, change]);
  const remove = useCallback(async (id: string) => {
    await removeStrideFalsePositive(id);
    change((items) => items.filter((i) => i.id !== id));
  }, [change]);

  return { byThreat, loading: repository !== "" && current === null, failed: current?.failed ?? false, mark, remove };
}
