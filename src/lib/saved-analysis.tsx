"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { SavedDfd } from "@/lib/api/history";
import type { Access } from "@/lib/api/teams";

/** Uma análise partilhada por uma equipa: o que este membro pode ver. */
export type SharedAccess = { repositoryId: string; teams: string[]; permissions: Access; latest: boolean };

/**
 * Uma análise guardada, vista pelas mesmas páginas de todos os dias (o dashboard e o diagrama completo). Quem a mostra põe isto à volta:
 * `useRepositoryDfd` passa a dar o que se guardou em vez de ir buscar a análise ao GitHub e ao backend, e as páginas usam `base` e
 * `historyHref` para os seus botões e ligações ficarem dentro da cópia guardada. Fora disto, tudo funciona como sempre.
 */
export type SavedAnalysis = {
  id: string;
  /** Onde vive a cópia guardada: /repositories/<repo>/history/<id>. O diagrama completo está em `${base}/dfd`. */
  base: string;
  /** A lista do histórico deste repositório; null se a equipa não a partilha. */
  historyHref: string | null;
  shared?: SharedAccess;
  savedAt: string;
  expiresAt: string;
  commitSha: string | null;
  branch: string | null;
  /** O que a página usa para desenhar o diagrama; null se não se conseguiu construir quando se guardou. */
  dfd: SavedDfd | null;
};

const SavedAnalysisContext = createContext<SavedAnalysis | null>(null);

export function SavedAnalysisProvider({ value, children }: { value: SavedAnalysis; children: ReactNode }) {
  return <SavedAnalysisContext.Provider value={value}>{children}</SavedAnalysisContext.Provider>;
}

/** A análise guardada que se está a ver, ou null nas páginas de todos os dias. */
export function useSavedAnalysis(): SavedAnalysis | null {
  return useContext(SavedAnalysisContext);
}

/**
 * Com que nome se guarda, no navegador, o diagrama editado de um repositório. Numa análise guardada leva o id dela, para editar uma cópia
 * nunca mexer no diagrama de todos os dias nem noutra cópia (cada uma é um momento diferente).
 */
export function diagramKey(repository: string, saved: SavedAnalysis | null): string {
  return saved ? `${repository}#saved-${saved.id}` : repository;
}
