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

/**
 * As bases de dados onde ficam os dados do sinal: as que a rota usa, se se souber; senão, as que o processo usa.
 * Se o DFD conhece rotas do processo mas não esta (ou não lhe sabe os recursos), vale o processo: perder a prova seria
 * esconder a ameaça.
 */
function storesOf(signal: Signal, graph: DfdGraph, flows: Flows): string[] {
  const isDatabase = (id: string) => {
    const node = flows.nodes.get(id);
    return node?.kind === "data_store" && !node.tags?.includes("queue") && node.technology !== "file-storage";
  };
  const routes = Array.isArray(graph.extra?.flows) ? (graph.extra.flows as { process?: string; route?: string; resources?: { id: string }[] }[]) : [];
  if (signal.route) {
    // Se o DFD sabe o que a rota usa, vale isso, mesmo que não seja nenhuma base de dados (só uma fila, por exemplo)
    const known = routes.filter((r) => r.process === signal.process && r.route === signal.route).flatMap((r) => (r.resources ?? []).map((x) => x.id));
    if (known.length) return [...new Set(known.filter(isDatabase))];
  }
  return [...new Set(flows.store.filter((e) => e.source === signal.process).map((e) => e.target).filter(isDatabase))];
}

/** Os pedidos dos utilizadores ao processo: um por cliente, de preferência o "HTTP requests" (um processo pode ter também "submits form"). */
function userRequests(process: string | undefined, flows: Flows): string[] {
  const byClient = new Map<string, string>();
  for (const e of flows.user.filter((x) => x.target === process)) {
    if (!byClient.has(e.source) || e.label === "HTTP requests") byClient.set(e.source, e.id);
  }
  return [...byClient.values()];
}

/** Os elementos do DFD onde a ameaça de um sinal fica (ainda por filtrar pelo hotspot da carta). */
function elementsFor({ place }: Detection, signal: Signal, graph: DfdGraph, flows: Flows): string[] {
  switch (place) {
    case "element":
      return signal.element ? [signal.element] : [];
    case "process":
      return signal.process ? [signal.process] : [];
    case "store":
      return storesOf(signal, graph, flows);
    case "store-flow": {
      const stores = new Set(storesOf(signal, graph, flows));
      return flows.store.filter((e) => e.source === signal.process && stores.has(e.target)).map((e) => e.id);
    }
    case "user":
      return userRequests(signal.process, flows);
  }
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
    // as duas pontas do fluxo, como no STRIDE: uma carta do utilizador também se vê no "User / Client"
    node_ids: edge ? [edge.source, edge.target] : [element],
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
    // A ameaça fica sempre num elemento do hotspot da carta: é o que a carta diz que se deve olhar
    const hotspot = new Set(hotspotElements(card.hotspot, flows));
    if (hotspot.size === 0) {
      notApplicable.push(card.id);
      continue;
    }
    const found: LinddunThreat[] = [];
    for (const rule of DETECTIONS.filter((r) => r.card === card.id)) {
      const byElement = new Map<string, LinddunEvidence[]>();
      for (const signal of signals.filter((s) => rule.signals.includes(s.kind))) {
        for (const element of elementsFor(rule, signal, graph, flows).filter((e) => hotspot.has(e))) byElement.set(element, [...(byElement.get(element) ?? []), signal.evidence]);
      }
      for (const [element, evidence] of byElement) found.push(threat(card, element, distinct(evidence), flows));
    }
    if (found.length) {
      threats.push(...found);
      continue;
    }
    // Um sinal de deteção que não coube no hotspot (por exemplo, uma rota que só escreve, numa carta de leitura) não se
    // perde: fica como pista, para quem rever a carta
    const rules = [...HINTS, ...DETECTIONS].filter((h) => h.card === card.id);
    const matched = signals.filter((s) => rules.some((h) => h.signals.includes(s.kind)));
    const hints = distinct(matched.map((s) => s.evidence));
    // o processo do sinal; sem ele, o nó onde está (um depósito só de acrescentar, por exemplo)
    const nodeIds = [...new Set(matched.map((s) => s.process ?? (s.element && graph.nodes.some((n) => n.id === s.element) ? s.element : undefined)).filter((id): id is string => Boolean(id)))];
    review.push({ card, hints, node_ids: nodeIds });
  }

  const byCategory = Object.fromEntries(LINDDUN_CATEGORIES.map((c) => [c, threats.filter((t) => t.category === c).length])) as Record<LinddunCategory, number>;
  return {
    repository: `${graph.repository.owner}/${graph.repository.repo}`,
    analyzed_at: now.toISOString(),
    catalog_version: catalog.version,
    scope: graph.level === "detail" ? "code" : "configuration",
    summary: { total_findings: threats.length, to_review: review.filter((r) => r.hints.length > 0).length, not_applicable: notApplicable.length, by_category: byCategory },
    threats,
    review,
    not_applicable: notApplicable,
    parents: Object.fromEntries(graph.nodes.flatMap((n) => (n.parent ? [[n.id, n.parent]] : []))),
  };
}
