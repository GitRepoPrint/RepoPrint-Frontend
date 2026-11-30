import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HistoryContent, type HistoryContentProps } from "@/components/history/history-content";
import { HistorySkeleton } from "@/components/history/history-skeleton";
import { HistoryTable } from "@/components/history/history-table";
import { SaveSnapshotDialog } from "@/components/history/save-snapshot-dialog";
import type { SnapshotSummary } from "@/lib/api/history";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }), useParams: () => ({ repoId: "octo--app" }) }));

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);

const dfd = { nodes: 4, edges: 2, flows: 1, processes: 2, dataStores: 1, externalEntities: 1, filesParsed: 12, routes: 3, sampled: false, languages: [] };
const git = { totalCommits: 120, activeContributors: 4, medianPrMergeTime: 6.5, openIssues: 9, ciPassing: true, license: "MIT", branches: 3 };
const graphRow: SnapshotSummary = { id: "snap-dfd", kind: "dfd", schemaVersion: 1, createdAt: "2026-11-29T10:00:00Z", expiresAt: "2027-11-29T10:00:00Z", commitSha: "abcdef1234567890", branch: "main", summary: dfd };
const gitRow: SnapshotSummary = { id: "snap-git", kind: "git", schemaVersion: 1, createdAt: "2026-11-30T12:00:00Z", expiresAt: "2027-11-30T12:00:00Z", commitSha: null, branch: null, summary: git };

const noop = async () => {};
const content = (overrides: Partial<HistoryContentProps> = {}) =>
  html(createElement(HistoryContent, { repository: "octo/app", slug: "octo--app", phase: { status: "ready", snapshots: [gitRow, graphRow] }, onSave: noop, onDelete: noop, onRetry: () => {}, ...overrides }));

describe("HistoryTable", () => {
  const out = html(<HistoryTable snapshots={[gitRow, graphRow]} slug="octo--app" onDelete={noop} />);

  it("has the column headers", () => {
    for (const header of ["Saved", "Type", "Commit", "Summary", "Expires"]) expect(out).toContain(`>${header}<`);
  });

  it("shows each snapshot with its type, commit, branch and summary", () => {
    expect(out).toContain("Git statistics");
    expect(out).toContain("Data flow diagram");
    expect(out).toContain("30 Nov 2026, 12:00 UTC");
    expect(out).toContain("abcdef1");
    expect(out).not.toContain("abcdef1234567890");
    expect(out).toContain("main");
    expect(out).toContain("120 commits · 4 contributors · 9 open issues");
    expect(out).toContain("4 nodes · 2 edges · 12 files parsed");
    expect(out).toContain("29 Nov 2027");
  });

  it("links each row to its snapshot and offers a delete button that names the snapshot", () => {
    expect(out).toContain('href="/repositories/octo--app/history/snap-git"');
    expect(out).toContain('href="/repositories/octo--app/history/snap-dfd"');
    expect(out).toContain('aria-label="Delete the Git statistics saved on 30 Nov 2026, 12:00 UTC"');
  });
});

describe("SaveSnapshotDialog", () => {
  it("offers a Save snapshot button and keeps the dialog closed", () => {
    const out = html(<SaveSnapshotDialog onSave={noop} />);
    expect(out).toContain("Save snapshot");
    expect(out).toContain('aria-haspopup="dialog"');
    expect(out).not.toContain("Run the selected analyses");
  });

  it("can be disabled while nothing can be saved", () => {
    expect(html(<SaveSnapshotDialog onSave={noop} disabled />)).toContain("disabled");
  });
});

describe("HistoryContent", () => {
  it("names the repository and the page", () => {
    const out = content();
    expect(out).toContain("<h1");
    expect(out).toContain("Analysis history");
    expect(out).toContain("octo/app");
    expect(out).toContain('aria-label="Back to the repository dashboard"');
    expect(out).toContain('href="/repositories/octo--app"');
  });

  it("lists the snapshots with a tab per kind, each with its count, and STRIDE/LINDDUN marked as coming soon", () => {
    const out = content();
    expect(out).toContain("Git statistics");
    expect(out.match(/role="tab"/g)).toHaveLength(5);
    expect(out).toMatch(/All[^<]*<[^>]*>2</);
    for (const reserved of ["STRIDE security analysis", "LINDDUN privacy analysis"]) {
      expect(out).toContain(reserved);
    }
    expect(out.match(/Soon/g)).toHaveLength(2);
    expect(out).toContain("snap-git");
    expect(out).toContain("snap-dfd");
  });

  it("filters by kind", () => {
    const out = content({ defaultFilter: "dfd" });
    expect(out).toContain("snap-dfd");
    expect(out).not.toContain("snap-git");
  });

  it("explains an empty filter instead of showing an empty table", () => {
    const out = content({ defaultFilter: "git", phase: { status: "ready", snapshots: [graphRow] } });
    expect(out).toContain("No Git statistics saved yet");
    expect(out).not.toContain("<table");
  });

  it("invites the user to save the first snapshot when there is none", () => {
    const out = content({ phase: { status: "ready", snapshots: [] } });
    expect(out).toContain("No saved analyses yet");
    expect(out).toContain("Save snapshot");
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
    expect(out).toContain("disabled");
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
