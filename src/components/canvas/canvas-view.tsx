"use client";

import "@xyflow/react/dist/base.css";
import { Background, BackgroundVariant, MiniMap, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow } from "@xyflow/react";
import type { Connection } from "@xyflow/react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { DragEvent, ReactNode } from "react";
import { useToast } from "@/components/ui/toast";
import { SavedBanner } from "@/components/history/saved-banner";
import { RiskKey } from "@/components/dfd/risk-key";
import { Icon } from "@/components/ui/icon";
import { TooltipProvider } from "@/components/ui/tooltip";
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
import { readableViewport } from "@/lib/dfd/viewport";
import { mainNodeId } from "@/lib/dfd/graph";
import { prioritize } from "@/lib/findings";
import { CanvasControls } from "./canvas-controls";
import { CanvasToolbar } from "./canvas-toolbar";
import { DfdNode, NodeRiskContext } from "./dfd-node";
import { FlowEdge } from "./flow-edge";
import { Inspector } from "./inspector";
import { NodePalette } from "./node-palette";

// Definidos fora do componente: se mudassem a cada render, o React Flow recriava todos os nós.
const nodeTypes = { dfd: DfdNode };
const edgeTypes = { flow: FlowEdge };
const NODE_KINDS: DfdNodeKind[] = ["external", "process", "store"];


type CanvasViewProps = {
  analysis: RepositoryAnalysis;
  branch: string;
  /** O diagrama é o inferido do repositório (e não o de demonstração). */
  live: boolean;
  /** Os controlos do que se vê (FocusBar), na barra de cima. */
  viewControls?: ReactNode;
  /**
   * Muda quando muda o que se vê (o foco). O React Flow só lê os nós iniciais uma vez: com outro valor, o diagrama volta a ser o da
   * análise sem desmontar a página (desmontar fechava os popovers da barra de cima a cada clique).
   */
  viewKey?: string;
  /** Ignora o diagrama guardado e desenha o da análise (o utilizador acabou de mudar o que se vê). */
  fresh?: boolean;
  /** A análise STRIDE atual: num diagrama guardado, substitui as ameaças de quando se guardou. */
  strideReport?: StrideReport | null;
  /** A análise LINDDUN atual: num diagrama guardado, substitui as ameaças de quando se guardou. */
  linddunReport?: LinddunReport | null;
};

export function CanvasView(props: CanvasViewProps) {
  // O Provider deixa os controlos (fora do <ReactFlow>) usar zoom e viewport.
  return (
    <ReactFlowProvider>
      <TooltipProvider delayDuration={300}>
        <CanvasWorkspace {...props} />
      </TooltipProvider>
    </ReactFlowProvider>
  );
}

