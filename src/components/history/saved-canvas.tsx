"use client";

import "@xyflow/react/dist/base.css";
import { Background, BackgroundVariant, MiniMap, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState } from "@xyflow/react";
import { useMemo } from "react";
import { DfdNode } from "@/components/canvas/dfd-node";
import { FlowEdge } from "@/components/canvas/flow-edge";
import { Inspector } from "@/components/canvas/inspector";
import { FIT, THEME_VARS } from "@/components/canvas/theme-vars";
import type { DfdModel } from "@/lib/api/types";
import { diagramFromModel, GRID, MAX_ZOOM, MIN_ZOOM, toFlowEdges, toFlowNodes } from "@/lib/dfd/graph";
import type { DfdFlowEdge, DfdFlowNode } from "@/lib/dfd/graph";

// Definidos fora do componente: se mudassem a cada render, o React Flow recriava todos os nós.
const nodeTypes = { dfd: DfdNode };
const edgeTypes = { flow: FlowEdge };
const NO_FINDINGS: never[] = [];

type SavedCanvasProps = { model: DfdModel; repository: string };

/**
 * O diagrama completo de uma análise guardada: o mesmo desenho da página do diagrama (mesmos nós, ligações, zoom, minimapa e painel de
 * propriedades), só que de leitura. Não se arrastam nós, não se criam nem apagam ligações e nada se guarda: é uma cópia.
 */
export default function SavedCanvas(props: SavedCanvasProps) {
  return (
    <ReactFlowProvider>
      <Workspace {...props} />
    </ReactFlowProvider>
  );
}

function Workspace({ model, repository }: SavedCanvasProps) {
  const initial = useMemo(() => diagramFromModel(model), [model]);
  const [nodes, , onNodesChange] = useNodesState<DfdFlowNode>(useMemo(() => toFlowNodes(initial), [initial]));
  const [edges, , onEdgesChange] = useEdgesState<DfdFlowEdge>(useMemo(() => toFlowEdges(initial), [initial]));
  const selectedNode = nodes.find((n) => n.selected);

  return (
    // As regras do canvas não estão em @layer, por isso os utilitários que as contrariam levam "!" (sem caixa de ferramentas: só há o desenho e o painel)
    <div className="canvas-app h-[78vh]! min-h-[520px]! rounded-xl border border-border" data-slot="saved-canvas">
      <div className="workspace grid-cols-[minmax(0,1fr)_320px]!">
        <div className="diagram-canvas bg-none!">
          <div className="absolute inset-0">
            <ReactFlow
              className={THEME_VARS}
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              nodesDraggable={false}
              nodesConnectable={false}
              edgesReconnectable={false}
              deleteKeyCode={null}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              snapToGrid
              snapGrid={[GRID, GRID]}
              fitView
              fitViewOptions={FIT}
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
          <div className="canvas-watermark pointer-events-none z-5">{repository} <span>/</span> Saved diagram <span>·</span> read only</div>
        </div>
        <Inspector node={selectedNode} findings={NO_FINDINGS} />
      </div>
    </div>
  );
}
