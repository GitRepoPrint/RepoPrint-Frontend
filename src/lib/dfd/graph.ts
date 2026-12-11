// Modelo do diagrama editável (canvas) e conversões entre as três representações:
//   DfdModel (dados da análise)  ->  Diagram (o que se grava)  <->  nós/ligações do React Flow.
import { MarkerType } from "@xyflow/react";
import type { Edge, Node } from "@xyflow/react";
import type { DfdEdge, DfdModel, DfdNodeKind } from "@/lib/api/types";
import { edgeKind } from "./declutter";
import type { EdgeKind, EdgeState } from "./declutter";

export const NODE_WIDTH = 170;
export const NODE_HEIGHT = 104;
export const GRID = 20;
/** Limites de zoom do canvas (usados pelo React Flow e pelos botões +/- da toolbar). */
// Baixo o bastante para caber um fluxo principal grande (dezenas de componentes) sem cortar nada
export const MIN_ZOOM = 0.15;
export const MAX_ZOOM = 1.5;
// A mesma cor das ligações da prévia do dashboard (.dfd-flow-link): o diagrama é um só nas duas vistas.
export const EDGE_COLOR = "#85859a";

// A pré-visualização do dashboard usa um viewBox de 1000x320; no canvas os nós têm 170px de largura,
// por isso as posições são esticadas para as ligações terem espaço para a legenda.
const SCALE_X = 1.5;
const SCALE_Y = 1.5;

export interface DiagramNode {
  id: string;
  title: string;
  subtitle: string;
  kind: DfdNodeKind;
  code: string;
  classification: string;
  findingIds: string[];
  position: { x: number; y: number };   // canto superior esquerdo
}

export interface Diagram {
  nodes: DiagramNode[];
  edges: DfdEdge[];
}

/** Dados guardados dentro de cada nó do React Flow. */
export type DfdFlowNodeData = Omit<DiagramNode, "id" | "position"> & Record<string, unknown>;
export type DfdFlowNode = Node<DfdFlowNodeData, "dfd">;
/** `state` não se guarda: é o realce da seleção, calculado ao desenhar (declutter.ts, markEdges). */
export type DfdFlowEdge = Edge<{ label: string; kind?: EdgeKind; bidirectional?: boolean; state?: EdgeState }, "flow">;

export const KIND_LABEL: Record<DfdNodeKind, string> = {
  external: "External Entity",
  process: "Process Node",
  store: "Data Store",
};

const CODE_PREFIX: Record<DfdNodeKind, string> = { external: "EN", process: "PR", store: "DS" };
const DEFAULT_TITLE: Record<DfdNodeKind, string> = { external: "New Entity", process: "New Process", store: "New Data Store" };
const DEFAULT_CLASSIFICATION: Record<DfdNodeKind, string> = {
  external: "External entry",
  process: "Internal service",
  store: "Internal storage",
};

export const snap = (value: number) => Math.round(value / GRID) * GRID;

const titleCase = (text: string) => text.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** "EXTERNAL ENTITY" -> "External Entity"; "PROCESS" -> "Process Node"; "SENSITIVE DATA" -> "Sensitive Data". */
function canvasSubtitle(kind: DfdNodeKind, subtitle: string) {
  const pretty = titleCase(subtitle);
  return pretty === "Process" ? KIND_LABEL.process : pretty;
}

/** Converte a análise no diagrama inicial (posições em coordenadas do canvas, alinhadas à grelha). */
export function diagramFromModel(model: DfdModel): Diagram {
  return {
    nodes: model.nodes.map((n) => ({
      id: n.id,
      title: n.title,
      subtitle: canvasSubtitle(n.kind, n.subtitle),
      kind: n.kind,
      code: n.code,
      classification: n.classification,
      findingIds: [...n.findingIds],
      position: {
        x: snap(n.x * SCALE_X - NODE_WIDTH / 2),
        y: snap(n.y * SCALE_Y - NODE_HEIGHT / 2),
      },
    })),
    edges: model.edges.map((e) => ({ ...e })),
  };
}

