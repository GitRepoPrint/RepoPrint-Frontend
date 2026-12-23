import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HistoryContent, type HistoryContentProps } from "@/components/history/history-content";
import { HistorySkeleton } from "@/components/history/history-skeleton";
import { HistoryTable } from "@/components/history/history-table";
import type { SnapshotSummary } from "@/lib/api/history";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }), useParams: () => ({ repoId: "octo--app" }) }));

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);

const dfd = { nodes: 4, edges: 2, flows: 1, processes: 2, dataStores: 1, externalEntities: 1, filesParsed: 12, routes: 3, sampled: false, languages: [] };
const git = { totalCommits: 120, activeContributors: 4, medianPrMergeTime: 6.5, openIssues: 9, ciPassing: true, license: "MIT", branches: 3 };
const full: SnapshotSummary = { id: "snap-full", schemaVersion: 1, createdAt: "2026-11-30T12:00:00Z", expiresAt: "2027-11-30T12:00:00Z", commitSha: "abcdef1234567890", branch: "main", parts: { dfd, git } };
const gitOnly: SnapshotSummary = { id: "snap-git", schemaVersion: 1, createdAt: "2026-11-29T10:00:00Z", expiresAt: "2027-11-29T10:00:00Z", commitSha: null, branch: null, parts: { git } };

const noop = async () => {};
const content = (overrides: Partial<HistoryContentProps> = {}) =>
  html(createElement(HistoryContent, { repository: "octo/app", slug: "octo--app", phase: { status: "ready", snapshots: [full, gitOnly] }, onDelete: noop, onRetry: () => {}, ...overrides }));

describe("HistoryTable", () => {
  const out = html(<HistoryTable snapshots={[full, gitOnly]} base="/repositories/octo--app/history" onDelete={noop} />);

  it("has the column headers", () => {
    for (const header of ["Saved", "Commit", "Analysis", "Expires"]) expect(out).toContain(`>${header}<`);
  });

  it("shows each entry with its date, commit, branch, and a line for each part it has", () => {
    expect(out).toContain("30 Nov 2026, 12:00 UTC");
    expect(out).toContain("abcdef1");
    expect(out).not.toContain("abcdef1234567890");
    expect(out).toContain("main");
    expect(out).toContain("4 components · 2 connections · 12 files read");
    expect(out.match(/120 commits · 4 contributors · 9 open issues/g)).toHaveLength(2);
    expect(out).toContain("30 Nov 2027");
  });

  it("does not show separate types: there is just one kind of entry", () => {
    expect(out).not.toContain("Data flow diagram");
    expect(out).not.toContain("Git statistics");
  });

  it("links each entry to its saved page and offers a delete button that names it", () => {
    expect(out).toContain('href="/repositories/octo--app/history/snap-full"');
    expect(out).toContain('href="/repositories/octo--app/history/snap-git"');
    expect(out).toContain('aria-label="Delete the analysis saved on 30 Nov 2026, 12:00 UTC"');
  });
});

describe("HistoryContent", () => {
  it("names the repository and the page, and links back to the dashboard", () => {
    const out = content();
    expect(out).toContain("<h1");
    expect(out).toContain("Analysis history");
    expect(out).toContain("octo/app");
    expect(out).toContain('aria-label="Back to the repository dashboard"');
    expect(out).toContain('href="/repositories/octo--app"');
  });

  it("explains that it fills itself in", () => {
    expect(content()).toContain("saved automatically");
  });

  it("has no save button, no type tabs and no filter: everything is in one list", () => {
    const out = content();
    expect(out).not.toContain("Save snapshot");
    expect(out).not.toContain('role="tab"');
    expect(out).not.toContain("STRIDE");
    expect(out).toContain("snap-full");
    expect(out).toContain("snap-git");
  });

  it("counts the entries", () => {
    expect(content()).toMatch(/2 saved analyses/);
    expect(content({ phase: { status: "ready", snapshots: [full] } })).toMatch(/1 saved analysis(?!es)/);
  });

  it("says there is nothing yet, and how it gets filled, instead of showing an empty table", () => {
    const out = content({ phase: { status: "ready", snapshots: [] } });
    expect(out).toContain("No saved analyses yet");
    expect(out).toContain("saved automatically when you open this repository");
    expect(out).not.toContain("<table");
  });

  it("shows a skeleton while loading, announced once and marked busy", () => {
    const out = content({ phase: { status: "loading" } });
    expect(out).toContain('aria-busy="true"');
    expect(out.match(/Loading the history/g)).toHaveLength(1);
    expect(out).toContain('aria-hidden="true"');
  });

  it("explains a failure and offers to retry", () => {
    const out = content({ phase: { status: "failed", message: "The history is not available right now. Try again later." } });
    expect(out).toContain('role="alert"');
    expect(out).toContain("The history did not load");
    expect(out).toContain("The history is not available right now. Try again later.");
    expect(out).toContain("Try again");
  });

  it("asks to associate the repository first when it is not one of the user's", () => {
    const out = content({ phase: { status: "not-associated" } });
    expect(out).toContain("Associate this repository first");
    expect(out).toContain('href="/repositories"');
    expect(out).not.toContain("<table");
  });
});

describe("HistorySkeleton", () => {
  it("uses the real heading text and is announced once", () => {
    const out = html(createElement(HistorySkeleton));
    expect(out).toContain("Analysis history");
    expect(out.match(/Loading the history/g)).toHaveLength(1);
    expect(out).toContain('aria-busy="true"');
  });
});
