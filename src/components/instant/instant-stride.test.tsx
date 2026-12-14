// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InstantReport as Report } from "@/lib/api/types";
import type { DfdGraph } from "@/lib/dfd/schema";
import { analyzeStride } from "@/stride/engine/engine";
import { groupByRule } from "@/stride/findings";
import { InstantReport } from "./instant-report";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
vi.mock("@/lib/auth/auth-provider", () => ({ useAuth: () => ({ authenticated: false }) }));
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }),
}));

const report: Report= {
  repository: "pallets/click",
  branch: "main",
  analyzedAt: "2026-11-15T10:30:00Z",
  commitsPerMonth: 10,
  prMergeHours: null,
  activity: {
    fetchedAt: "2026-11-15T10:30:00Z",
    refreshAvailableAt: "2026-11-15T10:40:00Z",
    cached: false,
    status: "active",
    commitsLast90d: 31,
    lastCommitAt: "2026-11-14T09:30:00Z",
    facts: { stars: 15000, forks: 1400, license: "BSD 3-Clause License", createdAt: "2014-04-24T10:00:00Z", openIssuesAndPrs: 180 },
    requests: [{ method: "GET", path: "/repos/pallets/click", query: {}, status: 200, why: "Repository details" }],
  },
};
const stride = analyzeStride({
  repository: "acme/shop",
  nodes: [{ id: "process:api", kind: "process", name: "API", extra: { route_count: 1 } }],
  edges: [],
} as unknown as DfdGraph);

afterEach(cleanup);

describe("STRIDE na análise instantânea", () => {
  it("mostra as vulnerabilidades agrupadas, sem falsos positivos", () => {
    render(<InstantReport report={report} strideResult={{ status: "ready", report: stride, graph: null, error: null, refetch: () => undefined }} />);
    const [group] = groupByRule(stride.threats);
    fireEvent.click(screen.getByRole("button", { name: group.rule.title }));
    expect(screen.getByRole("list", { name: `Affected by ${group.rule.title}` }).children).toHaveLength(1);
    fireEvent.keyDown(screen.getByRole("button", { name: /^Actions for/ }), { key: "Enter" });
    expect(screen.getByRole("menuitem", { name: "Show in diagram" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Mark as False Positive" })).toBeNull();
  });

  it("conta no cartão as ameaças da tabela (uma por regra) e os sítios", () => {
    render(<InstantReport report={report} strideResult={{ status: "ready", report: stride, graph: null, error: null, refetch: () => undefined }} />);
    const groups = groupByRule(stride.threats).length;
    const card = screen.getByText("SECURITY THREATS - STRIDE", { exact: false }).closest("section")!;
    expect(card.querySelector(".framework-card-total")!.textContent).toBe(String(groups));
    expect(card.querySelector(".framework-card-unit")!.textContent).toBe(`${groups === 1 ? "finding" : "findings"}in ${stride.threats.length} places`);
  });
});