/** Código seguinte para um tipo de nó: continua a numeração global (EN-001, EN-002, PR-003, ...). */
export function nextCode(kind: DfdNodeKind, existing: { code: string }[]) {
  const highest = existing.reduce((max, item) => Math.max(max, Number(item.code.split("-")[1]) || 0), 0);
  return `${CODE_PREFIX[kind]}-${String(highest + 1).padStart(3, "0")}`;
}

export function createNode(kind: DfdNodeKind, position: { x: number; y: number }, existing: DfdFlowNode[]): DfdFlowNode {
  return {
    id: `node-${Date.now().toString(36)}-${existing.length}`,
    type: "dfd",
    position: { x: snap(position.x), y: snap(position.y) },
    selected: true,
    data: {
      title: DEFAULT_TITLE[kind],
      subtitle: KIND_LABEL[kind],
      kind,
      code: nextCode(kind, existing.map((n) => n.data)),
      classification: DEFAULT_CLASSIFICATION[kind],
      findingIds: [],
    },
  };
}

const ARROW = { type: MarkerType.ArrowClosed, color: EDGE_COLOR, width: 18, height: 18, markerUnits: "userSpaceOnUse" } as const;

export function toFlowEdge(edge: DfdEdge): DfdFlowEdge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: "flow",
    // Um diagrama guardado antes de haver tipos de ligação não os tem: deduz-se da legenda
    data: { label: edge.label, kind: edge.kind ?? edgeKind(edge.label), ...(edge.bidirectional ? { bidirectional: true } : {}) },
    // Em px (userSpaceOnUse): a seta não cresce quando a ligação engrossa ao ser realçada
    markerEnd: ARROW,
    ...(edge.bidirectional ? { markerStart: ARROW } : {}),
  };
}

const KIND_RANK: Record<DfdNodeKind, number> = { process: 0, store: 1, external: 2 };

/**
 * O componente principal: o que tem mais ligações (é por onde passa mais do fluxo). Num empate ganha um processo (é onde os dados
 * são tratados) e depois o que vem primeiro. É nele que o canvas abre e é ele que começa selecionado.
 */
export function mainNodeId(diagram: { nodes: { id: string; kind: DfdNodeKind }[]; edges: { source: string; target: string }[] }): string | undefined {
  const degree = new Map<string, number>();
  for (const e of diagram.edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  let best: { id: string; kind: DfdNodeKind } | undefined;
  for (const n of diagram.nodes) {
    if (!best) { best = n; continue; }
    const d = degree.get(n.id) ?? 0;
    const bd = degree.get(best.id) ?? 0;
    if (d > bd || (d === bd && KIND_RANK[n.kind] < KIND_RANK[best.kind])) best = n;
  }
  return best?.id;
}

/** Nós do React Flow; o componente principal (mainNodeId) começa selecionado, para o painel mostrar logo o que interessa. */
export function toFlowNodes(diagram: Diagram): DfdFlowNode[] {
  const main = mainNodeId(diagram);
  return diagram.nodes.map(({ id, position, ...data }) => ({
    id,
    type: "dfd",
    position,
    selected: id === main,
    data,
  }));
}

export const toFlowEdges = (diagram: Diagram): DfdFlowEdge[] => diagram.edges.map(toFlowEdge);

export function toDiagram(nodes: DfdFlowNode[], edges: DfdFlowEdge[]): Diagram {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      title: n.data.title,
      subtitle: n.data.subtitle,
      kind: n.data.kind,
      code: n.data.code,
      classification: n.data.classification,
      findingIds: [...n.data.findingIds],
      position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: (e.sourceHandle === "b" ? "b" : "r") as DfdEdge["sourceHandle"],
      targetHandle: (e.targetHandle === "t" ? "t" : "l") as DfdEdge["targetHandle"],
      label: e.data?.label ?? "",
      ...(e.data?.kind === "dependency" ? { kind: "dependency" as const } : {}),
      ...(e.data?.bidirectional ? { bidirectional: true } : {}),
    })),
  };
}

/** Texto comparável: serve para saber se há alterações por guardar (ignora a seleção). */
export const serializeDiagram = (diagram: Diagram) => JSON.stringify(diagram);
