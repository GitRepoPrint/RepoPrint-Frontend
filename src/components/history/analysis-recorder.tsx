"use client";

import { useEffect, useRef, useState } from "react";
import { useRepositories } from "@/hooks/use-repositories";
import { useRepositoryDfd } from "@/hooks/use-repository-dfd";
import { findRepositoryId, listSnapshots, recordSnapshot } from "@/lib/api/history";
import { graphToRecord, isRecentlyRecorded, recordingSettled } from "@/lib/history-record";

type Decision= "checking" | "skip" | "record";

/** Já há uma entrada recente deste commit? Responde sem tocar no diagrama: só olha para o resumo das entradas. */
function useRecordDecision(repositoryId: string | null, commit: string | null): Decision {
  const [decision, setDecision]= useState<Decision>("checking");

  useEffect(() => {
    if (!repositoryId) return;
    let active= true;
    listSnapshots(repositoryId).then(
      (snapshots) => { if (active) setDecision(isRecentlyRecorded(snapshots, commit) ? "skip" : "record"); },
      () => { if (active) setDecision("skip"); }, // sem histórico (ou sem rede) não se tenta guardar
    );
    return () => { active= false; };
  }, [repositoryId, commit]);

  return decision;
}

/** Constrói o diagrama completo (configuração e código), como a página do diagrama, e guarda a análise. Só corre quando foi preciso. */
function RecordRun({ repository, repositoryId }: { repository: string; repositoryId: string }) {
  const { dfd, detail, loadDetail, detailAvailable }= useRepositoryDfd(repository);
  const sent= useRef(false);

  // Com o serviço de análise de código, o diagrama completo inclui o código: pede-se já (se o hook ainda não o pediu sozinho)
  useEffect(() => {
    if (dfd.status === "ready" && detailAvailable && detail.status === "idle") loadDetail();
  }, [dfd.status, detailAvailable, detail.status, loadDetail]);

  useEffect(() => {
    if (sent.current || !recordingSettled(dfd, detail, detailAvailable)) return;
    sent.current= true;
    // O histórico é um extra: se falhar não se diz nada ao utilizador (está a ver o dashboard, não o histórico)
    recordSnapshot(repositoryId, graphToRecord(dfd, detail)).catch((error: unknown) => console.warn("The analysis could not be saved to the history", error));
  }, [dfd, detail, detailAvailable, repositoryId]);

  return null;
}

/**
 * Guarda no histórico, sozinho, a análise de um repositório quando se abre o dashboard (no máximo uma vez por commit por hora).
 * Não desenha nada. O que se guarda é o que o utilizador veria nas páginas do diagrama e da equipa.
 */
export function AnalysisRecorder({ repository, commit }: { repository: string; commit: string | null }) {
  const repositories= useRepositories();
  const repositoryId= repositories.state.status === "ready" ? findRepositoryId(repositories.state.repositories, repository) : null;
  const decision= useRecordDecision(repositoryId, commit);
  return decision === "record" && repositoryId ? <RecordRun repository={repository} repositoryId={repositoryId} /> : null;
}
