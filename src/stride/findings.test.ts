import { describe, expect, it } from "vitest";
import type { DfdGraph } from "@/lib/dfd/schema";
import { risksByNode } from "@/lib/findings";
import { analyzeStride } from "./engine/engine";
import { attachStrideFindingsToDfdModel, findingId, refreshStrideFindings, repositoryStrideFindings, threatKey } from "./findings";

const graph = (nodes: object[], edges: object[] = []) => ({ repository: "acme/shop", nodes, edges }) as unknown as DfdGraph;
const api = { id: "process:api", kind: "process", name: "API", extra: { route_count: 1 } };
const db = { id: "datastore:db", kind: "datastore", name: "Database" };
const report = analyzeStride(graph([api, db], [{ id: "flow:api-db", source: "process:api", target: "datastore:db", protocol: "TCP" }]));
const findings = repositoryStrideFindings(report);
const model = (...ids: string[]) => ({ nodes: ids.map((id) => ({ id, title: id, findingIds: [] as string[] })) });

describe("as ameaças STRIDE na interface", () => {
  it("cada ameaça vira um finding STRIDE com id próprio, severidade e referência curta", () => {
    expect(findings.length).toBe(report.threats.length);
    const [t] = report.threats;
    const f = findings[0];
    expect(f).toMatchObject({ id: `stride-${t.threat_id}|${t.component_id}`, framework: "STRIDE", category: t.category, title: t.title });
    expect(f.ref).toBe(t.threat_id.replace("STRIDE-", ""));
    expect(["high", "medium", "low"]).toContain(f.severity);
    expect(new Set(findings.map((x) => x.id)).size).toBe(findings.length);
  });

  it("os falsos positivos ficam de fora", () => {
    const [t] = report.threats;
    const left = repositoryStrideFindings(report, new Set([threatKey(t)]));
    expect(left.map((f) => f.id)).not.toContain(findingId(t));
    expect(left.length).toBe(findings.length - report.threats.filter((x) => threatKey(x) === threatKey(t)).length);
  });

  it("sem relatório não há ameaças", () => {
    expect(repositoryStrideFindings(null)).toEqual([]);
  });

  it("uma ameaça de uma ligação fica nos dois nós, e as de um nó só nele", () => {
    const marked = attachStrideFindingsToDfdModel(model("process:api", "datastore:db", "process:web"), report, findings);
    const flow = report.threats.find((t) => t.target_type === "data_flow")!;
    const onApi = report.threats.find((t) => t.component_id === "process:api")!;
    expect(marked.nodes.map((n) => n.findingIds.includes(findingId(flow)))).toEqual([true, true, false]);
    expect(marked.nodes.map((n) => n.findingIds.includes(findingId(onApi)))).toEqual([true, false, false]);
  });

  it("um nó fechado dentro de outro conta para o que o contém", () => {
    const inside = analyzeStride(graph([{ id: "process:service", kind: "process", name: "Service" }, { ...api, parent: "process:service" }]));
    const marked = attachStrideFindingsToDfdModel(model("process:service"), inside, repositoryStrideFindings(inside));
    expect(marked.nodes[0].findingIds.length).toBe(inside.threats.length);
  });

  it("um diagrama guardado fica com as ameaças de agora, e as do LINDDUN não mudam", () => {
    const saved = model("process:api");
    saved.nodes[0].findingIds = ["linddun-L1|process:api", "stride-STRIDE-S-01|antiga"];
    const ids = refreshStrideFindings(saved, report, findings).nodes[0].findingIds;
    expect(ids).toEqual(["linddun-L1|process:api", ...attachStrideFindingsToDfdModel(model("process:api"), report, findings).nodes[0].findingIds]);
  });

  it("uma ameaça não vai para outro componente com o mesmo nome", () => {
    const m = model("process:api", "process:x/api");
    m.nodes[1].title = "api";
    const risks = risksByNode(attachStrideFindingsToDfdModel(m, report, findings) as never, findings);
    expect(risks.find((r) => r.node.id === "process:x/api")?.findings).toEqual([]);
  });
});
