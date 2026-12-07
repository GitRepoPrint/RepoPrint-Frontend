"use client";

import "@xyflow/react/dist/base.css";
import { Background, BackgroundVariant, MiniMap, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow } from "@xyflow/react";
import type { Connection } from "@xyflow/react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import type { DragEvent, ReactNode } from "react";
import { useToast } from "@/components/ui/toast";
import { loadDiagram, saveDiagram } from "@/lib/api/diagram";
import { repoSlug } from "@/lib/api/repositories";
import type { DfdNodeKind, RepositoryAnalysis } from "@/lib/api/types";
import { refreshLinddunFindings } from "@/linddun";
import type { LinddunReport } from "@/linddun";
import { refreshStrideFindings } from "@/stride";
import type { StrideReport } from "@/stride";
import { markEdges } from "@/lib/dfd/declutter";
import { buildDiagramSvg } from "@/lib/dfd/export-svg";
import {
  GRID, MAX_ZOOM, MIN_ZOOM, NODE_HEIGHT, NODE_WIDTH, createNode, diagramFromModel, serializeDiagram, toDiagram, toFlowEdge, toFlowEdges, toFlowNodes,
} from "@/lib/dfd/graph";
import { downloadFile, fileBaseName } from "@/lib/download";
import { diagramKey, useSavedAnalysis } from "@/lib/saved-analysis";
import type { DfdFlowEdge, DfdFlowNode } from "@/lib/dfd/graph";
import { autoLayout } from "@/lib/dfd/layout";
import { CanvasToolbar } from "./canvas-toolbar";
import { DfdNode } from "./dfd-node";
import { FlowEdge } from "./flow-edge";
import { Inspector } from "./inspector";
import { Toolbox } from "./toolbox";

// Definidos fora do componente: se mudassem a cada render, o React Flow recriava todos os nós.
const nodeTypes = { dfd: DfdNode };
const edgeTypes = { flow: FlowEdge };
const FIT = { padding: 0.12, maxZoom: 1, duration: 200 } as const;
const NODE_KINDS: DfdNodeKind[] = ["external", "process", "store"];

// Cores do fundo em pontos e do minimap, por tema (variáveis CSS que o React Flow lê).
const THEME_VARS = [
  "[--xy-background-pattern-color:#363948]",
  "[.theme-light_&]:[--xy-background-pattern-color:#d0d4e4]",
  "[--xy-minimap-background-color:#1b1e29]",
  "[.theme-light_&]:[--xy-minimap-background-color:#ffffff]",
  "[--xy-attribution-background-color:transparent]",
  "[--xy-minimap-mask-background-color:#10141ccc]",
  "[.theme-light_&]:[--xy-minimap-mask-background-color:#f6f7fccc]",
].join(" ");

type CanvasViewProps = {
  analysis: RepositoryAnalysis;
  branch: string;
  /** O diagrama é o inferido do repositório (e não o de demonstração). */
  live: boolean;
  /** Os controlos do que se vê (FocusBar), entre a barra de ferramentas e a área de desenho. */
  topSlot?: ReactNode;
  /** Ignora o diagrama guardado e desenha o da análise (o utilizador acabou de mudar o que se vê). */
  fresh?: boolean;
  /** A análise STRIDE atual: num diagrama guardado, substitui as ameaças de quando se guardou. */
  strideReport?: StrideReport | null;
  /** A análise LINDDUN atual: num diagrama guardado, substitui as ameaças de quando se guardou. */
  linddunReport?: LinddunReport | null;
};

export function CanvasView(props: CanvasViewProps) {
  // O Provider deixa a barra de ferramentas (fora do <ReactFlow>) usar zoom e viewport.
  return (
    <ReactFlowProvider>
      <CanvasWorkspace {...props} />
    </ReactFlowProvider>
  );
}

