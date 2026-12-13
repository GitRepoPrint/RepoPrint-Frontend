"use client";

import { Handle, Position } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import { createContext, memo, useContext } from "react";
import { badgePosition, NodeShape } from "@/components/dfd/dfd-scene";
import type { NodeRiskSummary } from "@/components/dfd/dfd-scene";
import type { DfdNodeKind } from "@/lib/api/types";
import { KIND_LABEL, NODE_HEIGHT, NODE_WIDTH } from "@/lib/dfd/graph";
import type { DfdFlowNode } from "@/lib/dfd/graph";

/** O risco de cada nó (a severidade mais alta e quantos findings tem), calculado uma vez no canvas e lido por cada nó. */
export const NodeRiskContext = createContext<Record<string, NodeRiskSummary>>({});

// O nó usa as formas da prévia do dashboard (NodeShape), um pouco maiores: o mesmo diagrama nas duas vistas.
const SCALE = 1.15;
/** Meia largura e meia altura de cada forma, nas unidades da prévia (ver NodeShape). */
const HALF: Record<DfdNodeKind, { w: number; h: number }> = { external: { w: 66, h: 27 }, process: { w: 43, h: 43 }, store: { w: 73, h: 35 } };
const SHORT_KIND: Record<DfdNodeKind, string> = { external: "EXTERNAL ENTITY", process: "PROCESS", store: "DATA STORE" };
const VIEW_BOX = `${-NODE_WIDTH / 2 / SCALE} ${-NODE_HEIGHT / 2 / SCALE} ${NODE_WIDTH / SCALE} ${NODE_HEIGHT / SCALE}`;

// Os pontos de ligação só aparecem ao passar por cima ou com o nó selecionado: no resto do tempo são ruído.
const PORT =
  "size-2.5! rounded-full! border-2! border-primary! bg-background! opacity-0 transition-opacity group-hover:opacity-100 group-[.is-selected]:opacity-100";

/** Legenda por baixo do nome, em maiúsculas como na prévia ("Process Node" do canvas passa a "PROCESS"). */
const typeLine = (kind: DfdNodeKind, subtitle: string) => (subtitle === KIND_LABEL[kind] ? SHORT_KIND[kind] : subtitle.toUpperCase());

/** Nó do canvas: a forma e as cores da prévia (dfd-scene.tsx), o comportamento (arrastar, ligar) do React Flow. */
export const DfdNode = memo(function DfdNode({ id, data, selected }: NodeProps<DfdFlowNode>) {
  const { severity, count } = useContext(NodeRiskContext)[id] ?? { severity: null, count: 0 };
  const half = HALF[data.kind];
  // Os pontos ficam na borda da forma, e não na da caixa do nó (um círculo é mais estreito do que a caixa)
  const insetX = NODE_WIDTH / 2 - half.w * SCALE;
  const insetY = NODE_HEIGHT / 2 - half.h * SCALE;
  const shape = { kind: data.kind, title: data.title, subtitle: typeLine(data.kind, data.subtitle), x: 0, y: 0 };
  const badge = badgePosition(shape);

  return (
    <div className={`group relative ${selected ? "is-selected" : ""}`} style={{ width: NODE_WIDTH, height: NODE_HEIGHT }} title={`${data.title} (${data.code})`}>
      <svg width={NODE_WIDTH} height={NODE_HEIGHT} viewBox={VIEW_BOX} className="overflow-visible" aria-hidden="true">
        <g className={`dfd-node dfd-node-${data.kind} risk-${severity ?? "none"}${selected ? " selected" : ""}`}>
          <NodeShape node={shape} />
          {count > 0 && (
            <g className="dfd-node-badge">
              <circle cx={badge.x} cy={badge.y} r="11" />
              <text x={badge.x} y={badge.y + 4} textAnchor="middle">{count}</text>
            </g>
          )}
        </g>
      </svg>
      <span className="sr-only">{`${data.title}, ${SHORT_KIND[data.kind].toLowerCase()}, ${count ? `${count} ${count === 1 ? "finding" : "findings"}` : "no findings"}`}</span>
      <Handle id="l" type="target" position={Position.Left} className={PORT} style={{ left: insetX }} />
      <Handle id="t" type="target" position={Position.Top} className={PORT} style={{ top: insetY }} />
      <Handle id="r" type="source" position={Position.Right} className={PORT} style={{ right: insetX }} />
      <Handle id="b" type="source" position={Position.Bottom} className={PORT} style={{ bottom: insetY }} />
    </div>
  );
});