function CanvasWorkspace({ analysis, branch, live, viewControls, viewKey, fresh = false, strideReport, linddunReport }: CanvasViewProps) {
  const router = useRouter();
  const { notify } = useToast();
  const { resolvedTheme } = useTheme();
  const { screenToFlowPosition, getNodes, getEdges, setViewport } = useReactFlow<DfdFlowNode, DfdFlowEdge>();
  const canvasRef = useRef<HTMLDivElement>(null);
  // Enquadra o diagrama sem descer abaixo de um zoom legível (ver lib/dfd/viewport.ts). Lê os nós do React Flow (e não do estado
  // deste render), porque também se chama logo depois de os trocar.
  const frame = useCallback(
    (duration = 200) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      // Centra no componente selecionado (ao abrir, o principal: ver toFlowNodes); sem seleção, no principal
      const current = getNodes();
      const main = mainNodeId({ nodes: current.map((n) => ({ id: n.id, kind: n.data.kind })), edges: getEdges() });
      const focus = (current.find((n) => n.selected) ?? current.find((n) => n.id === main))?.position;
      setViewport(readableViewport(current.map((n) => n.position), rect.width, rect.height, focus), { duration });
    },
    [getNodes, getEdges, setViewport],
  );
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
  // O painel segue a seleção (abre ao selecionar, fecha sem seleção), a não ser que o utilizador o tenha aberto ou fechado à mão
  // para a seleção atual; ao mudar de seleção volta a seguir. Assim não é preciso um efeito a sincronizar dois estados.
  const selectedId = selectedNode?.id;
  const [panelChoice, setPanelChoice] = useState<{ for: string | undefined; open: boolean } | null>(null);
  const panelOpen = panelChoice && panelChoice.for === selectedId ? panelChoice.open : selectedId !== undefined;
  const togglePanel = () => setPanelChoice({ for: selectedId, open: !panelOpen });
  // O que não toca no que está selecionado esmaece; sem seleção, tudo normal. É só o desenho: o que se guarda continua a ser `edges`.
  const shownEdges = useMemo(
    () => markEdges(edges, new Set(nodes.filter((n) => n.selected).map((n) => n.id)), new Set(edges.filter((e) => e.selected).map((e) => e.id))).map(({ state, ...edge }) => ({ ...edge, data: { ...edge.data!, state } })),
    [edges, nodes],
  );

  // O risco de cada nó (para o contorno e o número), pelos findings que tem. Só muda quando mudam os nós ou os findings, e não
  // a cada movimento de um arrasto.
  const findingsKey = nodes.map((n) => `${n.id}:${n.data.findingIds.join(",")}`).join("|");
  const risk = useMemo(() => {
    const byId = new Map(analysis.findings.map((f) => [f.id, f]));
    return Object.fromEntries(
      nodes.map((n) => {
        const found = n.data.findingIds.flatMap((id) => byId.get(id) ?? []);
        return [n.id, { severity: prioritize(found)[0]?.severity ?? null, count: found.length }];
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- findingsKey resume os nós que contam
  }, [findingsKey, analysis.findings]);

  // O que se vê mudou (ver viewKey): volta ao diagrama da análise, que é o que o utilizador pediu para ver
  const shownKey = useRef(viewKey);
  useEffect(() => {
    if (shownKey.current === viewKey) return;
    shownKey.current = viewKey;
    const next = diagramFromModel(analysis.dfd);
    setNodes(toFlowNodes(next));
    setEdges(toFlowEdges(next));
    setSavedSerial(serializeDiagram(next));
    requestAnimationFrame(() => frame());
  }, [viewKey, analysis.dfd, setNodes, setEdges, frame]);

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
    requestAnimationFrame(() => frame());
  }

  function save() {
    if (saveDiagram(storageKey, diagram, live)) {
      setSavedSerial(serializeDiagram(diagram));
      notify("Diagram saved locally.");
    } else {
      notify("Could not save the diagram in this browser.");
    }
  }

  // Ctrl+S / Cmd+S guarda, como em qualquer editor (e não abre o "guardar página" do browser)
  const onSaveShortcut = useEffectEvent(() => save());
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        onSaveShortcut();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function exportSvg() {
    const svg = buildDiagramSvg(analysis.repository, diagram, resolvedTheme === "light" ? "light" : "dark");
    downloadFile(new Blob([svg], { type: "image/svg+xml" }), `${fileBaseName(analysis.repository)}-dfd.svg`);
    notify("SVG diagram exported.");
  }

  // Um editor de página inteira: a barra de cima e a dos separadores, o canvas com a barra de estado por baixo e o painel do
  // componente à direita (aparece com uma seleção e pode abrir-se e fechar-se à mão). O aspeto vem das peças da aplicação.
  return (
    <div className="canvas-app flex h-[calc(100vh-var(--nav-h))]! flex-col overflow-hidden">
      {saved && <div className="canvas-bar px-5 py-3"><SavedBanner saved={saved} /></div>}
      <CanvasToolbar
        repository={analysis.repository}
        branch={branch}
        dirty={dirty}
        onBack={() => router.push(saved ? saved.base : `/repositories/${repoSlug(analysis.repository)}`)}
        onSave={save}
        onExport={exportSvg}
      />
      {viewControls}
      <div className="flex min-h-0 flex-1">
        <section className="flex min-w-0 flex-1 flex-col" aria-label="Data flow diagram">
          <div className="canvas-surface relative min-h-0 flex-1" ref={canvasRef}>
            <NodeRiskContext.Provider value={risk}>
              <ReactFlow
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
                onInit={() => frame(0)}
                deleteKeyCode={["Backspace", "Delete"]}
                connectionLineStyle={{ stroke: "var(--c-accent)", strokeWidth: 2 }}
                attributionPosition="bottom-left"
              >
                <Background variant={BackgroundVariant.Dots} gap={18} size={1} bgColor="transparent" />
                <MiniMap
                  pannable
                  zoomable
                  position="bottom-right"
                  style={{ width: 150, height: 96 }}
                  nodeColor="var(--c-surface-2)"
                  nodeStrokeColor="var(--c-border-strong)"
                  nodeStrokeWidth={2}
                  bgColor="var(--c-surface)"
                  maskColor="color-mix(in srgb, var(--c-lens) 70%, transparent)"
                  className="overflow-hidden rounded-[9px] border border-border"
                  ariaLabel="Minimap"
                />
              </ReactFlow>
            </NodeRiskContext.Provider>
            {/* O contentor posiciona; a barra lá dentro fica com o aspeto da da prévia (que no .app-shell é estática) */}
            <div className="absolute top-3 left-3 z-5">
              <NodePalette onAdd={addNode} />
            </div>
            <div className="absolute top-3 right-3 z-5">
              <div className="dfd-preview-toolbar">
                <button type="button" className="dfd-reset-button inline-flex! items-center gap-1.5" aria-pressed={panelOpen} onClick={togglePanel}>
                  <Icon name="info" size={15} /> {panelOpen ? "Hide details" : "Show details"}
                </button>
              </div>
            </div>
          </div>
          <div className="canvas-status flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2">
            <RiskKey>
              <li>Dashed lines are code dependencies</li>
            </RiskKey>
            <CanvasControls onFit={() => frame()} onLayout={layout} />
          </div>
        </section>
        {panelOpen && (
          <Inspector
            node={selectedNode}
            findings={analysis.findings}
            details={selectedNode ? analysis.dfd.nodes.find((n) => n.id === selectedNode.id) : undefined}
            repository={analysis.repository}
            onClose={togglePanel}
            className="w-[360px] shrink-0 overflow-y-auto"
          />
        )}
      </div>
    </div>
  );
}
