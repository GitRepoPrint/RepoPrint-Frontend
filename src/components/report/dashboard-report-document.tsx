import { StaticDfd } from "@/components/dfd/static-dfd";
import { formatReportDate } from "@/lib/format";
import type { DfdNodeKind, RepositoryAnalysis } from "@/lib/api/types";
import type { LinddunReport } from "@/linddun/engine/types";
import type { Level, StrideReport } from "@/stride/engine/types";
import { ReportDfdSection } from "./report-dfd";
import type { ReportDfd } from "./report-dfd";
import { ReportFooter, ReportHeader, ReportSection } from "./report-parts";
import {
  ExposureTable,
  LinddunReviewTable,
  LinddunTable,
  LinddunThreatTable,
  PrintMitigations,
  StrideMitigations,
  StrideTable,
  StrideThreatTable,
} from "./report-tables";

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
const LEVELS: Level[] = ["Critical", "High", "Medium", "Low"];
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

function strideSummary(report: StrideReport) {
  const n = report.threats.length;
  if (n === 0) return "No security threats detected (STRIDE).";
  const counts = LEVELS.map((level) => ({ level, count: report.threats.filter((t) => t.severity === level).length })).filter((c) => c.count > 0);
  return `${plural(n, "security threat")} detected (STRIDE): ${counts.map((c) => `${c.count} ${c.level}`).join(", ")}.`;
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
  const { findings, team, hygiene } = analysis;
  const date = formatReportDate(analysis.analyzedAt);
  const { branches, quality, license } = hygiene;
  const real = analysis.source === "git";
  const owners = team.codeOwnersCoverage === null ? NA : `${team.codeOwnersCoverage}%`;
  const merge = team.prMergeHours === null ? "N/A" : `${team.prMergeHours}h`;
  const otherBranches = branches.total === null ? NA : `${branches.total - 1 - branches.protectedBranches.length} other branches not protected`;
  const ci = quality.ci?.passing == null ? `CI status ${NA.toLowerCase()}` : `CI checks ${quality.ci.passing ? "passing" : "failing"} on the latest ${real ? "completed run" : "analyzed commit"}`;

  // Numa análise real o que conta são os relatórios dos motores (a de demonstração traz os findings feitos)
  const strideMissing = missing("STRIDE", stride);
  const linddunMissing = missing("LINDDUN", linddun);
  const strideReport = strideMissing ? null : stride!.report!;
  const linddunReport = linddunMissing ? null : linddun!.report!;
  const readyDfd = dfd?.status === "ready" ? dfd : null;
  const dismissedTotal = (dismissed?.stride ?? 0) + (dismissed?.linddun ?? 0);

  return (
    <main className="report-document hidden! print:block!" aria-labelledby="formal-report-title">
      <ReportHeader repository={analysis.repository} branch={branch} commit={analysis.commit ?? NA} date={date} />

      <ReportSection number="01" title="Executive Summary & Risk Overview">
        {real ? (
          <>
            <p className="report-lead">
              {[
                `Security & privacy assessment of ${analysis.repository} (branch ${branch}).`,
                strideReport && strideSummary(strideReport),
                linddunReport && linddunSummary(linddunReport),
                readyDfd && `The inferred architecture has ${plural(readyDfd.total, "component")}.`,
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
            {strideReport.threats.length > 0 ? <StrideThreatTable threats={strideReport.threats} /> : <p>No security threats detected automatically.</p>}
          </>
        )}
      </ReportSection>

      <ReportSection number="03" title="Privacy Risk Assessment (LINDDUN)" className="formal-long">
        {!real ? <LinddunTable findings={findings} /> : !linddunReport ? <p>{linddunMissing}</p> : (
          <>
            <p>{scopeText(linddunReport.scope)} Catalog {linddunReport.catalog_version}.{dismissedText(dismissed?.linddun)}</p>
            {linddunReport.threats.length > 0 ? <LinddunThreatTable threats={linddunReport.threats} /> : <p>No privacy threats detected automatically.</p>}
            {linddunReport.review.length > 0 && (
              <>
                <h3 className="formal-subheading">LINDDUN GO cards to review ({linddunReport.review.length})</h3>
                <p>The hotspot of these cards exists in the data flow diagram, but only someone who knows the system can tell whether the threat applies.</p>
                <LinddunReviewTable review={linddunReport.review} />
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

      <ReportSection number="05" title="Team Cadence & Structural Hygiene">
        <table className="formal-table">
          <tbody>
            <tr>
              <th>Repository activity</th>
              <td>{team.commits30d} commits in the last 30 days · median merge time {merge} · Code Owners coverage {owners}</td>
            </tr>
            {real && (
              <tr>
                <th>Activity trend</th>
                <td>
                  {[
                    `${team.commits90d} commits in the last 90 days`,
                    team.activeContributors && `${team.activeContributors} active contributors`,
                    team.prMergeStatus,
                  ].filter(Boolean).join(" · ")}
                </td>
              </tr>
            )}
            <tr>
              <th>Contributors</th>
              <td>{team.contributors ? team.contributors.map((c, index) => `${real ? `Contributor ${index + 1}` : c.name} (${c.commits} commits)`).join(", ") + (real ? ". Names are withheld in exported reports." : "") : NA}</td>
            </tr>
            <tr>
              <th>Branches</th>
              <td>
                <code>{branches.defaultBranch}</code> (default{branches.protected ? ", protected" : ""})
                {branches.protectedBranches.map((name) => <span key={name}> · <code>{name}</code> (protected)</span>)}
                <span> · {otherBranches}</span>
                {real && branches.rules && branches.rules.length > 0 && <span> · Rules: {branches.rules.join(", ")}</span>}
              </td>
            </tr>
            <tr><th>Languages</th><td>{hygiene.languages ? hygiene.languages.map((l) => `${l.name} ${l.percent}%`).join(" · ") : NA}</td></tr>
            <tr>
              <th>Tests / CI</th>
              <td>
                {quality.coverage === null ? `Test coverage ${NA.toLowerCase()}` : `${quality.coverage}% test coverage`} · {ci}
                {real && quality.ci?.provider ? ` (${quality.ci.provider})` : ""}
              </td>
            </tr>
            {real && <tr><th>License</th><td>{license.name ?? NA}</td></tr>}
          </tbody>
        </table>
      </ReportSection>

      <ReportSection number="06" title="Recommended Mitigations" className="formal-mitigations formal-long">
        {!real ? <PrintMitigations findings={findings} /> : (
          <>
            {strideReport ? <StrideMitigations threats={strideReport.threats} /> : <p>{strideMissing}</p>}
            {linddunReport && linddunReport.threats.length > 0 && (
              <p>Privacy threats (LINDDUN GO) have no automatic mitigation: review each one, and the cards to review, with whoever is responsible for the personal data.</p>
            )}
          </>
        )}
      </ReportSection>

      <ReportFooter date={date} />
    </main>
  );
}
