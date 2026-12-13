import { ANALYSIS_STAGES, STAGE_TEXT, progressSummary } from "@/lib/analysis-progress";
import type { AnalysisProgress } from "@/lib/api/types";

export function AnalysisProgressBar({ analysis }: { analysis: AnalysisProgress }) {
  return (
    <span className="analysis-progress" role="img" aria-label={progressSummary(analysis)}>
      <span className="analysis-bar">
        {ANALYSIS_STAGES.map(({ key, label }) => (
          <span key={key} className={`analysis-segment is-${analysis.stages[key]}`} title={`${label}: ${STAGE_TEXT[analysis.stages[key]]}`}>
            <i />
          </span>
        ))}
      </span>
      <span className="analysis-labels" aria-hidden="true">
        {ANALYSIS_STAGES.map(({ key, label }) => <span key={key}>{label}</span>)}
      </span>
    </span>
  );
}
