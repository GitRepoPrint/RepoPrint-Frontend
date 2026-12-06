import type { DfdGraph } from "@/lib/dfd/schema";
import catalogData from "./catalog.json";
import { flowsOf, hotspotElements } from "./hotspots";
import type { Flows } from "./hotspots";
import { DETECTIONS, HINTS } from "./rules";
import type { Detection } from "./rules";
import { signalsOf } from "./signals";
import type { Signal } from "./signals";
import { LINDDUN_CATEGORIES } from "./types";
import type { LinddunCard, LinddunCategory, LinddunEvidence, LinddunReport, LinddunReview, LinddunThreat } from "./types";

/** O baralho oficial LINDDUN GO: o texto das cartas vem do PDF indicado em `source`. */
export const catalog = catalogData as unknown as { version: string; source: string; attribution: string; license: string; cards: LinddunCard[] };

function distinct(evidence: LinddunEvidence[]): LinddunEvidence[] {
  return [...new Map(evidence.map((e) => [`${e.detail}|${e.file}|${e.line}`, e])).values()];
}

/** As bases de dados onde ficam os dados do sinal: as que a rota usa, se se souber; senão, as que o processo usa. */
function storesOf(signal: Signal, graph: DfdGraph, flows: Flows): string[] {
  const isDatabase = (id: string) => {
    const node = flows.nodes.get(id);
    return node?.kind === "data_store" && !node.tags?.includes("queue") && node.technology !== "file-storage";
  };
  const routes = Array.isArray(graph.extra?.flows) ? (graph.extra.flows as { process?: string; route?: string; resources?: { id: string }[] }[]) : [];
  const ofProcess = routes.filter((r) => r.process === signal.process);
  if (signal.route && ofProcess.length) {
    return ofProcess.filter((r) => r.route === signal.route).flatMap((r) => (r.resources ?? []).map((x) => x.id)).filter(isDatabase);
  }
  return flows.store.filter((e) => e.source === signal.process).map((e) => e.target).filter(isDatabase);
}

/** Os elementos do DFD onde a ameaça de um sinal fica. */
function elementsFor({ place }: Detection, signal: Signal, graph: DfdGraph, flows: Flows): string[] {
  if (place === "element") return signal.element ? [signal.element] : [];
  if (place === "store") return storesOf(signal, graph, flows);
  const edges = flows.user.filter((e) => e.target === signal.process);
  const requests = edges.filter((e) => e.label === "HTTP requests"); // um processo pode ter também "submits form"
  return (requests.length ? requests : edges).slice(0, 1).map((e) => e.id);
}

function threat(card: LinddunCard, element: string, evidence: LinddunEvidence[], flows: Flows): LinddunThreat {
  const edge = flows.all.find((e) => e.id === element);
  const name = (id: string) => flows.nodes.get(id)?.name ?? id;
  const { id, ...text } = card;
  return {
    ...text,
    threat_id: id,
    component_id: element,
    component_name: edge ? `${name(edge.source)} → ${name(edge.target)}` : name(element),
    node_ids: (edge ? [edge.source, edge.target] : [element]).filter((n) => flows.nodes.get(n)?.kind !== "external_entity"),
    source: edge?.source ?? null,
    target: edge?.target ?? null,
    file_path: evidence.find((e) => e.file)?.file ?? null,
    evidence,
  };
}

/**
 * Análise LINDDUN GO de um DFD, pelo procedimento do baralho: para cada carta, procurar o hotspot no sistema e considerar
 * as perguntas. Cada carta acaba de uma de três formas: ameaças detetadas (com provas), para rever por uma pessoa, ou não
 * aplicável (o sistema não tem o hotspot). Função pura: o mesmo DFD dá sempre o mesmo resultado, onde quer que corra.
 */
export function analyzeLinddun(graph: DfdGraph, now: Date = new Date()): LinddunReport {
  const flows = flowsOf(graph);
  const signals = signalsOf(graph, flows);
  const threats: LinddunThreat[] = [];
  const review: LinddunReview[] = [];
  const notApplicable: string[] = [];

  for (const card of catalog.cards) {
    if (hotspotElements(card.hotspot, flows).length === 0) {
      notApplicable.push(card.id);
      continue;
    }
    const found: LinddunThreat[] = [];
    for (const rule of DETECTIONS.filter((r) => r.card === card.id)) {
      const byElement = new Map<string, LinddunEvidence[]>();
      for (const signal of signals.filter((s) => rule.signals.includes(s.kind))) {
        for (const element of elementsFor(rule, signal, graph, flows)) byElement.set(element, [...(byElement.get(element) ?? []), signal.evidence]);
      }
      for (const [element, evidence] of byElement) found.push(threat(card, element, distinct(evidence), flows));
    }
    if (found.length) {
      threats.push(...found);
      continue;
    }
    const hints = distinct(HINTS.filter((h) => h.card === card.id).flatMap((h) => signals.filter((s) => h.signals.includes(s.kind)).map((s) => s.evidence)));
    review.push({ card, hints });
  }

  const byCategory = Object.fromEntries(LINDDUN_CATEGORIES.map((c) => [c, threats.filter((t) => t.category === c).length])) as Record<LinddunCategory, number>;
  return {
    repository: `${graph.repository.owner}/${graph.repository.repo}`,
    analyzed_at: now.toISOString(),
    catalog_version: catalog.version,
    scope: graph.level === "detail" ? "code" : "configuration",
    summary: { total_findings: threats.length, to_review: review.length, not_applicable: notApplicable.length, by_category: byCategory },
    threats,
    review,
    not_applicable: notApplicable,
    parents: Object.fromEntries(graph.nodes.flatMap((n) => (n.parent ? [[n.id, n.parent]] : []))),
  };
}
