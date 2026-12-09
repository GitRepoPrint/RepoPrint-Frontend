// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DfdGraph } from "@/lib/dfd/schema";
import type { DfdScope } from "@/lib/dfd/scope";

const network= vi.hoisted(() => ({ overview: vi.fn(), peek: vi.fn(), detail: vi.fn() }));
vi.mock("@/lib/dfd/overview/session-overview", () => ({ overviewFor: network.overview, SESSION_BACKEND: "/api/backend" }));
vi.mock("@/lib/dfd/detail-cache", () => ({ getDetail: network.detail, peekDetail: network.peek }));
vi.mock("@/lib/config", () => ({ BACKEND_URL: "http://backend.test" }));

import { useRepositoryDfd } from "./use-repository-dfd";

const evidence= { source: "code" as const, confidence: "high" as const, evidence: [{ file: "docker-compose.yml" }] };
const node= (id: string, kind: "process" | "data_store", name: string) => ({ id, kind, name, provenance: evidence });
const graph= {
  schema_version: "1", repository: { owner: "o", repo: "r", ref: null }, level: "overview",
  nodes: [node("process:api", "process", "api"), node("data_store:db", "data_store", "db")],
  edges: [{ id: "e1", source: "process:api", target: "data_store:db", label: "SQL", provenance: evidence }],
  meta: { producer: "browser-overview", generated_at: "2026-11-30T12:00:00Z", inputs: ["docker-compose.yml"] },
} as unknown as DfdGraph;
const data= { graph, partial: false, cached: false, fetchedAt: "2026-11-30T12:00:00Z", refreshAvailableAt: "2026-11-30T12:10:00Z" };
const detailGraph= { ...graph, level: "detail" } as unknown as DfdGraph;

const seen: { hook?: ReturnType<typeof useRepositoryDfd> }= {};
function Probe({ scope }: { scope?: DfdScope }) {
  const hook= useRepositoryDfd("o/r", { scope });
  useEffect(() => {
    seen.hook= hook;
  });
  return null;
}
const latest= () => seen.hook!;

const flush= () => act(async () => { await Promise.resolve(); });

beforeEach(() => {
  network.overview.mockReset().mockResolvedValue(data);
  network.peek.mockReset().mockReturnValue(null);
  network.detail.mockReset().mockResolvedValue(detailGraph);
});
afterEach(cleanup);

describe("useRepositoryDfd with a scope", () => {
  it("reads the configuration of the branch asked for", async () => {
    render(<Probe scope={{ ref: "dev" }} />);
    await flush();
    expect(network.overview).toHaveBeenCalledWith("o", "r", false, undefined, "dev");
  });

  it("starts over when the branch changes, instead of showing the old branch", async () => {
    const view= render(<Probe />);
    await flush();
    await act(async () => latest().loadDetail());
    await flush();
    expect(latest().detail.status).toBe("ready");

    network.overview.mockReturnValue(new Promise(() => {}));
    view.rerender(<Probe scope={{ ref: "dev" }} />);
    expect(latest().dfd.status).toBe("loading");
    expect(latest().detail.status).toBe("idle");
  });

  it("takes the code analysis of the new scope from the cache when it is already there", async () => {
    const view= render(<Probe />);
    await flush();
    network.peek.mockImplementation((_o: string, _r: string, _now: number, scope?: DfdScope) => (scope?.ref === "dev" ? detailGraph : null));
    view.rerender(<Probe scope={{ ref: "dev" }} />);
    await flush();
    expect(latest().detail).toEqual({ status: "ready", graph: detailGraph });
  });

  it("retry reads again and forgets the code analysis, as Scan Now does", async () => {
    render(<Probe />);
    await flush();
    await act(async () => latest().loadDetail());
    await flush();
    expect(latest().detail.status).toBe("ready");

    network.overview.mockClear();
    await act(async () => latest().retry());
    await flush();
    expect(network.overview).toHaveBeenCalledTimes(1);
    expect(latest().detail.status).toBe("idle");
  });
});
