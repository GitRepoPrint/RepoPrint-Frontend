// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { toGitAnalysis } from "@/lib/api/git-analysis";

const mocks= vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  forget: vi.fn(),
  strideRefetch: vi.fn(),
  linddunRefetch: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace() {}, refresh: mocks.refresh }),
  usePathname: () => "/repositories/o--r",
  useSearchParams: () => new URLSearchParams("tab=team"),
  useParams: () => ({ repoId: "o--r" }),
}));
vi.mock("next/image", () => ({ default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }) }));
vi.mock("@/lib/dfd/analysis-graph", () => ({ forgetDfd: mocks.forget }));
vi.mock("@/stride", async (original) => ({
  ...(await original<object>()),
  useStride: () => ({ status: "ready", report: null, error: null, refetch: mocks.strideRefetch }),
}));
vi.mock("@/linddun", async (original) => ({
  ...(await original<object>()),
  useLinddun: () => ({ status: "ready", report: null, error: null, refetch: mocks.linddunRefetch }),
}));
vi.mock("@/components/history/analysis-recorder", () => ({ AnalysisRecorder: () => null }));
vi.mock("@/stride/false-positives/use-stride-false-positives", () => ({ useStrideFalsePositives: () => ({ byThreat: new Map() }) }));
vi.mock("@/linddun/false-positives/use-linddun-false-positives", () => ({ useLinddunFalsePositives: () => ({ byThreat: new Map() }) }));

import { DashboardView } from "./dashboard-view";

const analysis= toGitAnalysis("o/r", {
  default_branch: "main", total_commits: 120, active_contributors: 4,
  contributors_window: { complete: true, commits_read: 120, since: "2026-01-01T00:00:00Z" }, bots_excluded: 1, median_pr_merge_time: 6.5, open_issues: 9,
  fetched_at: "2026-11-30T11:59:00Z", refresh_available_at: "2026-11-30T11:59:00Z", cached: true,
  raw_metrics: { commits_last_30d: 10, commits_last_90d: 30, commits_per_week_90d: 2, open_prs: 1, merged_prs_sampled: 5, stars: 7 },
  commit_sha: "abc1234def", contributors: [{ login: "ana", commits: 90, last_commit_at: "2026-11-29T10:00:00Z" }],
});

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Scan Now", () => {
  it("runs the analysis again instead of opening the DFD canvas", () => {
    render(<ToastProvider><DashboardView analysis={analysis} /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: /Scan Now/ }));

    expect(mocks.forget).toHaveBeenCalledWith("o/r", undefined);
    expect(mocks.strideRefetch).toHaveBeenCalledTimes(1);
    expect(mocks.linddunRefetch).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("draws a bolt, not the sparkles", () => {
    render(<ToastProvider><DashboardView analysis={analysis} /></ToastProvider>);
    const icon= screen.getByRole("button", { name: /Scan Now/ }).querySelector("svg path");
    expect(icon?.getAttribute("d")).toBe("M13 2 4 14h7l-1 8 9-12h-7l1-8Z");
  });
});
