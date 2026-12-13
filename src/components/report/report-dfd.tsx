import { KIND_LABEL, NodeShape } from "@/components/dfd/dfd-scene";
import type { RepositoryDfdHook } from "@/hooks/use-repository-dfd";
import type { DfdModel, Finding } from "@/lib/api/types";
import { codeReadSummary } from "@/lib/dfd/code-read";
import type { CodeStats } from "@/lib/dfd/code-read";
import { initiallyOpen, previewGraph, previewModel } from "@/lib/dfd/preview";
import type { DfdGraph } from "@/lib/dfd/schema";
import { risksByNode, SEVERITY_LABEL } from "@/lib/findings";
import { attachLinddunFindingsToDfdModel } from "@/linddun";
import type { LinddunReport } from "@/linddun";
import { attachStrideFindingsToDfdModel } from "@/stride";
import type { StrideReport } from "@/stride";

// O DFD inferido de um repositório real, no relatório formal (impressão / PDF): o mesmo resumo que o separador do dashboard
// mostra ao abrir, desenhado sem zoom nem seleção, e as tabelas dos componentes e dos fluxos.

export type ReportDfd =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      model: DfdModel;
      shown: number;
      total: number;
      /** Ficheiros de configuração de onde se inferiu (compose, Dockerfiles, manifestos). */
      files: number;
      fallback?: string;
      partial: boolean;
      /** Quanto código se leu; sem ele, só a configuração. */
      codeRead?: string;
      /** O código ainda se está a ler: o diagrama pode mudar. */
      readingCode: boolean;
    };

type Reports = { strideReport?: StrideReport | null; linddunReport?: LinddunReport | null; findings: Finding[] };

function build(overview: DfdGraph, detail: DfdGraph | null, { strideReport, linddunReport, findings }: Reports) {
  const graph = previewGraph(overview, detail);
  const { model, shown, total } = previewModel(graph, initiallyOpen(overview));
  const withStride = attachStrideFindingsToDfdModel(model, strideReport, findings.filter((f) => f.framework === "STRIDE"));
  const marked = attachLinddunFindingsToDfdModel(withStride, linddunReport, findings.filter((f) => f.framework === "LINDDUN"));
  return { model: marked, shown, total, files: (overview.meta.inputs as string[] | undefined)?.length ?? 0, fallback: overview.meta.fallback as string | undefined };
}

/** O DFD do dashboard (useRepositoryDfd), pronto para o relatório. */
export function reportDfdFromHook({ dfd, detail }: Pick<RepositoryDfdHook, "dfd" | "detail">, reports: Reports): ReportDfd {
  if (dfd.status !== "ready") return dfd;
  const code = detail.status === "ready" ? detail.graph : null;
  return {
    status: "ready",
    ...build(dfd.graph, code, reports),
    partial: dfd.partial,
    codeRead: code ? codeReadSummary(code.meta.stats as CodeStats | undefined) : undefined,
    readingCode: detail.status === "loading",
  };
}

/** O DFD que os motores de ameaças analisaram (loadDfd: a configuração, já junta com o código quando o houve). */
export function reportDfdFromGraph(graph: DfdGraph, reports: Reports): ReportDfd {
  const stats = graph.meta.stats as CodeStats | undefined;
  return { status: "ready", ...build(graph, null, reports), partial: graph.meta.partial === true, codeRead: stats ? codeReadSummary(stats) : undefined, readingCode: false };
}

/**
 * O DFD do relatório do dashboard. Tem de ser o grafo que o STRIDE analisou (useStride: a configuração já junta com o
 * código), senão o diagrama não bate certo com as ameaças. Numa análise guardada desenha-se o diagrama que se guardou.
 */
export function reportDfdForDashboard(
  hook: Pick<RepositoryDfdHook, "dfd" | "detail">,
  stride: { status: "idle" | "loading" | "ready" | "error"; graph: DfdGraph | null },
  saved: boolean,
  reports: Reports,
): ReportDfd {
  if (saved) return reportDfdFromHook(hook, reports);
  if (stride.status === "loading") return { status: "loading" };
  if (!stride.graph) return reportDfdFromHook(hook, reports);
  const built = reportDfdFromGraph(stride.graph, reports);
  return built.status === "ready" ? { ...built, partial: hook.dfd.status === "ready" && hook.dfd.partial } : built;
}

const kindName = (kind: keyof typeof KIND_LABEL) => KIND_LABEL[kind].replace(/^./, (c) => c.toUpperCase());

/** Só a área onde há componentes (com folga para as formas e os contadores), para o diagrama se ler maior no papel. */
function contentBox({ nodes, viewBox }: DfdModel) {
  if (nodes.length === 0) return `0 0 ${viewBox?.width ?? 1000} ${viewBox?.height ?? 320}`;
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const x = Math.min(...xs) - 90;
  const y = Math.min(...ys) - 45;
  return `${x} ${y} ${Math.max(...xs) + 90 - x} ${Math.max(...ys) + 45 - y}`;
}

/** Os fluxos juntos por origem e destino: "de A: para B (protocolo, protocolo); para C". */
function flowsBySource(edges: DfdModel["edges"], titles: Map<string, string>) {
  const sources = new Map<string, Map<string, Set<string>>>();
  for (const edge of edges) {
    const targets = sources.get(edge.source) ?? new Map<string, Set<string>>();
    const key = `${titles.get(edge.target) ?? edge.target}${edge.bidirectional ? " (both ways)" : ""}`;
    const labels = targets.get(key) ?? new Set<string>();
    if (edge.label) labels.add(edge.label.toLowerCase());
    sources.set(edge.source, targets.set(key, labels));
  }
  return [...sources].map(([source, targets]) => ({
    source: titles.get(source) ?? source,
    to: [...targets].map(([target, labels]) => (labels.size ? `${target} (${[...labels].join(", ")})` : target)).join("; "),
  }));
}

