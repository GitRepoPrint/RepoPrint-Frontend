"use client";

import { useThreatAnalysis } from "@/hooks/use-threat-analysis";
import type { ThreatAnalysis, ThreatAnalysisOptions } from "@/hooks/use-threat-analysis";
import { analyzeLinddun } from "./engine/engine";
import type { LinddunReport } from "./engine/types";

export type UseLinddunResult= ThreatAnalysis<LinddunReport>;

export const useLinddun= (repository: string, options: ThreatAnalysisOptions= {}): UseLinddunResult =>
  useThreatAnalysis(repository, options, analyzeLinddun, "The privacy analysis failed. Please try again.");
