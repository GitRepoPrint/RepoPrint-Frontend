import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SnapshotContent, type SnapshotContentProps } from "@/components/history/snapshot-content";
import { TABS } from "@/components/dashboard/dashboard-view";
import type { SnapshotDetail } from "@/lib/api/history";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }), useParams: () => ({ repoId: "octo--app" }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/x" }));
vi.mock("next/image", () => ({ default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }) }));
// O canvas (React Flow) só se desenha no navegador: aqui basta saber que o ecrã o pede
vi.mock("next/dynamic", () => ({ default: () => function SavedCanvasStub() { return createElement("div", { "data-testid": "saved-canvas" }); } }));

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);

const evidence = { source: "code" as const, confidence: "high" as const, evidence: [{ file: "app/main.py" }] };
const node = (id: string, kind: "process" | "data_store" | "external_entity", name: string, extra: object = {}) => ({ id, kind, name, provenance: evidence, ...extra });
const graph = {
  schema_version: "1" as const, repository: { owner: "octo", repo: "app", ref: null }, level: "detail" as const,
  nodes: [node("process:api", "process", "Billing API", { technology: "FastAPI", path: "app/api" }), node("data_store:pg", "data_store", "Postgres", { technology: "PostgreSQL" }), node("external_entity:gh", "external_entity", "GitHub")],
  edges: [
    { id: "e1", source: "process:api", target: "data_store:pg", label: "SQL", provenance: evidence },
    { id: "e2", source: "process:api", target: "external_entity:gh", label: "HTTPS", provenance: evidence },
  ],
  meta: { producer: "combined" as const, generated_at: "2026-11-30T12:00:00Z" },
};
const dfdSummary = { nodes: 3, edges: 2, flows: 1, processes: 1, dataStores: 1, externalEntities: 1, filesParsed: 12, routes: 3, sampled: false, languages: [] };
const gitSummary = { totalCommits: 120, activeContributors: 4, medianPrMergeTime: 6.5, openIssues: 9, ciPassing: true, license: "MIT", branches: 3 };
const activity = {
  default_branch: "main", total_commits: 120, active_contributors: 4,
  contributors_window: { complete: true, commits_read: 120, since: "2026-01-01T00:00:00Z" }, bots_excluded: 1, median_pr_merge_time: 6.5, open_issues: 9,
  fetched_at: "2026-11-30T11:59:00Z", refresh_available_at: "2026-11-30T11:59:00Z", cached: true,
  raw_metrics: { commits_last_30d: 10, commits_last_90d: 30, commits_per_week_90d: 2, open_prs: 1, merged_prs_sampled: 5, stars: 7 },
  commit_sha: "abc1234def", contributors: [{ login: "ana", commits: 90, last_commit_at: "2026-11-29T10:00:00Z" }],
};
const base = { id: "snap-1", schemaVersion: 1, createdAt: "2026-11-30T12:05:00Z", expiresAt: "2027-11-30T12:05:00Z", commitSha: "abc1234def", branch: "main" };
const both: SnapshotDetail = { ...base, parts: { dfd: dfdSummary, git: gitSummary }, dfd: graph, git: activity };
const onlyGit: SnapshotDetail = { ...base, parts: { git: gitSummary }, dfd: null, git: activity };
const onlyDfd: SnapshotDetail = { ...base, parts: { dfd: dfdSummary }, dfd: graph, git: null };

const content = (phase: SnapshotContentProps["phase"], tab?: SnapshotContentProps["defaultTab"]) =>
  html(createElement(SnapshotContent, { repository: "octo/app", slug: "octo--app", phase, defaultTab: tab }));

describe("the saved page header", () => {
  const out = content({ status: "ready", detail: both });

  it("says what this is and where it came from", () => {
    expect(out).toContain("<h1");
    expect(out).toContain("Saved analysis");
    expect(out).toContain("octo/app");
    expect(out).toContain("30 Nov 2026, 12:05 UTC");
    expect(out).toContain("abc1234");
    expect(out).not.toContain("abc1234def");
    expect(out).toContain("main");
    expect(out).toContain("30 Nov 2027");
  });

  it("makes clear it is a frozen copy and links back to the list", () => {
    expect(out).toContain("saved copy");
    expect(out).toContain('href="/repositories/octo--app/history"');
    expect(out).toContain('aria-label="Back to the history"');
  });
});

describe("the saved page is the whole dashboard, as it was", () => {
  it("has the same tabs as the dashboard, with the same names in the same order", () => {
    const out = content({ status: "ready", detail: both });
    const labels = [...out.matchAll(/role="tab"[^>]*>([^<]*)</g)].map((m) => m[1].replace(/&amp;/g, "&"));
    expect(labels).toEqual(TABS.map((tab) => tab.label));
  });

  it("opens on the diagram when there is one", () => {
    const out = content({ status: "ready", detail: both });
    expect(out).toMatch(/aria-selected="true"[^>]*data-state="active"[^>]*>Inferred Architecture/);
  });

  it("opens on the team view when there is no diagram", () => {
    const out = content({ status: "ready", detail: onlyGit });
    expect(out).toMatch(/aria-selected="true"[^>]*data-state="active"[^>]*>Team Dynamics/);
  });

  it("shows the whole diagram, with the same controls as the live page, not a short preview", () => {
    const out = content({ status: "ready", detail: both }, "dfd");
    expect(out).toContain('aria-label="What the diagram shows"');
    for (const mode of ["Main flow", "Choose components", "Whole diagram"]) expect(out).toContain(mode);
    expect(out).toContain("saved-canvas");
    expect(out).not.toContain("dfd-preview");
  });

  it("shows the team and hygiene view as it was", () => {
    const out = content({ status: "ready", detail: both }, "team");
    expect(out).toContain("Team activity");
    expect(out).toContain("Team Dynamics and Repository Hygiene");
  });

  it("keeps the threat modeling tab, saying it is not available yet", () => {
    const out = content({ status: "ready", detail: both }, "threats");
    expect(out).toContain("Not available");
    expect(out).toContain("Threat Modeling");
  });

  it("says so when the diagram could not be saved", () => {
    const out = content({ status: "ready", detail: onlyGit }, "dfd");
    expect(out).toContain("Not available");
    expect(out).toContain("diagram");
    expect(out).not.toContain("saved-canvas");
  });

  it("says so when the Git statistics could not be saved", () => {
    const out = content({ status: "ready", detail: onlyDfd }, "team");
    expect(out).toContain("Not available");
    expect(out).not.toContain("Team activity");
  });
});

describe("other states", () => {
  it("shows a skeleton while loading, announced once", () => {
    const out = content({ status: "loading" });
    expect(out).toContain('aria-busy="true"');
    expect(out.match(/Loading the saved analysis/g)).toHaveLength(1);
    expect(out).toContain('aria-hidden="true"');
  });

  it("explains a failure, with a way back to the list", () => {
    const out = content({ status: "failed", message: "This saved analysis no longer exists. It may have been deleted or expired." });
    expect(out).toContain('role="alert"');
    expect(out).toContain("This saved analysis did not load");
    expect(out).toContain("no longer exists");
    expect(out).toContain('href="/repositories/octo--app/history"');
  });

  it("asks to associate the repository first when it is not the user's", () => {
    const out = content({ status: "not-associated" });
    expect(out).toContain("Associate this repository first");
    expect(out).toContain('href="/repositories"');
  });
});
