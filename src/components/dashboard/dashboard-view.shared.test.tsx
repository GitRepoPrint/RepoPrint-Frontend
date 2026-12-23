import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type { SharedAnalysis } from "@/lib/api/shared";
import type { DfdGraph } from "@/lib/dfd/schema";
import { SavedAnalysisProvider } from "@/lib/saved-analysis";
import { sharedPageOf } from "@/lib/saved-page";

let query= new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {} }),
  usePathname: () => "/shared/r1",
  useSearchParams: () => query,
  useParams: () => ({ repositoryId: "r1" }),
}));
vi.mock("next/image", () => ({ default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: "" }) }));

import { DashboardView } from "./dashboard-view";

const provenance= { source: "code" as const, confidence: "high" as const, evidence: [{ file: "docker-compose.yml" }] };
const overview= {
  schema_version: "1", repository: { owner: "o", repo: "r", ref: null }, level: "overview",
  nodes: [{ id: "process:api", kind: "process", name: "Billing API", provenance }],
  edges: [], meta: { producer: "browser-overview", generated_at: "2026-11-30T12:00:00Z", inputs: ["docker-compose.yml"] },
} as unknown as DfdGraph;
const git= {
  default_branch: "main", total_commits: 4321, active_contributors: 4,
  contributors_window: { complete: true, commits_read: 120, since: "2026-01-01T00:00:00Z" }, bots_excluded: 1, median_pr_merge_time: 6.5, open_issues: 9,
  fetched_at: "2026-11-30T11:59:00Z", refresh_available_at: "2026-11-30T11:59:00Z", cached: true,
  raw_metrics: { commits_last_30d: 987, commits_last_90d: 1987, commits_per_week_90d: 2, open_prs: 1, merged_prs_sampled: 5, stars: 7 }, commit_sha: "abc1234def",
};

const shared= (permissions: { git_stats: boolean; threats: boolean }, over: Partial<SharedAnalysis>= {}): SharedAnalysis => ({
  id: "r1", name: "o/r", is_private: true, teams: ["Blue team"], permissions, history: false,
  snapshot: {
    id: "s1", schemaVersion: 1, createdAt: "2026-11-30T12:05:00Z", expiresAt: "2027-11-30T12:05:00Z", commitSha: "abc1234def", branch: "main", parts: {},
    git: permissions.git_stats ? git : null, dfd: permissions.threats ? { overview, detail: null, partial: false } : null,
  },
  ...over,
});

function render(result: SharedAnalysis, tab?: string, snapshotId?: string) {
  query= new URLSearchParams(tab ? `tab=${tab}` : "");
  const page= sharedPageOf(result, snapshotId)!;
  return renderToStaticMarkup(<ToastProvider><SavedAnalysisProvider value={page.saved}><DashboardView analysis={page.analysis} /></SavedAnalysisProvider></ToastProvider>);
}

const DENIED= "You don&#x27;t have permission to view this. Ask your team owner.";
const locked= (html: string) => [...html.matchAll(/data-locked="true"[^>]*>.*?<\/svg>([^<]+)/g)].map((match) => match[1]);

beforeEach(() => { query= new URLSearchParams(); });

describe("a repository shared by a team", () => {
  it("shows everything the member may see, with the date and the team, and nothing to scan or go back to in the history", () => {
    const html= render(shared({ git_stats: true, threats: true }));

    expect(locked(html)).toEqual([]);
    expect(html).toContain("Shared with you by Blue team");
    expect(html).toContain("30 Nov 2026, 12:05 UTC");
    expect(html).toContain("Export PDF Report");
    expect(html).not.toContain("Scan Now");
    expect(html).not.toContain("Analysis history");
  });

  it("locks the statistics tab and never shows a number from it", () => {
    const html= render(shared({ git_stats: false, threats: true }), "team");

    expect(locked(html)).toEqual(["Team Dynamics &amp; Repository Hygiene"]);
    expect(html).toContain(DENIED);
    expect(html).not.toContain("Export PDF Report");
    expect(html).not.toMatch(/\b155\b|987|4321|Active contributors/i);
  });

  it("locks the diagram and the threats together, and opens on the tab the member may see", () => {
    const allowed= render(shared({ git_stats: true, threats: false }));
    const denied= render(shared({ git_stats: true, threats: false }), "dfd");

    expect(locked(allowed)).toHaveLength(2);
    expect(allowed).toContain("155");
    expect(allowed).not.toContain(DENIED);
    expect(denied).toContain(DENIED);
    expect(denied).not.toContain("Billing API");
  });

  it("finds the threats in the saved diagram, without reading the repository", () => {
    const request= vi.spyOn(globalThis, "fetch");
    const html= render(shared({ git_stats: true, threats: true }));

    expect(html).toContain("Billing API");
    expect(html).not.toContain("Analyzing threats");
    expect(request).not.toHaveBeenCalled();
  });

  it("says why there are no threats when no diagram was saved", () => {
    const result= shared({ git_stats: true, threats: true });
    const html= render({ ...result, snapshot: { ...result.snapshot!, dfd: null } });

    expect(html).toContain("there is nothing to find threats in");
  });

  it("links to the history only when the owner shares it", () => {
    expect(render(shared({ git_stats: true, threats: true }, { history: true }))).toContain('href="/shared/r1/history"');
    expect(render(shared({ git_stats: true, threats: true }, { history: true }), undefined, "s1")).toContain("Earlier analysis");
  });
});

describe("sharedPageOf", () => {
  it("has no page without a saved analysis", () => {
    expect(sharedPageOf(shared({ git_stats: true, threats: true }, { snapshot: null }))).toBeNull();
  });

  it("keeps the links of an earlier analysis inside it", () => {
    expect(sharedPageOf(shared({ git_stats: true, threats: true }, { history: true }), "s1")!.saved).toMatchObject({ base: "/shared/r1/history/s1", historyHref: "/shared/r1/history" });
  });
});
