import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { toGitAnalysis } from "@/lib/api/git-analysis";
import type { SavedDfd } from "@/lib/api/history";
import type { DfdGraph } from "@/lib/dfd/schema";
import { SavedAnalysisProvider, type SavedAnalysis } from "@/lib/saved-analysis";

let query = new URLSearchParams();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace() {} }),
  usePathname: () => "/repositories/o--r/history/snap-1",
  useSearchParams: () => query,
  useParams: () => ({ repoId: "o--r" }),
}));
vi.mock("next/image", () => ({ default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }) }));
vi.mock("@/components/history/analysis-recorder", () => ({ AnalysisRecorder: () => createElement("div", { "data-testid": "recorder" }) }));

import { DashboardView } from "./dashboard-view";

const evidence = { source: "code" as const, confidence: "high" as const, evidence: [{ file: "docker-compose.yml" }] };
const node = (id: string, kind: "process" | "data_store" | "external_entity", name: string, extra: object = {}) => ({ id, kind, name, provenance: evidence, ...extra });
const overview = {
  schema_version: "1", repository: { owner: "o", repo: "r", ref: null }, level: "overview",
  nodes: [node("process:api", "process", "Billing API"), node("data_store:db", "data_store", "Orders DB"), node("external_entity:gh", "external_entity", "GitHub")],
  edges: [{ id: "e1", source: "process:api", target: "data_store:db", label: "SQL", provenance: evidence }, { id: "e2", source: "process:api", target: "external_entity:gh", label: "HTTPS", provenance: evidence }],
  meta: { producer: "browser-overview", generated_at: "2026-11-30T12:00:00Z", inputs: ["docker-compose.yml"] },
} as unknown as DfdGraph;
const detail = { ...overview, level: "detail", meta: { producer: "backend-detail", generated_at: "2026-11-30T12:01:00Z", stats: { files_parsed: 4, files_found: 4, sampled: false } } } as unknown as DfdGraph;

const activity = {
  default_branch: "main", total_commits: 120, active_contributors: 4,
  contributors_window: { complete: true, commits_read: 120, since: "2026-01-01T00:00:00Z" }, bots_excluded: 1, median_pr_merge_time: 6.5, open_issues: 9,
  fetched_at: "2026-11-30T11:59:00Z", refresh_available_at: "2026-11-30T11:59:00Z", cached: true,
  raw_metrics: { commits_last_30d: 10, commits_last_90d: 30, commits_per_week_90d: 2, open_prs: 1, merged_prs_sampled: 5, stars: 7 },
  commit_sha: "abc1234def", contributors: [{ login: "ana", commits: 90, last_commit_at: "2026-11-29T10:00:00Z" }],
};
const analysis = toGitAnalysis("o/r", activity);

const saved = (dfd: SavedDfd | null): SavedAnalysis => ({
  id: "snap-1", base: "/repositories/o--r/history/snap-1", historyHref: "/repositories/o--r/history",
  savedAt: "2026-11-30T12:05:00Z", expiresAt: "2027-11-30T12:05:00Z", commitSha: "abc1234def", branch: "main", dfd,
});

const render = (value: SavedAnalysis, tab?: string) => {
  query = new URLSearchParams(tab ? `tab=${tab}` : "");
  return renderToStaticMarkup(
    <ToastProvider><SavedAnalysisProvider value={value}><DashboardView analysis={analysis} /></SavedAnalysisProvider></ToastProvider>,
  );
};

beforeEach(() => push.mockClear());

describe("the dashboard showing a saved analysis", () => {
  const out = render(saved({ overview, detail, partial: false }), "dfd");

  it("says it is a saved copy, from when, and for which commit", () => {
    expect(out).toContain("This is a saved copy");
    expect(out).toContain("30 Nov 2026, 12:05 UTC");
    expect(out).toContain("abc1234");
    expect(out).not.toContain("abc1234def");
    expect(out).toContain("30 Nov 2027");
  });

  it("is the same dashboard: same header, same tabs, same export", () => {
    expect(out).toContain('class="dashboard-heading"');
    expect(out).toContain("Export PDF Report");
    expect(out).toContain("Last scanned");
    expect(out.match(/role="tab"/g)).toHaveLength(3);
    expect(out).toContain("Inferred Architecture &amp; Data Flow Diagram");
  });

  it("has nothing to scan, and goes back to the history, not to the repositories", () => {
    expect(out).not.toContain("Scan Now");
    expect(out).toContain('aria-label="Back to the history"');
    expect(out).toMatch(/<a [^>]*href="\/repositories\/o--r\/history"[^>]*>.*Analysis history<\/a>/);
  });

  it("draws the diagram with the real diagram tab, from what was saved", () => {
    expect(out).toContain("dfd-preview");
    expect(out).toContain("Billing API");
    expect(out).toContain("Edit DFD in Full Canvas");
  });

  it("shows the same notices the live tab shows, which come from the overview and the code analysis", () => {
    expect(out).toContain("Inferred from 1 configuration file");
    expect(out).toContain("Combined with the code analysis (4 source files read)");
  });

  it("does not record anything: it is already a recording", () => {
    expect(out).not.toContain("recorder");
  });
});

describe("a saved analysis without the code detail", () => {
  it("shows the overview alone, as the live page does before the code is read, without a button to read it", () => {
    const out = render(saved({ overview, detail: null, partial: false }), "dfd");

    expect(out).toContain("Billing API");
    expect(out).toContain("Source code is not read here.");
    expect(out).not.toContain("Add code-level detail");
  });

  it("keeps the warning that some files could not be read", () => {
    expect(render(saved({ overview, detail: null, partial: true }), "dfd")).toContain("Some files could not be read");
  });
});

describe("a saved analysis whose diagram could not be built", () => {
  it("says so on the diagram tab instead of offering to try again", () => {
    const out = render(saved(null), "dfd");

    expect(out).toContain("Not available");
    expect(out).toContain("could not be built");
    expect(out).not.toContain("Try again");
    expect(out).not.toContain("Edit DFD in Full Canvas");
  });
});

describe("the other tabs", () => {
  it("shows the team and hygiene tab from the saved Git statistics, as it is live", () => {
    const out = render(saved({ overview, detail: null, partial: false }), "team");

    expect(out).toContain("Team activity");
    expect(out).toContain("Team Dynamics and Repository Hygiene");
  });
});

describe("the dashboard outside a saved analysis", () => {
  it("is exactly as before: scan, no banner, the recorder", () => {
    query = new URLSearchParams("tab=team");
    const out = renderToStaticMarkup(<ToastProvider><DashboardView analysis={analysis} /></ToastProvider>);

    expect(out).toContain("Scan Now");
    expect(out).not.toContain("saved copy");
    expect(out).toContain('aria-label="Back to repositories"');
    expect(out).toContain("recorder");
  });
});
