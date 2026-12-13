import type { Finding } from "@/lib/api/types";
import type { LinddunEvidence, LinddunReport, LinddunReview, LinddunThreat } from "./engine/types";

/** Identifica a mesma ameaça de uma análise para a outra: a carta e o sítio. */
export const threatKey = (t: Pick<LinddunThreat, "threat_id" | "component_id">) => `${t.threat_id}|${t.component_id}`;
const ID_PREFIX = "linddun-";
export const findingId = (t: LinddunThreat) => `${ID_PREFIX}${threatKey(t)}`;

/**
 * As cartas para rever que se mostram (na página, no cartão e no PDF): as que têm pistas no repositório.
 * As outras só têm as perguntas genéricas do baralho, iguais para qualquer sistema.
 */
export const reviewWithHints = (report: Pick<LinddunReport, "review">): LinddunReview[] => report.review.filter((r) => r.hints.length > 0);
export const reviewWithoutHints = (report: Pick<LinddunReport, "review">): LinddunReview[] => report.review.filter((r) => r.hints.length === 0);

/** As deteções vêm de nomes de rotas, classes e serviços: a página e o PDF dizem-no. */
export const DETECTED_MEANS = "Detected means that names of routes, classes or services in the repository match the card: confirm each one before acting on it.";

export const evidenceText = (e: LinddunEvidence) => (e.file ? `${e.detail} (${e.file}${e.line ? `:${e.line}` : ""})` : e.detail);

function toFinding(t: LinddunThreat): Finding {
  return {
    id: findingId(t),
    ref: t.threat_id,
    framework: "LINDDUN",
    category: t.category,
    // sem o prefixo do tipo ("process:app/auth" -> "app/auth"): é por aqui que o diagrama encontra o componente
    component: (t.node_ids.at(-1) ?? t.component_id).replace(/^[a-z_]+:/, ""),
    file: t.file_path ?? t.component_name,
    location: t.component_name,
    title: t.title,
    impact: t.title,
    impactDetail: t.description,
    topic: t.hotspot,
    // As cartas oficiais não têm mitigações nem artigos do RGPD: não se inventam.
    mitigation: "",
    regulatoryTags: [],
  };
}

/** Ameaças de um repositório real, para a interface. Sem relatório não há nenhuma: nunca se usam as de demonstração. */
export function repositoryLinddunFindings(report: LinddunReport | null | undefined, falsePositives: ReadonlySet<string> = new Set()): Finding[] {
  return (report?.threats ?? []).filter((t) => !falsePositives.has(threatKey(t))).map(toFinding);
}

type MarkedNode = { id: string; findingIds: string[] };

/** Marca nos nós do diagrama as ameaças que são deles. Um nó fechado dentro de outro conta para o que o contém. */
export function attachLinddunFindingsToDfdModel<N extends MarkedNode, M extends { nodes: N[] }>(model: M, report: LinddunReport | null | undefined, findings: Finding[]): M {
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

/** Um diagrama guardado traz as ameaças de quando se guardou: troca as LINDDUN pelas da análise atual. O resto fica igual. */
export function refreshLinddunFindings<N extends MarkedNode, M extends { nodes: N[] }>(diagram: M, report: LinddunReport, findings: Finding[]): M {
  const nodes = diagram.nodes.map((n) => ({ ...n, findingIds: n.findingIds.filter((id) => !id.startsWith(ID_PREFIX)) }));
  return attachLinddunFindingsToDfdModel({ ...diagram, nodes }, report, findings.filter((f) => f.framework === "LINDDUN"));
}
