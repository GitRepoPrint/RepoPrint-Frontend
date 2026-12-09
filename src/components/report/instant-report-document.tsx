import { activityStatus } from "@/lib/activity-status";
import { formatHours, formatReportDate, formatShortDate } from "@/lib/format";
import { hygieneGradeWithoutOwners } from "@/lib/score";
import type { InstantReport } from "@/lib/api/types";
import type { LinddunReport } from "@/linddun/engine/types";
import { repositoryLinddunFindings } from "@/linddun/findings";
import type { StrideReport } from "@/stride/engine/types";
import { repositoryStrideFindings } from "@/stride/findings";
import { ReportDfdSection } from "./report-dfd";
import type { ReportDfd } from "./report-dfd";
import { ReportFooter, ReportHeader, ReportSection } from "./report-parts";
import { LinddunReviewTable, LinddunThreatTable, StrideMitigations, StrideThreatTable } from "./report-tables";

const NA = "Not available";

/** Relatório formal da análise instantânea: integra dados de Git, DFD, STRIDE e LINDDUN GO. */
export function InstantReportDocument({
  report,
  strideReport,
  linddunReport,
  dfd,
}: {
  report: InstantReport;
  strideReport?: StrideReport | null;
  linddunReport?: LinddunReport | null;
  /** O DFD que os motores analisaram; sem ele a secção diz que não está disponível. */
  dfd?: ReportDfd;
}) {
  const date = formatReportDate(report.analyzedAt);
  const grade = hygieneGradeWithoutOwners({ prMergeHours: report.prMergeHours, commitsPerMonth: report.commitsPerMonth });
  const threats = linddunReport?.threats ?? [];
  const security = strideReport?.threats ?? [];
  const findings = [...repositoryStrideFindings(strideReport), ...repositoryLinddunFindings(linddunReport)];
  const { activity } = report;
  // o mesmo que o cartão de atividade mostra (archived vem já no estado: não se pode perder)
  const status = activity.status === "archived" ? "Archived" : activityStatus(false, activity.commitsLast90d).label;

  return (
    <main className="report-document hidden! print:block!" aria-labelledby="formal-report-title">
      <ReportHeader repository={report.repository} branch={report.branch} commit={NA} date={date} />

      <ReportSection number="01" title="Executive Summary & Risk Overview">
        <p className="report-lead">
          {strideReport || linddunReport
            ? [
                `Security & privacy assessment for ${report.repository}.`,
                strideReport && `${strideReport.summary.total_findings} security threats detected (STRIDE).`,
                linddunReport && `${linddunReport.summary.total_findings} privacy threats detected, ${linddunReport.summary.to_review} LINDDUN GO cards to review.`,
              ].filter(Boolean).join(" ")
            : NA}
        </p>
        <table className="formal-table">
          <tbody>
            <tr>
              <th>Threat modeling (STRIDE)</th>
              <td>{strideReport ? `${strideReport.summary.total_findings} security threats detected (STRIDE)` : NA}</td>
            </tr>
            <tr>
              <th>Privacy (LINDDUN / GDPR)</th>
              <td>{linddunReport ? `${linddunReport.summary.total_findings} privacy threats detected (LINDDUN GO)` : NA}</td>
            </tr>
            <tr>
              <th>Architecture (DFD)</th>
              <td>{dfd?.status === "ready" ? `${dfd.total} components inferred` : NA}</td>
            </tr>
            <tr>
              <th>Git intelligence &amp; hygiene</th>
              <td>Grade {grade.total} · median PR merge time {formatHours(report.prMergeHours)} · {report.commitsPerMonth} commits / month</td>
            </tr>
          </tbody>
        </table>
      </ReportSection>

      <ReportSection number="02" title="Threat Modeling Findings (STRIDE)" className="formal-long">
        {security.length > 0 ? <StrideThreatTable threats={security} /> : <p>{strideReport ? "No security threats detected automatically." : NA}</p>}
      </ReportSection>

      <ReportSection number="03" title="Privacy Risk Assessment (LINDDUN)" className="formal-long">
        {threats.length > 0 ? <LinddunThreatTable threats={threats} /> : <p>{linddunReport ? "No privacy threats detected automatically." : NA}</p>}
        {linddunReport && linddunReport.review.length > 0 && (
          <>
            <h3 className="formal-subheading">LINDDUN GO cards to review ({linddunReport.review.length})</h3>
            <LinddunReviewTable review={linddunReport.review} />
          </>
        )}
      </ReportSection>

      <ReportSection number="04" title="Inferred Architecture & Data Flow Diagram (DFD)" className="formal-dfd-section formal-long">
        <ReportDfdSection dfd={dfd} findings={findings} />
      </ReportSection>

      <ReportSection number="05" title="Repository Activity (Git)">
        <table className="formal-table">
          <tbody>
            <tr><th>Activity</th><td>{status} · {activity.commitsLast90d} commits in the last 90 days · {report.commitsPerMonth} commits / month</td></tr>
            <tr><th>Last commit</th><td>{activity.lastCommitAt ? formatShortDate(activity.lastCommitAt) : NA}</td></tr>
            <tr><th>Pull requests</th><td>Median merge time {formatHours(report.prMergeHours)} · {activity.facts.openIssuesAndPrs} open issues and pull requests</td></tr>
            <tr><th>Repository</th><td>{activity.facts.stars} stars · {activity.facts.forks} forks · created {formatShortDate(activity.facts.createdAt)}</td></tr>
            <tr><th>License</th><td>{activity.facts.license ?? NA}</td></tr>
          </tbody>
        </table>
      </ReportSection>

      <ReportSection number="06" title="Recommended Mitigations" className="formal-mitigations formal-long">
        {strideReport ? <StrideMitigations threats={security} /> : <p>{NA}</p>}
      </ReportSection>

      <ReportFooter date={date} />
    </main>
  );
}
