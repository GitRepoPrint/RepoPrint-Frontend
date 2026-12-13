import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const repositories= vi.hoisted(() => ({ state: { status: "loading" } as { status: string; repositories?: unknown[] } }));
const dfd= vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-repositories", () => ({ useRepositories: () => ({ state: repositories.state, add() {}, retry() {} }) }));
vi.mock("@/hooks/use-repository-dfd", () => ({ useRepositoryDfd: dfd }));

import { AnalysisRecorder } from "./analysis-recorder";

describe("AnalysisRecorder", () => {
  it("draws nothing at all: it only records in the background", () => {
    expect(renderToStaticMarkup(<AnalysisRecorder repository="o/r" commit="abc1234" />)).toBe("");
  });

  it("does not build the diagram while it is still checking whether the commit was already recorded", () => {
    repositories.state= { status: "ready", repositories: [{ id: "r1", name: "o/r", isPrivate: false, defaultBranch: "main", addedAt: "2026-01-01T00:00:00Z" }] };

    expect(renderToStaticMarkup(<AnalysisRecorder repository="o/r" commit="abc1234" />)).toBe("");
    expect(dfd).not.toHaveBeenCalled();
  });

  it("does nothing for a repository that is not associated", () => {
    repositories.state= { status: "ready", repositories: [] };

    expect(renderToStaticMarkup(<AnalysisRecorder repository="o/r" commit="abc1234" />)).toBe("");
    expect(dfd).not.toHaveBeenCalled();
  });
});
