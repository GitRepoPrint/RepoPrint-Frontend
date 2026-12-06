import { formatHours, formatReportDate } from "@/lib/format";
import { hygieneGradeWithoutOwners } from "@/lib/score";
import type { InstantReport } from "@/lib/api/types";
import { evidenceText } from "@/linddun/findings";
import type { LinddunReport } from "@/linddun/engine/types";
import { ReportFooter, ReportHeader, ReportSection } from "./report-parts";

const NA = "Not available";

/** Relatório formal da análise instantânea: integra dados de Git e LINDDUN GO. */
export function InstantReportDocument({
  report,
  linddunReport,
}: {
  report: InstantReport;
  linddunReport?: LinddunReport | null;
}) {
  const date = formatReportDate(report.analyzedAt);
  const grade = hygieneGradeWithoutOwners({ prMergeHours: report.prMergeHours, commitsPerMonth: report.commitsPerMonth });
  const threats = linddunReport?.threats ?? [];

  return (
    <main className="report-document hidden! print:block!" aria-labelledby="formal-report-title">
      <ReportHeader repository={report.repository} branch={report.branch} commit={NA} date={date} />

      <ReportSection number="01" title="Executive Summary & Risk Overview">
        <p className="report-lead">
          {linddunReport
            ? `Security & privacy assessment for ${report.repository}. ${linddunReport.summary.total_findings} privacy threats detected, ${linddunReport.summary.to_review} LINDDUN GO cards to review.`
            : NA}
        </p>
        <table className="formal-table">
          <tbody>
            <tr><th>Threat modeling (STRIDE)</th><td>{NA}</td></tr>
            <tr>
              <th>Privacy (LINDDUN / GDPR)</th>
              <td>{linddunReport ? `${linddunReport.summary.total_findings} privacy threats detected (LINDDUN GO)` : NA}</td>
            </tr>
            <tr>
              <th>Git intelligence &amp; hygiene</th>
              <td>Grade {grade.total} · median PR merge time {formatHours(report.prMergeHours)} · {report.commitsPerMonth} commits / month</td>
            </tr>
          </tbody>
        </table>
      </ReportSection>

      <ReportSection number="02" title="Threat Modeling Findings (STRIDE)">
        <p>{NA}</p>
      </ReportSection>

      <ReportSection number="03" title="Privacy Risk Assessment (LINDDUN)">
        {threats.length > 0 ? (
          <table className="formal-table">
            <thead>
              <tr>
                <th>Threat / Card</th>
                <th>Affected Component</th>
                <th>Hotspot</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {threats.map((f, i) => (
                <tr key={i}>
                  <td><strong>[{f.threat_id}] {f.title}</strong></td>
                  <td>{f.component_name}</td>
                  <td>{f.hotspot}</td>
                  <td>{f.description} {f.evidence.slice(0, 5).map(evidenceText).join("; ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>{linddunReport ? "No privacy threats detected automatically." : NA}</p>
        )}
      </ReportSection>

      <ReportSection number="04" title="Inferred Architecture & Data Flow Diagram (DFD)" className="formal-dfd-section">
        <p>{NA}</p>
      </ReportSection>

      <ReportSection number="05" title="Recommended Mitigations" className="formal-mitigations">
        <p>{NA}</p>
      </ReportSection>

      <ReportFooter date={date} />
    </main>
  );
}
