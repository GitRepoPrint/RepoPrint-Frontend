import { StaticDfd } from "@/components/dfd/static-dfd";
import { formatReportDate } from "@/lib/format";
import type { RepositoryAnalysis } from "@/lib/api/types";
import type { LinddunReport } from "@/linddun/engine/types";
import type { StrideReport } from "@/stride/engine/types";
import { ReportDfdSection } from "./report-dfd";
import type { ReportDfd } from "./report-dfd";
import { ReportFooter, ReportHeader, ReportPageStyle, ReportSection } from "./report-parts";
import {
  ExposureTable,
  LinddunTable,
  PrintMitigations,
  StrideTable,
} from "./report-tables";
import { ciText, ReportTeam } from "./report-team";
import { dfdSummary, isAre, LinddunFindings, linddunSummary, missing, NA, plural, StrideFindings, strideSummary } from "./report-engines";
import type { EngineResult } from "./report-engines";
import { StrideOverview } from "./report-threats";

type Props = {
  analysis: RepositoryAnalysis;
  branch: string;
  stride?: EngineResult<StrideReport>;
  linddun?: EngineResult<LinddunReport>;
  dfd?: ReportDfd;
  /** Quantas ameaças de cada análise se tiraram por serem falsos positivos. */
  dismissed?: { stride: number; linddun: number };
};

/** Relatório formal completo do dashboard. Escondido no ecrã; aparece só ao imprimir ("Export PDF Report"). */
export function DashboardReportDocument({ analysis, branch, stride, linddun, dfd, dismissed }: Props) {
  const { findings, team } = analysis;
  const date = formatReportDate(analysis.analyzedAt);
  const real = analysis.source === "git";
  const merge = team.prMergeHours === null ? "N/A" : `${team.prMergeHours}h`;
  const ci = ciText(analysis);

  // Numa análise real o que conta são os relatórios dos motores (a de demonstração traz os findings feitos)
  const strideMissing = missing("STRIDE", stride);
  const linddunMissing = missing("LINDDUN", linddun);
  const strideReport = strideMissing ? null : stride!.report!;
  const linddunReport = linddunMissing ? null : linddun!.report!;
  const dismissedTotal = (dismissed?.stride ?? 0) + (dismissed?.linddun ?? 0);

  return (
    <main className="report-document hidden! print:block!" aria-labelledby="formal-report-title">
      <ReportPageStyle repository={analysis.repository} date={date} />
      <ReportHeader repository={analysis.repository} branch={branch} commit={analysis.commit ?? NA} date={date} />

      <ReportSection number="01" title="Executive Summary & Risk Overview" className="formal-long">
        {real ? (
          <>
            <p className="report-lead">
              {[
                `Security & privacy assessment of ${analysis.repository} (branch ${branch}).`,
                dismissedTotal > 0 && `${plural(dismissedTotal, "finding")} marked as false positive ${isAre(dismissedTotal)} excluded from this report.`,
              ].filter(Boolean).join(" ")}
            </p>
            <table className="formal-table">
              <tbody>
                <tr><th>Threat modeling (STRIDE)</th><td>{strideReport ? strideSummary(strideReport) : strideMissing}</td></tr>
                <tr><th>Privacy (LINDDUN GO / GDPR)</th><td>{linddunReport ? linddunSummary(linddunReport) : linddunMissing}</td></tr>
                <tr>
                  <th>Architecture (DFD)</th>
                  <td>{dfdSummary(dfd)}</td>
                </tr>
                <tr><th>Git activity &amp; hygiene</th><td>{team.commits30d} commits in the last 30 days · median merge time {merge} · {ci}</td></tr>
              </tbody>
            </table>
            {strideReport && strideReport.threats.length > 0 && <StrideOverview report={strideReport} />}
          </>
        ) : (
          <>
            <p className="report-lead">{analysis.executiveSummary}</p>
            <ExposureTable findings={findings} />
          </>
        )}
      </ReportSection>

      <ReportSection number="02" title="Threat Modeling Findings (STRIDE)" className="formal-long">
        {!real ? <StrideTable findings={findings} /> : !strideReport ? <p>{strideMissing}</p> : <StrideFindings report={strideReport} dismissed={dismissed?.stride} />}
      </ReportSection>

      <ReportSection number="03" title="Privacy Risk Assessment (LINDDUN)" className="formal-long">
        {!real ? <LinddunTable findings={findings} /> : !linddunReport ? <p>{linddunMissing}</p> : <LinddunFindings report={linddunReport} dismissed={dismissed?.linddun} />}
      </ReportSection>

      <ReportSection number="04" title="Inferred Architecture & Data Flow Diagram (DFD)" className="formal-dfd-section formal-long">
        {real ? <ReportDfdSection dfd={dfd} findings={findings} /> : (
          <>
            <p>Primary payment and identity flows inferred from repository structure and analysis findings.</p>
            <StaticDfd variant="formal" />
          </>
        )}
      </ReportSection>

      <ReportSection number="05" title="Team Dynamics & Repository Hygiene" className={team.weeklyCommits?.length || team.recentPrs?.length || team.punchCard ? "formal-long formal-team" : "formal-long"}>
        <ReportTeam analysis={analysis} />
      </ReportSection>

      {/* numa análise real a correção está junto de cada ameaça */}
      {!real && (
        <ReportSection number="06" title="Recommended Mitigations" className="formal-mitigations formal-long">
          <PrintMitigations findings={findings} />
        </ReportSection>
      )}

      <ReportFooter date={date} />
    </main>
  );
}