function Diagram({ model, findings }: { model: DfdModel; findings: Finding[] }) {
  const risk = new Map(risksByNode(model, findings).map((r) => [r.node.id, r]));
  return (
    <div className="formal-live-dfd">
      <svg viewBox={contentBox(model)} role="img" aria-label="Inferred data flow diagram of the repository">
        <defs>
          <marker id="formal-live-dfd-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 8 4 0 8Z" fill="#52525b" /></marker>
          <marker id="formal-live-dfd-arrow-start" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse"><path d="M0 0 8 4 0 8Z" fill="#52525b" /></marker>
        </defs>
        {model.containment?.map((d, index) => <path key={`c${index}`} className="dfd-contain-link" d={d} />)}
        {model.flows.map((d, index) => {
          const edge = model.edges[index];
          return (
            <path
              key={`f${index}`}
              className={edge?.kind === "dependency" ? "dfd-flow-link dependency" : "dfd-flow-link"}
              d={d}
              markerEnd="url(#formal-live-dfd-arrow)"
              markerStart={edge?.bidirectional ? "url(#formal-live-dfd-arrow-start)" : undefined}
            />
          );
        })}
        {model.nodes.map((node) => {
          const r = risk.get(node.id);
          const count = r?.findings.length ?? 0;
          return (
            <g key={node.id} className={`dfd-node dfd-node-${node.kind} risk-${r?.severity ?? "none"}`}>
              <NodeShape node={node} />
              {count > 0 && (
                <g className="formal-dfd-badge">
                  <circle cx={node.x + (node.kind === "process" ? 31 : 64)} cy={node.y - (node.kind === "process" ? 31 : 26)} r="11" />
                  <text x={node.x + (node.kind === "process" ? 31 : 64)} y={node.y - (node.kind === "process" ? 31 : 26) + 4} textAnchor="middle">{count}</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <div className="formal-dfd-legend">
        <span><i className="legend-entity" /> External entity</span>
        <span><i className="legend-process" /> Process</span>
        <span><i className="legend-store" /> Data store</span>
        <span><i className="legend-risk" /> Outline colour: highest severity · number: findings on the component</span>
      </div>
    </div>
  );
}

function notice(dfd: Extract<ReportDfd, { status: "ready" }>) {
  const source = dfd.fallback === "application"
    ? "No compose files or Dockerfiles were found, so the configuration shows one application with what its dependencies reveal."
    : dfd.files === 0
      ? "Inferred from the repository."
      : `Inferred from ${dfd.files} configuration file${dfd.files === 1 ? "" : "s"} (compose, Dockerfiles, manifests).`;
  const code = dfd.codeRead ? `Combined with the code analysis (${dfd.codeRead}).` : dfd.readingCode ? "The source code was still being read when this report was generated." : "Source code was not read.";
  const shown = dfd.shown < dfd.total ? `The diagram shows the ${dfd.shown} components the data flows through most, out of ${dfd.total}.` : "";
  return [source, code, shown, dfd.partial ? "Some files could not be read, so the diagram may be incomplete." : ""].filter(Boolean).join(" ");
}

/** Secção 04 do relatório de um repositório real. */
export function ReportDfdSection({ dfd, findings }: { dfd: ReportDfd | undefined; findings: Finding[] }) {
  if (!dfd) return <p>Not available</p>;
  if (dfd.status === "loading") return <p>The data flow diagram was still being inferred when this report was generated.</p>;
  if (dfd.status === "error") return <p>The data flow diagram could not be inferred: {dfd.message}</p>;

  const { model } = dfd;
  if (model.nodes.length === 0) return <p>No components could be inferred from this repository.</p>;
  const risks = new Map(risksByNode(model, findings).map((r) => [r.node.id, r]));
  const titles = new Map(model.nodes.map((n) => [n.id, n.title]));
  const flows = model.edges.filter((e) => e.kind !== "dependency");

  return (
    <>
      <div className="formal-dfd-figure">
        <p>{notice(dfd)}</p>
        <Diagram model={model} findings={findings} />
      </div>

      <div className="formal-dfd-tables">
        <h3 className="formal-subheading">Components</h3>
        <table className="formal-table">
          <thead>
            <tr><th>Component</th><th>Type</th><th>Technology / facts</th><th>Findings</th></tr>
          </thead>
          <tbody>
            {model.nodes.map((node) => {
              const r = risks.get(node.id);
              const count = r?.findings.length ?? 0;
              return (
                <tr key={node.id}>
                  <td><strong>{node.title}</strong> <code>{node.code}</code></td>
                  <td>{kindName(node.kind)}</td>
                  <td>{[node.technology, ...(node.facts ?? [])].filter(Boolean).join(" · ") || "—"}</td>
                  <td className={r?.severity ? `formal-${r.severity}` : ""}>
                    {count === 0 ? "None" : r?.severity ? `${count} (highest ${SEVERITY_LABEL[r.severity]})` : String(count)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="formal-dfd-flows">
          <h3 className="formal-subheading">Data flows</h3>
          {flows.length === 0 ? <p>No data flows between the components shown.</p> : (
            <table className="formal-table">
              <thead>
                <tr><th>From</th><th>To (data / protocol)</th></tr>
              </thead>
              <tbody>
                {flowsBySource(flows, titles).map(({ source, to }) => (
                  <tr key={source}>
                    <td><strong>{source}</strong></td>
                    <td>{to}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
