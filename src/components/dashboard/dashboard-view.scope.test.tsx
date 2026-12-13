// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { toGitAnalysis } from "@/lib/api/git-analysis";
import votingDetail from "@/lib/dfd/__fixtures__/voting-detail.json";
import type { DfdGraph } from "@/lib/dfd/schema";

const mocks= vi.hoisted(() => ({ stride: vi.fn(), linddun: vi.fn(), forget: vi.fn(), graph: { value: null as unknown } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {}, refresh() {} }),
  usePathname: () => "/repositories/o--r",
  useSearchParams: () => new URLSearchParams("tab=team"),
  useParams: () => ({ repoId: "o--r" }),
}));
vi.mock("next/image", () => ({ default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }) }));
vi.mock("@/lib/dfd/analysis-graph", () => ({ forgetDfd: mocks.forget }));
vi.mock("@/stride", async (original) => ({
  ...(await original<object>()),
  useStride: (...args: unknown[]) => {
    mocks.stride(...args);
    return { status: "ready", report: null, graph: mocks.graph.value, error: null, refetch() {} };
  },
}));
vi.mock("@/linddun", async (original) => ({
  ...(await original<object>()),
  useLinddun: (...args: unknown[]) => {
    mocks.linddun(...args);
    return { status: "ready", report: null, graph: mocks.graph.value, error: null, refetch() {} };
  },
}));
vi.mock("@/components/history/analysis-recorder", () => ({ AnalysisRecorder: () => createElement("div", { "data-testid": "recorder" }) }));
vi.mock("@/stride/false-positives/use-stride-false-positives", () => ({ useStrideFalsePositives: () => ({ byThreat: new Map() }) }));
vi.mock("@/linddun/false-positives/use-linddun-false-positives", () => ({ useLinddunFalsePositives: () => ({ byThreat: new Map() }) }));
vi.mock("./dfd-tab", () => ({ DfdTab: () => null }));

import { DashboardView } from "./dashboard-view";

const analysis= toGitAnalysis("o/r", {
  default_branch: "main", total_commits: 120, active_contributors: 4,
  contributors_window: { complete: true, commits_read: 120, since: "2026-01-01T00:00:00Z" }, bots_excluded: 1, median_pr_merge_time: 6.5, open_issues: 9,
  fetched_at: "2026-11-30T11:59:00Z", refresh_available_at: "2026-11-30T11:59:00Z", cached: true,
  raw_metrics: { commits_last_30d: 10, commits_last_90d: 30, commits_per_week_90d: 2, open_prs: 1, merged_prs_sampled: 5, stars: 7 },
  commit_sha: "abc1234def", contributors: [{ login: "ana", commits: 90, last_commit_at: "2026-11-29T10:00:00Z" }],
  branches: { names: ["main", "dev"], total: 2, protected: [], default_protected: false },
});

const withSubmodules= (list: object[]) => ({ ...(votingDetail as object), meta: { ...(votingDetail as unknown as DfdGraph).meta, stats: { submodules: list } } });
const item= (path: string, analyzed: boolean, reason: string | null= null) => ({ path, repo: `a/${path}`, sha: "abc1234", analyzed, reason, files_parsed: analyzed ? 3 : null });

const show= () => render(<ToastProvider><DashboardView analysis={analysis} /></ToastProvider>);
const lastScope= () => (mocks.stride.mock.calls.at(-1)?.[1] as { scope?: unknown }).scope;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.graph.value= null;
});
afterEach(cleanup);

describe("the dashboard and submodules", () => {
  it("has no switch for a repository without submodules", () => {
    mocks.graph.value= withSubmodules([]);
    show();
    expect(screen.queryByText("Analyze submodules")).toBeNull();
  });

  it("shows the switch off, with how many there are, and analyses without them", () => {
    mocks.graph.value= withSubmodules([item("web", false), item("api", false)]);
    show();
    expect(screen.getByText("Analyze submodules")).toBeTruthy();
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("checkbox").closest("label")?.textContent).toContain("2");
    expect(lastScope()).toBeUndefined();
  });

  it("switching it on asks both analyses for the submodules and says how many were read", () => {
    mocks.graph.value= withSubmodules([item("web", true), item("api", false, "app_not_installed")]);
    show();
    fireEvent.click(screen.getByRole("checkbox"));

    expect(lastScope()).toEqual({ ref: undefined, submodules: true });
    expect((mocks.linddun.mock.calls.at(-1)?.[1] as { scope?: unknown }).scope).toEqual({ ref: undefined, submodules: true });
    expect(screen.getByText("1 of 2 read")).toBeTruthy();
    expect(screen.getByRole("checkbox").closest("label")?.getAttribute("title")).toContain("api: Private: install the RepoPrint app on it");
  });

  it("does not save to the history when the analysis is not the plain default branch", () => {
    mocks.graph.value= withSubmodules([item("web", false)]);
    show();
    expect(screen.queryByTestId("recorder")).not.toBeNull();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.queryByTestId("recorder")).toBeNull();
  });

  it("keeps the switch while the new analysis is still loading", () => {
    mocks.graph.value= withSubmodules([item("web", false)]);
    const view= show();
    fireEvent.click(screen.getByRole("checkbox"));
    mocks.graph.value= null;
    view.rerender(<ToastProvider><DashboardView analysis={analysis} /></ToastProvider>);
    expect(screen.getByText("Analyze submodules")).toBeTruthy();
  });
});

describe("the dashboard and the branch", () => {
  it("asks both analyses for the branch that was picked", () => {
    show();
    expect(lastScope()).toBeUndefined();
    fireEvent.keyDown(screen.getByRole("button", { name: /main/ }), { key: "Enter" });
    fireEvent.click(within(screen.getByRole("menu")).getByText("dev"));

    expect(lastScope()).toEqual({ ref: "dev", submodules: false });
    expect((mocks.linddun.mock.calls.at(-1)?.[1] as { scope?: unknown }).scope).toEqual({ ref: "dev", submodules: false });
    expect(screen.queryByTestId("recorder")).toBeNull();
  });

  it("goes back to the default analysis when the default branch is picked again", () => {
    show();
    fireEvent.keyDown(screen.getByRole("button", { name: /main/ }), { key: "Enter" });
    fireEvent.click(within(screen.getByRole("menu")).getByText("dev"));
    fireEvent.keyDown(screen.getByRole("button", { name: /dev/ }), { key: "Enter" });
    fireEvent.click(within(screen.getByRole("menu")).getByText("main"));
    expect(lastScope()).toBeUndefined();
  });
});
