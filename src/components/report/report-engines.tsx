import type { LinddunReport } from "@/linddun/engine/types";
import { DETECTED_MEANS, reviewWithHints, reviewWithoutHints } from "@/linddun/findings";
import type { DfdNodeKind } from "@/lib/api/types";
import type { StrideReport } from "@/stride/engine/types";
import { groupByRule, STRIDE_LEVELS } from "@/stride/findings";
import type { ReportDfd } from "./report-dfd";
import { LinddunAttribution, LinddunReportTable } from "./report-linddun";
import { StrideThreats } from "./report-threats";

// O que o relatório do dashboard e o da análise sem login dizem das análises: o resumo e as secções STRIDE e LINDDUN.

/** O que um motor de ameaças deu (useStride / useLinddun), já sem as ameaças marcadas como falsos positivos. */
export type EngineResult<R> = { status: "idle" | "loading" | "ready" | "error"; report: R | null; error: string | null };

export const NA = "Not available";
const KIND_COUNT: { kind: DfdNodeKind; one: string; many: string }[] = [
  { kind: "process", one: "process", many: "processes" },
  { kind: "store", one: "data store", many: "data stores" },
  { kind: "external", one: "external entity", many: "external entities" },
];

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const isAre = (n: number) => (n === 1 ? "is" : "are");

/** Porque é que não há relatório de um motor (ou null, se há). */
export function missing(name: string, result: EngineResult<unknown> | undefined): string | null {
  if (!result || result.status === "idle") return NA;
  if (result.status === "loading") return `The ${name} analysis was still running when this report was generated.`;
  if (result.status === "error" || !result.report) return `The ${name} analysis could not run${result.error ? `: ${result.error}` : "."}`;
  return null;
}

/** Conta como a app: uma ameaça por regra, e em quantos sítios. */
export function strideSummary(report: StrideReport) {
  const groups = groupByRule(report.threats);
  if (groups.length === 0) return "No security threats detected (STRIDE).";
  const counts = STRIDE_LEVELS.map((level) => ({ level, count: groups.filter((g) => g.rule.severity === level).length })).filter((c) => c.count > 0);
  return `${plural(groups.length, "security threat")} in ${plural(report.threats.length, "place")} (STRIDE): ${counts.map((c) => `${c.count} ${c.level}`).join(", ")}.`;
}

/** Conta como o site: as ameaças detetadas (uma por sítio) e as cartas para rever com pistas no repositório. */
export const linddunSummary = (report: LinddunReport) =>
  `${plural(report.threats.length, "privacy threat")} detected (LINDDUN GO), ${plural(reviewWithHints(report).length, "card")} to review.`;

const scopeText = (scope: "code" | "configuration") =>
  scope === "code"
    ? "Analyzed on the data flow diagram built from the configuration and the source code."
    : "Analyzed on the data flow diagram built from the configuration only (the source code could not be read).";

const dismissedText = (n: number | undefined) => (n ? ` ${plural(n, "threat")} marked as false positive ${isAre(n)} not listed.` : "");

/** A linha da arquitetura no resumo. */
export function dfdSummary(dfd: ReportDfd | undefined) {
  if (dfd?.status !== "ready") return NA;
  const shown = KIND_COUNT.map(({ kind, one, many }) => plural(dfd.model.nodes.filter((n) => n.kind === kind).length, one, many));
  return `${shown.join(" · ")} shown, of ${plural(dfd.total, "component")}`;
}

export function StrideFindings({ report, dismissed }: { report: StrideReport; dismissed?: number }) {
  return (
    <>
      <p>{scopeText(report.scope)} Catalog {report.catalog_version}.{dismissedText(dismissed)}</p>
      {report.threats.length > 0 ? <StrideThreats report={report} /> : <p>No security threats detected automatically.</p>}
    </>
  );
}

export function LinddunFindings({ report, dismissed }: { report: LinddunReport; dismissed?: number }) {
  const toReview = reviewWithHints(report);
  const questionsOnly = reviewWithoutHints(report);
  return (
    <>
      <p>{scopeText(report.scope)} Catalog {report.catalog_version}.{dismissedText(dismissed)}</p>
      {/* a mesma linha que o site mostra por cima da tabela */}
      <p>
        <strong>{plural(report.threats.length, "privacy threat")} detected</strong>, {plural(toReview.length, "card")} to review.
        {report.threats.length > 0 && <> {DETECTED_MEANS}</>}
      </p>
      {report.threats.length + toReview.length > 0 ? (
        <>
          <LinddunReportTable report={report} />
          <p>LINDDUN GO has no automatic mitigation: review each threat, and answer the questions of each card to review, with whoever is responsible for the personal data.</p>
        </>
      ) : <p>No privacy threats detected automatically and no cards with evidence to review.</p>}
      {questionsOnly.length > 0 && (
        <p>{plural(questionsOnly.length, "other card")} {isAre(questionsOnly.length)} only the generic questions of the deck, with no signal in the repository: {questionsOnly.map((r) => r.card.id).join(", ")}.</p>
      )}
      {report.not_applicable.length > 0 && (
        <p>{plural(report.not_applicable.length, "card")} not applicable (their hotspot is not in the data flow diagram): {report.not_applicable.join(", ")}.</p>
      )}
      <p>The data flow diagram shows where data flows, not whether it is personal: hotspots about personal data are taken as any flow of that kind, so few cards end up not applicable.</p>
      <LinddunAttribution />
    </>
  );
}
