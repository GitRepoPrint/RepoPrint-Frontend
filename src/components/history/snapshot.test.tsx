import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SnapshotContent, type SnapshotContentProps } from "@/components/history/snapshot-content";
import type { SnapshotDetail } from "@/lib/api/history";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }), useParams: () => ({ repoId: "octo--app" }) }));
vi.mock("next/image", () => ({ default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }) }));

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);

const evidence = { source: "code" as const, confidence: "high" as const, evidence: [{ file: "app/main.py" }] };
const graph = {
  schema_version: "1" as const, repository: { owner: "octo", repo: "app", ref: null }, level: "detail" as const,
  nodes: [
    { id: "process:api", kind: "process" as const, name: "Billing API", technology: "FastAPI", path: "app/api", provenance: evidence },
    { id: "data_store:pg", kind: "data_store" as const, name: "Postgres", technology: "PostgreSQL", provenance: evidence },
    { id: "external_entity:gh", kind: "external_entity" as const, name: "GitHub", provenance: evidence },
  ],
  edges: [
    { id: "e1", source: "process:api", target: "data_store:pg", label: "SQL", provenance: evidence },
    { id: "e2", source: "process:api", target: "external_entity:gh", label: "HTTPS", provenance: evidence },
  ],
  meta: { producer: "backend-detail" as const, generated_at: "2026-11-30T12:00:00Z" },
};
const dfdSummary = { nodes: 3, edges: 2, flows: 1, processes: 1, dataStores: 1, externalEntities: 1, filesParsed: 12, routes: 3, sampled: false, languages: [{ name: "python", files: 10 }, { name: "typescript", files: 2 }] };
const gitSummary = { totalCommits: 120, activeContributors: 4, medianPrMergeTime: 6.5, openIssues: 9, ciPassing: true, license: "MIT", branches: 3 };
const activity = {
  default_branch: "main", total_commits: 120, active_contributors: 4,
  contributors_window: { complete: true, commits_read: 120, since: "2026-01-01T00:00:00Z" }, bots_excluded: 1, median_pr_merge_time: 6.5, open_issues: 9,
  fetched_at: "2026-11-30T11:59:00Z", refresh_available_at: "2026-11-30T11:59:00Z", cached: true,
  raw_metrics: { commits_last_30d: 10, commits_last_90d: 30, commits_per_week_90d: 2, open_prs: 1, merged_prs_sampled: 5, stars: 7 },
  commit_sha: "abc1234def", contributors: [{ login: "ana", commits: 90, last_commit_at: "2026-11-29T10:00:00Z" }],
};
const base = { id: "snap-1", schemaVersion: 1, createdAt: "2026-11-30T12:05:00Z", expiresAt: "2027-11-30T12:05:00Z", commitSha: "abc1234def", branch: "main" };
const dfdDetail: SnapshotDetail = { ...base, kind: "dfd", summary: dfdSummary, graph };
const gitDetail: SnapshotDetail = { ...base, kind: "git", summary: gitSummary, activity };

const content = (phase: SnapshotContentProps["phase"]) => html(createElement(SnapshotContent, { repository: "octo/app", slug: "octo--app", phase }));

describe("SnapshotContent header", () => {
  const out = content({ status: "ready", detail: gitDetail });

  it("says what this is and where it came from", () => {
    expect(out).toContain("<h1");
    expect(out).toContain("Saved analysis");
    expect(out).toContain("octo/app");
    expect(out).toContain("Git statistics");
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

describe("a git snapshot", () => {
  it("shows the team and hygiene view as it was", () => {
    const out = content({ status: "ready", detail: gitDetail });
    expect(out).toContain("Team activity");
    expect(out).toContain("Team Dynamics and Repository Hygiene");
  });
});

describe("a DFD snapshot", () => {
  const out = content({ status: "ready", detail: dfdDetail });

  it("shows the counts of what was found", () => {
    expect(out).toContain("Components");
    expect(out).toContain("Data flows");
    expect(out).toContain("Files parsed");
    expect(out).toContain(">12<");
    expect(out).toContain("python");
    expect(out).toContain("typescript");
  });

  it("draws the diagram", () => {
    expect(out).toContain("dfd-preview");
  });

  it("lists every component with its kind and technology", () => {
    for (const text of ["Billing API", "Postgres", "GitHub", "FastAPI", "PostgreSQL", "app/api"]) expect(out).toContain(text);
    expect(out).toContain("Process");
    expect(out).toContain("Data store");
    expect(out).toContain("External entity");
  });

  it("says when the repository was only sampled", () => {
    expect(content({ status: "ready", detail: { ...dfdDetail, summary: { ...dfdSummary, sampled: true } } as SnapshotDetail })).toContain("sampled");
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
