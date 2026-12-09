// A prévia do DFD de um repositório: a do separador "Inferred Architecture" do dashboard e a do relatório em PDF.
import type { DfdModel } from "@/lib/api/types";
import { combineGraphs } from "./combine";
import { applyOverview, withoutAuxiliary } from "./focus";
import { project } from "./project";
import type { DfdGraph } from "./schema";
import { graphToDfdModel } from "./to-model";

/** O que fica aberto antes de o utilizador mexer: o "Application" quando é só ele, para se ver o que tem dentro. */
export const initiallyOpen = (overview: DfdGraph): ReadonlySet<string> =>
  new Set(overview.meta.fallback === "application" ? ["process:application"] : []);

/** O overview, com o código se já foi lido, sem testes, documentação nem exemplos. */
export const previewGraph = (overview: DfdGraph, detail: DfdGraph | null): DfdGraph =>
  withoutAuxiliary(detail ? combineGraphs(overview, detail) : overview);

export interface Preview {
  model: DfdModel;
  /** Quantos componentes a prévia mostra, de quantos há. */
  shown: number;
  total: number;
}

/**
 * No máximo 10 componentes: o fluxo principal, ou menos se houver menos. As partes de um componente aberto têm prioridade,
 * para abrir um componente mostrar o que tem dentro. Ver focus.ts.
 */
export function previewModel(graph: DfdGraph, expanded: ReadonlySet<string>): Preview {
  const view = project(graph, { expanded });
  const boost = new Set(graph.nodes.filter((n) => n.parent && expanded.has(n.parent)).map((n) => n.id));
  const focused = applyOverview(view, { boost });
  return { model: graphToDfdModel(focused.view), shown: focused.shown, total: focused.total };
}
