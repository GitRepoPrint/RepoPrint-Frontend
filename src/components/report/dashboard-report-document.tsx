import { StaticDfd } from "@/components/dfd/static-dfd";
import { formatReportDate } from "@/lib/format";
import type { DfdNodeKind, RepositoryAnalysis } from "@/lib/api/types";
import type { LinddunReport } from "@/linddun/engine/types";
import type { StrideReport } from "@/stride/engine/types";
import { groupByRule, STRIDE_LEVELS } from "@/stride/findings";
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
import { LinddunQuestions, LinddunSummaryTable } from "./report-linddun";
import { StrideOverview, StrideThreats } from "./report-threats";

/** O que um motor de ameaças deu (useStride / useLinddun), já sem as ameaças marcadas como falsos positivos. */
export type EngineResult<R> = { status: "idle" | "loading" | "ready" | "error"; report: R | null; error: string | null };

type Props = {
  analysis: RepositoryAnalysis;
  branch: string;
  stride?: EngineResult<StrideReport>;
  linddun?: EngineResult<LinddunReport>;
  dfd?: ReportDfd;
  /** Quantas ameaças de cada análise se tiraram por serem falsos positivos. */
  dismissed?: { stride: number; linddun: number };
};

const NA= "Not available";
const KIND_COUNT: { kind: DfdNodeKind; one: string; many: string }[] = [
  { kind: "process", one: "process", many: "processes" },
  { kind: "store", one: "data store", many: "data stores" },
  { kind: "external", one: "external entity", many: "external entities" },
];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const isAre = (n: number) => (n === 1 ? "is" : "are");

/** Porque é que não há relatório de um motor (ou null, se há). */
function missing(name: string, result: EngineResult<unknown> | undefined): string | null {
  if (!result || result.status === "idle") return NA;
  if (result.status === "loading") return `The ${name} analysis was still running when this report was generated.`;
  if (result.status === "error" || !result.report) return `The ${name} analysis could not run${result.error ? `: ${result.error}` : "."}`;
  return null;
}

/** Conta como a app: uma ameaça por regra, e em quantos sítios. */
function strideSummary(report: StrideReport) {
  const groups = groupByRule(report.threats);
  if (groups.length === 0) return "No security threats detected (STRIDE).";
  const counts = STRIDE_LEVELS.map((level) => ({ level, count: groups.filter((g) => g.rule.severity === level).length })).filter((c) => c.count > 0);
  return `${plural(groups.length, "security threat")} in ${plural(report.threats.length, "place")} (STRIDE): ${counts.map((c) => `${c.count} ${c.level}`).join(", ")}.`;
}

const linddunSummary = (report: LinddunReport) =>
  `${plural(report.threats.length, "privacy threat")} detected (LINDDUN GO), ${plural(report.review.length, "card")} to review.`;

const scopeText = (scope: "code" | "configuration") =>
  scope === "code"
    ? "Analyzed on the data flow diagram built from the configuration and the source code."
    : "Analyzed on the data flow diagram built from the configuration only (the source code could not be read).";

const dismissedText = (n: number | undefined) => (n ? ` ${plural(n, "threat")} marked as false positive ${isAre(n)} not listed.` : "");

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
  const readyDfd = dfd?.status === "ready" ? dfd : null;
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
                  <td>
                    {readyDfd
                      ? `${KIND_COUNT.map(({ kind, one, many }) => plural(readyDfd.model.nodes.filter((n) => n.kind === kind).length, one, many)).join(" · ")} shown, of ${plural(readyDfd.total, "component")}`
                      : NA}
                  </td>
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
        {!real ? <StrideTable findings={findings} /> : !strideReport ? <p>{strideMissing}</p> : (
          <>
            <p>{scopeText(strideReport.scope)} Catalog {strideReport.catalog_version}.{dismissedText(dismissed?.stride)}</p>
            {strideReport.threats.length > 0 ? <StrideThreats report={strideReport} /> : <p>No security threats detected automatically.</p>}
          </>
        )}
      </ReportSection>

      <ReportSection number="03" title="Privacy Risk Assessment (LINDDUN)" className="formal-long">
        {!real ? <LinddunTable findings={findings} /> : !linddunReport ? <p>{linddunMissing}</p> : (
          <>
            <p>{scopeText(linddunReport.scope)} Catalog {linddunReport.catalog_version}.{dismissedText(dismissed?.linddun)}</p>
            {linddunReport.threats.length > 0 ? <LinddunSummaryTable threats={linddunReport.threats} /> : <p>No privacy threats detected automatically.</p>}
            {linddunReport.threats.length > 0 && (
              <p>Privacy threats (LINDDUN GO) have no automatic mitigation: review each one, and the cards to review, with whoever is responsible for the personal data.</p>
            )}
            {linddunReport.review.length > 0 && (
              <>
                <h3 className="formal-subheading">LINDDUN GO cards to review ({linddunReport.review.length})</h3>
                <p>The hotspot of these cards exists in the data flow diagram, but only someone who knows the system can tell whether the threat applies.</p>
                <LinddunQuestions review={linddunReport.review} />
              </>
            )}
            {linddunReport.not_applicable.length > 0 && (
              <p>{plural(linddunReport.not_applicable.length, "card")} not applicable (their hotspot is not in the data flow diagram): {linddunReport.not_applicable.join(", ")}.</p>
            )}
          </>
        )}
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
