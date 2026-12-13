import type { Finding, Severity } from "@/lib/api/types";
import type { FindingType, Grade, Level, StrideEvidence, StrideReport, StrideThreat } from "./engine/types";

/** Identifica a mesma ameaça de uma análise para a outra: a regra e o sítio. */
export const threatKey = (t: Pick<StrideThreat, "threat_id" | "component_id">) => `${t.threat_id}|${t.component_id}`;
const ID_PREFIX = "stride-";
export const findingId = (t: StrideThreat) => `${ID_PREFIX}${threatKey(t)}`;

/** "detalhe (ficheiro:linha)", sem repetir o ficheiro quando o detalhe já é ele. */
export function evidenceText({ detail, file, line }: StrideEvidence): string {
  if (!file) return detail;
  const where = `${file}${line ? `:${line}` : ""}`;
  return detail === file || detail === where ? where : `${detail} (${where})`;
}

export const STRIDE_LEVELS: readonly Level[] = ["Critical", "High", "Medium", "Low"];

/** Uma regra do catálogo e todos os sítios onde se aplica. O texto da regra é o mesmo em todos. */
export interface StrideGroup {
  threatId: string;
  /** A ameaça mais grave do grupo: dela vêm a categoria, o texto, a severidade e a justificação. */
  rule: StrideThreat;
  threats: StrideThreat[];
  confirmed: number;
}

const rank = (t: StrideThreat) => STRIDE_LEVELS.indexOf(t.severity);

/** Uma entrada por regra: as mais graves primeiro, depois as confirmadas e as que afetam mais sítios. */
export function groupByRule(threats: readonly StrideThreat[]): StrideGroup[] {
  const byRule = new Map<string, StrideThreat[]>();
  for (const t of threats) byRule.set(t.threat_id, [...(byRule.get(t.threat_id) ?? []), t]);
  return [...byRule]
    .map(([threatId, found]) => {
      // as confirmadas primeiro dentro do grupo (a ordenação é estável)
      const ordered = [...found].sort((a, b) => Number(b.verification === "confirmed") - Number(a.verification === "confirmed"));
      return {
        threatId,
        rule: ordered.reduce((worst, t) => (rank(t) < rank(worst) ? t : worst)),
        threats: ordered,
        confirmed: ordered.filter((t) => t.verification === "confirmed").length,
      };
    })
    .sort((a, b) => rank(a.rule) - rank(b.rule) || b.confirmed - a.confirmed || b.threats.length - a.threats.length || a.threatId.localeCompare(b.threatId));
}

/** As referências CWE e CAPEC têm página no MITRE; as outras ficam como texto. */
export function referenceUrl(reference: string): string | null {
  const match = /^(CWE|CAPEC)-(\d+)$/.exec(reference);
  return match ? `https://${match[1].toLowerCase()}.mitre.org/data/definitions/${match[2]}.html` : null;
}

/** "24 components" ou "1 flow": quantos sítios a ameaça afeta. */
export function affectedText({ rule, threats }: StrideGroup): string {
  const noun = rule.target_type === "data_flow" ? "flow" : "component";
  return `${threats.length} ${noun}${threats.length === 1 ? "" : "s"}`;
}

const withoutKind = (id: string) => id.replace(/^[a-z_]+:/, "");

/** Como se chama o sítio de uma ameaça (componente ou ligação) e, se acrescentar algo ao nome, o caminho ou o protocolo. */
export function placeOf(t: StrideThreat, names: Record<string, string> = {}): { name: string; detail: string | null } {
  if (t.source && t.target) {
    const end = (id: string) => names[id] ?? withoutKind(id);
    return { name: `${end(t.source)} → ${end(t.target)}`, detail: [t.component_name, t.protocol].filter(Boolean).join(" · ") || null };
  }
  const path = t.file_path;
  return { name: t.component_name, detail: path && path !== "." && path !== t.component_name ? path : null };
}

/** Critical e High ficam "high": a interface só tem três níveis. */
export function mapSeverity(severity: Level): Severity {
  if (severity === "Critical" || severity === "High") return "high";
  return severity === "Low" ? "low" : "medium";
}

