import { describe, expect, it } from "vitest";
import { mainNodeId, toFlowNodes } from "./graph";
import type { Diagram } from "./graph";

const node = (id: string, kind: "external" | "process" | "store") => ({ id, kind, title: id, subtitle: "", code: id, classification: "", findingIds: [], position: { x: 0, y: 0 } });
const edge = (source: string, target: string) => ({ id: `${source}-${target}`, source, target, sourceHandle: "r" as const, targetHandle: "l" as const, label: "" });

describe("mainNodeId", () => {
  it("is the component with the most connections", () => {
    const diagram: Diagram = { nodes: [node("a", "external"), node("b", "process"), node("c", "store"), node("d", "store")], edges: [edge("a", "c"), edge("b", "c"), edge("c", "d")] };
    expect(mainNodeId(diagram)).toBe("c");
  });

  it("prefers a process when two have as many connections", () => {
    const diagram: Diagram = { nodes: [node("db", "store"), node("api", "process")], edges: [edge("api", "db")] };
    expect(mainNodeId(diagram)).toBe("api");
  });

  it("is the one that starts selected", () => {
    const diagram: Diagram = { nodes: [node("db", "store"), node("api", "process"), node("web", "external")], edges: [edge("web", "api"), edge("api", "db")] };
    expect(toFlowNodes(diagram).filter((n) => n.selected).map((n) => n.id)).toEqual(["api"]);
  });
});
