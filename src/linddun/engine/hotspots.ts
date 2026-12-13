// EXTRA RepoPrint: onde estão, num DFD, os hotspots que as cartas oficiais definem (páginas "Hotspots" do baralho).
// O DFD diz por onde passam dados, não se são pessoais: os hotspots "personal data" ficam iguais aos outros, e é a
// evidência (signals.ts) que diz se há dados pessoais.
import type { DfdGraph, GraphEdge, GraphNode } from "@/lib/dfd/schema";
import type { Hotspot } from "./types";

// Dependências entre pastas ou serviços: não são dados a passar.
const NOT_A_FLOW = new Set(["imports", "depends on"]);

export interface Flows {
  nodes: Map<string, GraphNode>;
  /** Pedidos do utilizador ao sistema. Quem inicia é o utilizador; a resposta volta pela mesma ligação. */
  user: GraphEdge[];
  /** Ligações entre o sistema e terceiros (não o utilizador). */
  thirdParty: GraphEdge[];
  /** Ligações a bases de dados, filas e ficheiros. */
  store: GraphEdge[];
  all: GraphEdge[];
}

const isUser = (n: GraphNode | undefined) => n?.kind === "external_entity" && Boolean(n.tags?.includes("client"));

export function flowsOf(graph: DfdGraph): Flows {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const all = graph.edges.filter((e) => !NOT_A_FLOW.has(e.label.toLowerCase()));
  const ends = (e: GraphEdge) => [nodes.get(e.source), nodes.get(e.target)];
  return {
    nodes,
    all,
    user: all.filter((e) => isUser(nodes.get(e.source)) && nodes.get(e.target)?.kind === "process"),
    thirdParty: all.filter((e) => ends(e).some((n) => n?.kind === "external_entity" && !isUser(n)) && ends(e).some((n) => n?.kind === "process")),
    store: all.filter((e) => ends(e).some((n) => n?.kind === "data_store")),
  };
}

const can = (edge: GraphEdge, operation: "read" | "write") => {
  const known = (edge.operations ?? []).filter((o) => o === "read" || o === "write");
  return known.length === 0 || known.includes(operation); // sem saber, pode ser qualquer uma
};

/** Os ids dos elementos do DFD que são este hotspot. Vazio: a carta não se aplica a este sistema. */
export function hotspotElements(hotspot: Hotspot, flows: Flows): string[] {
  const ids = (edges: GraphEdge[]) => edges.map((e) => e.id);
  switch (hotspot) {
    case "Inbound user":
    case "Inbound user with personal data":
    case "Outbound user":
    case "In/outbound user":
      return ids(flows.user);
    case "Inbound personal data":
      return ids([...flows.user, ...flows.thirdParty.filter((e) => flows.nodes.get(e.target)?.kind === "process")]);
    case "Outbound flows":
    case "In/outbound flows":
    case "Outbound personal data":
      return ids([...flows.user, ...flows.thirdParty]);
    case "Processing":
      return [...new Set(flows.all.map((e) => e.source))].filter((id) => flows.nodes.get(id)?.kind === "process");
    case "Processing personal data": // "processes incoming personal data and shares this with external entities"
      return [...new Set([...flows.user, ...flows.thirdParty].flatMap((e) => [e.source, e.target]))].filter((id) => flows.nodes.get(id)?.kind === "process");
    case "Storage":
      return [...flows.nodes.values()].filter((n) => n.kind === "data_store").map((n) => n.id);
    case "Storing":
      return ids(flows.store.filter((e) => can(e, "write")));
    case "Retrieving":
      return ids(flows.store.filter((e) => can(e, "read")));
    case "Storing/retrieving":
      return ids(flows.store);
  }
}