export function mapGrade(grade: Grade): Severity {
  return grade === "High" ? "high" : grade === "Low" ? "low" : "medium";
}

export function mapEffort(findingType: FindingType, severity: Level): { level: Severity; estimate: string } {
  if (severity === "Low") return { level: "low", estimate: "~4 hours" };
  if (findingType === "architectural_hardening") return { level: "high", estimate: "1-2 weeks" };
  return { level: "medium", estimate: "1-2 days" };
}

function toFinding(t: StrideThreat): Finding {
  const severity = mapSeverity(t.severity);
  return {
    id: findingId(t),
    // "STRIDE-S-01" -> "S-01"
    ref: t.threat_id.replace(/^STRIDE-/, ""),
    framework: "STRIDE",
    category: t.category,
    severity,
    // sem o prefixo do tipo ("process:app/auth" -> "app/auth"): é por aqui que o diagrama encontra o componente
    component: (t.node_ids.at(-1) ?? t.component_id).replace(/^[a-z_]+:/, ""),
    file: t.file_path ?? t.component_name,
    location: t.source && t.target ? `${t.source} → ${t.target}` : t.component_name,
    title: t.title,
    impact: t.title,
    impactDetail: t.description,
    // "exposure" é o par impacto / probabilidade da interface: o impacto e a likelihood da OWASP
    exposure: { impact: mapGrade(t.impact), impactLabel: t.category.toLowerCase(), probability: mapGrade(t.likelihood) },
    effort: mapEffort(t.finding_type, t.severity),
    topic: t.category,
    mitigation: t.mitigation,
    regulatoryTags: t.references,
  };
}

/** Ameaças de um repositório real, para a interface. Sem relatório não há nenhuma: nunca se usam as de demonstração. */
export function repositoryStrideFindings(report: StrideReport | null | undefined, falsePositives: ReadonlySet<string> = new Set()): Finding[] {
  return (report?.threats ?? []).filter((t) => !falsePositives.has(threatKey(t))).map(toFinding);
}

type MarkedNode = { id: string; findingIds: string[] };

/** Marca nos nós do diagrama as ameaças que são deles. Um nó fechado dentro de outro conta para o que o contém. */
export function attachStrideFindingsToDfdModel<N extends MarkedNode, M extends { nodes: N[] }>(model: M, report: StrideReport | null | undefined, findings: Finding[]): M {
  const wanted = new Set(findings.map((f) => f.id));
  const ids = new Map(model.nodes.map((n) => [n.id, new Set(n.findingIds)]));
  const visible = (id: string): string | undefined => {
    const seen = new Set<string>(); // um DFD mau pode ter ciclos
    for (let at: string | undefined = id; at && !seen.has(at); at = report?.parents[at]) {
      if (ids.has(at)) return at;
      seen.add(at);
    }
    return [...ids.keys()].filter((n) => id.startsWith(`${n}/`)).sort((a, b) => b.length - a.length)[0];
  };
  for (const t of report?.threats ?? []) {
    if (!wanted.has(findingId(t))) continue;
    for (const id of t.node_ids) {
      const node = visible(id);
      if (node) ids.get(node)?.add(findingId(t));
    }
  }
  return { ...model, nodes: model.nodes.map((n) => ({ ...n, findingIds: [...(ids.get(n.id) ?? [])] })) };
}

/** Um diagrama guardado traz as ameaças de quando se guardou: troca as STRIDE pelas da análise atual. O resto fica igual. */
export function refreshStrideFindings<N extends MarkedNode, M extends { nodes: N[] }>(diagram: M, report: StrideReport, findings: Finding[]): M {
  const nodes = diagram.nodes.map((n) => ({ ...n, findingIds: n.findingIds.filter((id) => !id.startsWith(ID_PREFIX)) }));
  return attachStrideFindingsToDfdModel({ ...diagram, nodes }, report, findings.filter((f) => f.framework === "STRIDE"));
}
