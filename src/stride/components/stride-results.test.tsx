// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DfdGraph } from "@/lib/dfd/schema";
import { analyzeStride } from "@/stride/engine/engine";
import { findingId, groupByRule, placeOf, threatKey } from "@/stride/findings";
import { StrideResults } from "./stride-results";

const process_ = (id: string, name: string) => ({ id: `process:${id}`, kind: "process", name, path: id, extra: { route_count: 1 } });
const report = analyzeStride({
  repository: "acme/shop",
  nodes: [process_("api", "API"), process_("billing", "Billing"), { id: "data_store:db", kind: "data_store", name: "Database" }],
  edges: [{ id: "f", source: "process:api", target: "data_store:db", label: "reads", protocol: "http" }],
} as unknown as DfdGraph);
const groups = groupByRule(report.threats);
const repeated = groups.find((g) => g.threats.length === 2)!;
const rows = () => screen.getAllByRole("button", { expanded: false }).filter((b) => b.getAttribute("aria-controls"));

afterEach(cleanup);

describe("agrupamento das ameaças STRIDE", () => {
  it("dá uma entrada por regra, das mais graves para as menos graves, sem perder ameaças", () => {
    expect(new Set(groups.map((g) => g.threatId)).size).toBe(groups.length);
    expect(groups.flatMap((g) => g.threats)).toHaveLength(report.threats.length);
    const order = groups.map((g) => ["Critical", "High", "Medium", "Low"].indexOf(g.rule.severity));
    expect(order).toEqual([...order].sort());
  });

  it("lê uma ligação pelos nomes dos componentes, e sem nomes tira o prefixo interno", () => {
    const flow = report.threats.find((t) => t.target_type === "data_flow")!;
    expect(placeOf(flow, report.names).name).toBe("API → Database");
    expect(placeOf(flow).name).toBe("api → db");
  });
});

describe("tabela STRIDE", () => {
  it("mostra cada vulnerabilidade uma vez e abre-a com os sítios afetados", () => {
    render(<StrideResults report={report} />);
    expect(rows()).toHaveLength(Math.min(10, groups.length));
    const row = screen.getByRole("button", { name: repeated.rule.title });
    expect(screen.queryByText(repeated.rule.description)).toBeNull();
    fireEvent.click(row);
    expect(row.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(repeated.rule.description)).toBeTruthy();
    expect(screen.getByRole("list", { name: `Affected by ${repeated.rule.title}` }).children).toHaveLength(2);
    fireEvent.click(row);
    expect(screen.queryByText(repeated.rule.description)).toBeNull();
  });

  it("com muitos sítios mostra 10 e o resto a pedido", () => {
    const many = analyzeStride({
      repository: "acme/shop",
      nodes: Array.from({ length: 12 }, (_, i) => process_(`svc${i}`, `Service ${i}`)),
      edges: [],
    } as unknown as DfdGraph);
    const [group] = groupByRule(many.threats);
    render(<StrideResults report={many} />);
    fireEvent.click(screen.getByRole("button", { name: group.rule.title }));
    const list = () => screen.getByRole("list", { name: `Affected by ${group.rule.title}` });
    expect(list().children).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Show all 12" }));
    expect(list().children).toHaveLength(12);
  });

  it("sem ações (análise sem login) não há menus", () => {
    render(<StrideResults report={report} />);
    fireEvent.click(screen.getByRole("button", { name: repeated.rule.title }));
    expect(screen.queryByRole("button", { name: /^Actions for/ })).toBeNull();
  });

  it("marca um falso positivo num só sítio", async () => {
    const onTriage = vi.fn();
    render(<StrideResults report={report} onTriage={onTriage} />);
    fireEvent.click(screen.getByRole("button", { name: repeated.rule.title }));
    fireEvent.keyDown(screen.getAllByRole("button", { name: /^Actions for/ })[0], { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Mark as False Positive" }));
    expect(onTriage).toHaveBeenCalledTimes(1);
    expect(repeated.threats).toContain(onTriage.mock.calls[0][0]);
  });

  it("um falso positivo sai da contagem dos sítios", () => {
    const [gone] = repeated.threats;
    render(<StrideResults report={report} falsePositives={new Map([[threatKey(gone), { id: "1", threat_id: gone.threat_id, component_id: gone.component_id, reason: null }]])} />);
    const row = screen.getByRole("button", { name: repeated.rule.title }).closest("tr")!;
    expect(row.textContent).toContain("1 component");
    expect(screen.getByText("Marked as false positive (1)")).toBeTruthy();
  });

  it("a pesquisa por um componente deixa só esse sítio dentro da vulnerabilidade", () => {
    render(<StrideResults report={report} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search STRIDE threats" }), { target: { value: `${repeated.rule.threat_id} billing` } });
    expect(rows()).toHaveLength(1);
    expect(rows()[0].closest("tr")!.textContent).toContain("1 of 2 components match");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search STRIDE threats" }), { target: { value: "nada disto existe" } });
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(rows()).toHaveLength(Math.min(10, groups.length));
  });

  it("vindo do diagrama mostra só as ameaças desse componente, e deixa tirar o filtro", () => {
    const onClearFocus = vi.fn();
    const [threat] = repeated.threats;
    render(<StrideResults report={report} focus={{ label: "Billing", findingIds: [findingId(threat)] }} onClearFocus={onClearFocus} />);
    expect(rows()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /Show all components/ }));
    expect(onClearFocus).toHaveBeenCalled();
  });
});
