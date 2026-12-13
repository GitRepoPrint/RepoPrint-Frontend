import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SavedDfd } from "@/lib/api/history";
import type { DfdGraph } from "@/lib/dfd/schema";
import { SavedAnalysisProvider, type SavedAnalysis } from "@/lib/saved-analysis";

const network = vi.hoisted(() => ({ overview: vi.fn(), detail: vi.fn() }));
vi.mock("@/lib/dfd/overview/get-overview", () => ({ getOverview: network.overview }));
vi.mock("@/lib/dfd/detail-cache", () => ({ getDetail: network.detail, peekDetail: () => ({ stale: true }) }));

import { frozenRepositoryDfd, useRepositoryDfd } from "./use-repository-dfd";

const evidence = { source: "code" as const, confidence: "high" as const, evidence: [{ file: "docker-compose.yml" }] };
const node = (id: string, kind: "process" | "data_store" | "external_entity", name: string) => ({ id, kind, name, provenance: evidence });
const overview = {
  schema_version: "1", repository: { owner: "o", repo: "r", ref: null }, level: "overview",
  nodes: [node("process:api", "process", "api"), node("data_store:db", "data_store", "db")],
  edges: [{ id: "e1", source: "process:api", target: "data_store:db", label: "SQL", provenance: evidence }],
  meta: { producer: "browser-overview", generated_at: "2026-11-30T12:00:00Z", inputs: ["docker-compose.yml"] },
} as unknown as DfdGraph;
const detail = { ...overview, level: "detail", meta: { producer: "backend-detail", generated_at: "2026-11-30T12:01:00Z", stats: { files_parsed: 4 } } } as unknown as DfdGraph;

const saved = (dfd: SavedDfd | null): SavedAnalysis => ({
  id: "snap-1", base: "/repositories/o--r/history/snap-1", historyHref: "/repositories/o--r/history",
  savedAt: "2026-11-30T12:05:00Z", expiresAt: "2027-11-30T12:05:00Z", commitSha: "abc1234def", branch: "main", dfd,
});

describe("frozenRepositoryDfd", () => {
  it("gives the page the overview, with its drawing model, exactly as it was read", () => {
    const frozen = frozenRepositoryDfd({ overview, detail: null, partial: true });

    expect(frozen.dfd.status).toBe("ready");
    if (frozen.dfd.status !== "ready") return;
    expect(frozen.dfd.graph).toBe(overview);
    expect(frozen.dfd.partial).toBe(true);
    expect(frozen.dfd.model.nodes.length).toBeGreaterThan(0);
    expect(frozen.dfd.fetchedAt).toBe("2026-11-30T12:00:00Z");
  });

  it("gives the code analysis as already done when there was one, with no way to load it again", () => {
    const frozen = frozenRepositoryDfd({ overview, detail, partial: false });

    expect(frozen.detail).toEqual({ status: "ready", graph: detail });
    expect(frozen.detailAvailable).toBe(true);
    expect(() => frozen.loadDetail()).not.toThrow();
  });

  it("offers no code analysis when there was none, so no button asks for one", () => {
    const frozen = frozenRepositoryDfd({ overview, detail: null, partial: false });

    expect(frozen.detail).toEqual({ status: "idle" });
    expect(frozen.detailAvailable).toBe(false);
  });

  it("says the diagram could not be built when the entry has none", () => {
    const frozen = frozenRepositoryDfd(null);

    expect(frozen.dfd.status).toBe("error");
    expect(frozen.detailAvailable).toBe(false);
  });
});

function Probe({ onResult }: { onResult: (result: ReturnType<typeof useRepositoryDfd>) => void }) {
  onResult(useRepositoryDfd("o/r"));
  return null;
}

describe("useRepositoryDfd inside a saved analysis", () => {
  it("returns the stored data instead of going to GitHub or the backend", () => {
    let result: ReturnType<typeof useRepositoryDfd> | undefined;

    renderToStaticMarkup(
      <SavedAnalysisProvider value={saved({ overview, detail, partial: false })}>
        <Probe onResult={(value) => (result = value)} />
      </SavedAnalysisProvider>,
    );

    expect(result?.dfd.status).toBe("ready");
    expect(result?.detail.status).toBe("ready");
    expect(network.overview).not.toHaveBeenCalled();
    expect(network.detail).not.toHaveBeenCalled();
  });

  it("does not pick up the live code analysis cached for the same repository", () => {
    let result: ReturnType<typeof useRepositoryDfd> | undefined;

    renderToStaticMarkup(
      <SavedAnalysisProvider value={saved({ overview, detail: null, partial: false })}>
        <Probe onResult={(value) => (result = value)} />
      </SavedAnalysisProvider>,
    );

    expect(result?.detail).toEqual({ status: "idle" });
  });

  it("behaves as always when there is no saved analysis around it", () => {
    let result: ReturnType<typeof useRepositoryDfd> | undefined;

    renderToStaticMarkup(<Probe onResult={(value) => (result = value)} />);

    expect(result?.dfd.status).toBe("loading");
  });
});

import { diagramKey } from "@/lib/saved-analysis";

describe("diagramKey", () => {
  it("is the repository itself on the everyday pages, so nothing changes there", () => {
    expect(diagramKey("o/r", null)).toBe("o/r");
  });

  it("is different for each saved analysis, so editing a saved copy never touches the live diagram or another copy", () => {
    const one = diagramKey("o/r", saved(null));
    const other = diagramKey("o/r", { ...saved(null), id: "snap-2" });

    expect(one).not.toBe("o/r");
    expect(one).toContain("o/r");
    expect(one).not.toBe(other);
  });
});
