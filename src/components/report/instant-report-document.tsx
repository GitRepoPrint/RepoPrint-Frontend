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
import { dfdSummary, LinddunFindings, linddunSummary, missing, NA, StrideFindings, strideSummary } from "./report-engines";
import type { EngineResult } from "./report-engines";
import { ReportFooter, ReportHeader, ReportPageStyle, ReportSection } from "./report-parts";
import { StrideOverview } from "./report-threats";

/** Relatório formal da análise instantânea: integra dados de Git, DFD, STRIDE e LINDDUN GO. */
export function InstantReportDocument({
  report,
  stride,
  linddun,
  dfd,
}: {
  report: InstantReport;
  stride?: EngineResult<StrideReport>;
  linddun?: EngineResult<LinddunReport>;
  /** O DFD que os motores analisaram; sem ele a secção diz que não está disponível. */
  dfd?: ReportDfd;
}) {
  const date = formatReportDate(report.analyzedAt);
  const grade = hygieneGradeWithoutOwners({ prMergeHours: report.prMergeHours, commitsPerMonth: report.commitsPerMonth });
  const strideMissing = missing("STRIDE", stride);
  const linddunMissing = missing("LINDDUN", linddun);
  const strideReport = strideMissing ? null : stride!.report!;
  const linddunReport = linddunMissing ? null : linddun!.report!;
  const findings = [...repositoryStrideFindings(strideReport), ...repositoryLinddunFindings(linddunReport)];
  const { activity } = report;
  // o mesmo que o cartão de atividade mostra (archived vem já no estado: não se pode perder)
  const status = activity.status === "archived" ? "Archived" : activityStatus(false, activity.commitsLast90d).label;

  return (
    <main className="report-document hidden! print:block!" aria-labelledby="formal-report-title">
      <ReportPageStyle repository={report.repository} date={date} />
      <ReportHeader repository={report.repository} branch={report.branch} commit={NA} date={date} />

      <ReportSection number="01" title="Executive Summary & Risk Overview" className="formal-long">
        <p className="report-lead">Security &amp; privacy assessment of {report.repository} (branch {report.branch}).</p>
        <table className="formal-table">
          <tbody>
            <tr><th>Threat modeling (STRIDE)</th><td>{strideReport ? strideSummary(strideReport) : strideMissing}</td></tr>
            <tr><th>Privacy (LINDDUN GO / GDPR)</th><td>{linddunReport ? linddunSummary(linddunReport) : linddunMissing}</td></tr>
            <tr><th>Architecture (DFD)</th><td>{dfdSummary(dfd)}</td></tr>
            <tr>
              <th>Git intelligence &amp; hygiene</th>
              <td>Grade {grade.total} · median PR merge time {formatHours(report.prMergeHours)} · {report.commitsPerMonth} commits / month</td>
            </tr>
          </tbody>
        </table>
        {strideReport && strideReport.threats.length > 0 && <StrideOverview report={strideReport} />}
      </ReportSection>

      <ReportSection number="02" title="Threat Modeling Findings (STRIDE)" className="formal-long">
        {strideReport ? <StrideFindings report={strideReport} /> : <p>{strideMissing}</p>}
      </ReportSection>

      <ReportSection number="03" title="Privacy Risk Assessment (LINDDUN)" className="formal-long">
        {linddunReport ? <LinddunFindings report={linddunReport} /> : <p>{linddunMissing}</p>}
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

      <ReportFooter date={date} />
    </main>
  );
}
