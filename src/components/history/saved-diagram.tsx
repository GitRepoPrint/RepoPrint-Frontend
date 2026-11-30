"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { FocusBar } from "@/components/dfd/focus-bar";
import { useDfdFocus } from "@/hooks/use-dfd-focus";
import type { DfdGraph } from "@/lib/dfd/schema";
import { graphToDfdModel } from "@/lib/dfd/to-model";

// O React Flow mede os nós no DOM antes de os mostrar, por isso só se desenha no navegador (como na página do diagrama).
const SavedCanvas = dynamic(() => import("./saved-canvas"), {
  ssr: false,
  loading: () => <div className="canvas-app h-[78vh]! min-h-[520px]! rounded-xl border border-border" aria-busy="true" />,
});

/**
 * O diagrama inteiro tal como estava quando se guardou, com os mesmos controlos da página do diagrama (fluxo principal, escolher
 * componentes, diagrama inteiro, filtros e níveis de pastas). Não é a prévia curta do dashboard.
 */
export function SavedDiagram({ graph, repository }: { graph: DfdGraph; repository: string }) {
  const focus = useDfdFocus(graph);
  const model = useMemo(() => graphToDfdModel(focus.result.view), [focus.result.view]);
  // O React Flow só lê o diagrama inicial uma vez: quando o que se vê muda, desenha-se de novo
  const viewKey = useMemo(() => `${focus.state.mode}:${focus.result.view.nodes.map((n) => n.id).join("|")}`, [focus.state.mode, focus.result.view]);

  return (
    <div className="grid gap-4">
      <FocusBar focus={focus} />
      <SavedCanvas key={viewKey} model={model} repository={repository} />
    </div>
  );
}