function CanvasWorkspace({ analysis, branch, live, topSlot, fresh = false, strideReport, linddunReport }: CanvasViewProps) {
  const router = useRouter();
  const { notify } = useToast();
  const { resolvedTheme } = useTheme();
  const { screenToFlowPosition, fitView } = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);
  // Numa análise guardada o diagrama editado guarda-se à parte (ver diagramKey) e "voltar" é para a cópia guardada
  const saved = useSavedAnalysis();
  const storageKey = diagramKey(analysis.repository, saved);

  // Este componente só corre no browser (ver canvas-loader.tsx), por isso o diagrama guardado no localStorage
  // pode ser lido logo no estado inicial; se não houver nenhum, usa o da análise.
  // useNodesState/useEdgesState só usam o valor inicial na primeira vez; depois o estado é do React Flow.
  const [initial] = useState(() => {
    const saved = fresh ? null : loadDiagram(analysis.repository, live);
    if (!saved) return diagramFromModel(analysis.dfd);
    const withStride = strideReport ? refreshStrideFindings(saved, strideReport, analysis.findings) : saved;
    return linddunReport ? refreshLinddunFindings(withStride, linddunReport, analysis.findings) : withStride;
  });
  const [nodes, setNodes, onNodesChange] = useNodesState<DfdFlowNode>(useMemo(() => toFlowNodes(initial), [initial]));
  const [edges, setEdges, onEdgesChange] = useEdgesState<DfdFlowEdge>(useMemo(() => toFlowEdges(initial), [initial]));
  const [savedSerial, setSavedSerial] = useState(() => serializeDiagram(initial));

  const diagram = useMemo(() => toDiagram(nodes, edges), [nodes, edges]);
  const dirty = serializeDiagram(diagram) !== savedSerial;
  const selectedNode = nodes.find((n) => n.selected);
  // O que não toca no que está selecionado esmaece; sem seleção, tudo normal. É só o desenho: o que se guarda continua a ser `edges`.
  const shownEdges = useMemo(
    () => markEdges(edges, new Set(nodes.filter((n) => n.selected).map((n) => n.id)), new Set(edges.filter((e) => e.selected).map((e) => e.id))).map(({ state, ...edge }) => ({ ...edge, data: { ...edge.data!, state } })),
    [edges, nodes],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target || connection.source === connection.target) return;
      const sourceHandle = connection.sourceHandle === "b" ? "b" : "r";
      const targetHandle = connection.targetHandle === "t" ? "t" : "l";
      const id = `e-${connection.source}-${sourceHandle}-${connection.target}-${targetHandle}`;
      const edge = toFlowEdge({ id, source: connection.source, target: connection.target, sourceHandle, targetHandle, label: "DATA FLOW" });
      setEdges((current) => (current.some((e) => e.id === id) ? current : [...current, edge]));
    },
    [setEdges],
  );

  const place = useCallback(
    (kind: DfdNodeKind, center: { x: number; y: number }) => {
      const node = createNode(kind, { x: center.x - NODE_WIDTH / 2, y: center.y - NODE_HEIGHT / 2 }, nodes);
      setNodes((current) => [...current.map((n) => ({ ...n, selected: false })), node]);
    },
    [nodes, setNodes],
  );

  // Clicar num item da toolbox: coloca o nó no centro da zona visível (deslocado para não empilhar).
  function addNode(kind: DfdNodeKind) {
    const rect = canvasRef.current?.getBoundingClientRect();
    const center = rect ? screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }) : { x: 0, y: 0 };
    const offset = (nodes.length % 3) * GRID * 2;
    place(kind, { x: center.x + offset, y: center.y + offset });
    notify("Component added to canvas.");
  }

  function onDragOver(event: DragEvent) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    const kind = event.dataTransfer.getData("node-kind") as DfdNodeKind;
    if (!NODE_KINDS.includes(kind)) return;
    place(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
  }

  function layout() {
    const laidOut = autoLayout(diagram);
    const positions = new Map(laidOut.nodes.map((n) => [n.id, n.position]));
    setNodes((current) => current.map((n) => ({ ...n, position: positions.get(n.id) ?? n.position })));
    // As ligações também mudam de lado (ex.: baixo/cima em vez de direita/esquerda) para acompanhar as novas posições.
    setEdges(laidOut.edges.map(toFlowEdge));
    requestAnimationFrame(() => fitView(FIT));
    notify("Layout updated.");
  }

  function save() {
    if (saveDiagram(storageKey, diagram, live)) {
      setSavedSerial(serializeDiagram(diagram));
      notify("Diagram saved locally.");
    } else {
      notify("Could not save the diagram in this browser.");
    }
  }

  function exportSvg() {
    const svg = buildDiagramSvg(analysis.repository, diagram, resolvedTheme === "light" ? "light" : "dark");
    downloadFile(new Blob([svg], { type: "image/svg+xml" }), `${fileBaseName(analysis.repository)}-dfd.svg`);
    notify("SVG diagram exported.");
  }

  return (
    <div className="canvas-app h-[calc(100vh-var(--nav-h))]!">
      <CanvasToolbar
        repository={analysis.repository}
        branch={branch}
        dirty={dirty}
        saved={saved !== null}
        onBack={() => router.push(saved ? saved.base : `/repositories/${repoSlug(analysis.repository)}`)}
        onLayout={layout}
        onSave={save}
        onExport={exportSvg}
      />
      {topSlot}
      <div className="workspace">
        <Toolbox onAdd={addNode} onConnectorHint={() => notify("Drag from a node's port to another node to connect them.")} />
        <div className="diagram-canvas bg-none!" ref={canvasRef}>
          <div className="absolute inset-0">
            <ReactFlow
              className={THEME_VARS}
              nodes={nodes}
              edges={shownEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              isValidConnection={(c) => c.source !== c.target}
              onDrop={onDrop}
              onDragOver={onDragOver}
              snapToGrid
              snapGrid={[GRID, GRID]}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              fitView
              fitViewOptions={FIT}
              deleteKeyCode={["Backspace", "Delete"]}
              connectionLineStyle={{ stroke: "#a893ff", strokeWidth: 2 }}
              attributionPosition="top-right"
            >
              <Background variant={BackgroundVariant.Dots} gap={GRID} size={1} bgColor="transparent" />
              <MiniMap
                pannable
                zoomable
                nodeColor="#584d80"
                nodeStrokeColor="#a18be3"
                nodeStrokeWidth={2}
                style={{ width: 125, height: 80 }}
                className="rounded-md! border! border-[#434656]! [.theme-light_&]:border-[#d8d9e5]!"
              />
            </ReactFlow>
          </div>
          <div className="canvas-watermark pointer-events-none z-5">{analysis.repository} <span>/</span> DFD v1.0</div>
          <div className="canvas-bottom-left pointer-events-none z-5"><span className="sr-only">Grid:</span> Dot grid <span>·</span> Snap to grid on <span>·</span> Dashed lines are code dependencies</div>
        </div>
        <Inspector node={selectedNode} findings={analysis.findings} />
      </div>
    </div>
  );
}
