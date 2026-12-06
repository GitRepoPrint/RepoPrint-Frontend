import type { AnalysisProgress, AnalysisStageKey, SavedRepository, StageStatus } from "@/lib/api/types";

export const ANALYSIS_STAGES: { key: AnalysisStageKey; label: string }[]= [
  { key: "git", label: "GitStats" },
  { key: "dfd", label: "DFD" },
  { key: "stride_linddun", label: "Stride-Linddun" },
];

export const STALE_DAYS= 14;
export const POLL_INTERVAL_MS= 3000;

export type RepositoryKind= "healthy" | "attention" | "pending";

const DAY_MS= 24 * 60 * 60 * 1000;

export const STAGE_TEXT: Record<StageStatus, string>= {
  pending: "Not started",
  running: "Running",
  completed: "Done",
  failed: "Failed",
  needs_app: "Needs the app",
};

export const NEEDS_APP_TIP= "This private repository needs the RepoPrint app to read its code. Open the repository and connect the app in the DFD tab.";

export const needsApp= (analysis: AnalysisProgress) => analysis.stages.dfd === "needs_app";

export function repositoryKind(analysis: AnalysisProgress, now: number= Date.now()): RepositoryKind {
  if (analysis.lastAnalysisAt === null) return "pending";
  if (now - Date.parse(analysis.lastAnalysisAt) > STALE_DAYS * DAY_MS) return "attention";
  return ANALYSIS_STAGES.every(({ key }) => analysis.stages[key] === "completed") ? "healthy" : "pending";
}

export function needsPolling(repositories: SavedRepository[]): boolean {
  return repositories.some(({ analysis }) => ANALYSIS_STAGES.some(({ key }) => analysis.stages[key] === "running"));
}

export function progressSummary(analysis: AnalysisProgress): string {
  return ANALYSIS_STAGES.map(({ key, label }) => `${label}: ${STAGE_TEXT[analysis.stages[key]].toLowerCase()}`).join(", ");
}
