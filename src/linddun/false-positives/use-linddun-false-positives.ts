import { useCallback, useEffect, useMemo, useState } from "react";
import { listLinddunFalsePositives, markLinddunFalsePositive, removeLinddunFalsePositive } from "@/linddun/false-positives/api";
import type { LinddunFalsePositive } from "@/linddun/false-positives/api";
import { threatKey } from "@/linddun/findings";
import type { LinddunThreat } from "@/linddun/engine/types";

type Loaded = { repository: string; items: LinddunFalsePositive[]; failed: boolean };

/** Os falsos positivos LINDDUN do utilizador num repositório, por ameaça (ver `threatKey`). Uma string vazia não pede nada. */
export function useLinddunFalsePositives(repository: string, shared?: string) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!repository) return;
    let cancelled = false;
    listLinddunFalsePositives(repository, undefined, shared).then(
      (items) => !cancelled && setLoaded({ repository, items, failed: false }),
      (error: unknown) => {
        console.warn("LINDDUN false positives unavailable", error);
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
    (edit: (items: LinddunFalsePositive[]) => LinddunFalsePositive[]) =>
      setLoaded((l) => (l && l.repository !== repository ? l : { repository, items: edit(l?.items ?? []), failed: l?.failed ?? false })),
    [repository],
  );
  const mark = useCallback(async (threat: LinddunThreat, reason: string) => {
    const saved = await markLinddunFalsePositive({ repository, threat, reason, shared });
    change((items) => [...items.filter((i) => threatKey(i) !== threatKey(saved)), saved]);
  }, [repository, shared, change]);
  const remove = useCallback(async (id: string) => {
    await removeLinddunFalsePositive(id);
    change((items) => items.filter((i) => i.id !== id));
  }, [change]);

  return { byThreat, loading: repository !== "" && current === null, failed: current?.failed ?? false, mark, remove };
}
