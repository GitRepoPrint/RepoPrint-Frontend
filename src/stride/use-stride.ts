"use client";

import { useThreatAnalysis } from "@/hooks/use-threat-analysis";
import type { ThreatAnalysis, ThreatAnalysisOptions } from "@/hooks/use-threat-analysis";
import { analyzeStride } from "./engine/engine";
import type { StrideReport } from "./engine/types";

export type UseStrideResult= ThreatAnalysis<StrideReport>;

export const useStride= (repository: string, options: ThreatAnalysisOptions= {}): UseStrideResult =>
  useThreatAnalysis(repository, options, analyzeStride, "The security analysis failed. Please try again.");
