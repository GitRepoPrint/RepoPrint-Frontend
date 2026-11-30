import { describe, expect, it } from "vitest";
import type { SnapshotSummary } from "@/lib/api/history";
import { describeSummary, formatExpires, formatSavedAt, shortCommit } from "./history-format";

const dfd= { nodes: 4, edges: 2, flows: 1, processes: 2, dataStores: 1, externalEntities: 1, filesParsed: 12, routes: 3, sampled: false, languages: [] };
const git= { totalCommits: 120, activeContributors: 4, medianPrMergeTime: 6.5, openIssues: 9, ciPassing: true, license: "MIT", branches: 3 };
const base= { id: "a", schemaVersion: 1, createdAt: "2026-11-30T12:00:00Z", expiresAt: "2027-11-30T12:00:00Z", commitSha: null, branch: null };

describe("describeSummary", () => {
  it("summarizes a DFD with its counts", () => {
    expect(describeSummary({ ...base, kind: "dfd", summary: dfd })).toBe("4 nodes · 2 edges · 12 files parsed");
  });

  it("says when the DFD came from a sample of the repository", () => {
    expect(describeSummary({ ...base, kind: "dfd", summary: { ...dfd, sampled: true } })).toBe("4 nodes · 2 edges · 12 files parsed (sampled)");
  });

  it("uses singular words for one", () => {
    expect(describeSummary({ ...base, kind: "dfd", summary: { ...dfd, nodes: 1, edges: 1, filesParsed: 1 } })).toBe("1 node · 1 edge · 1 file parsed");
  });

  it("summarizes git statistics with the headline numbers", () => {
    expect(describeSummary({ ...base, kind: "git", summary: git })).toBe("120 commits · 4 contributors · 9 open issues");
    expect(describeSummary({ ...base, kind: "git", summary: { ...git, totalCommits: 1, activeContributors: 1, openIssues: 1 } })).toBe("1 commit · 1 contributor · 1 open issue");
  });

  it("is typed for the snapshots the client returns", () => {
    const snapshot: SnapshotSummary= { ...base, kind: "git", summary: git };
    expect(describeSummary(snapshot)).toContain("commits");
  });
});

describe("dates and commits", () => {
  it("formats the moment a snapshot was saved in UTC", () => {
    expect(formatSavedAt("2026-11-30T12:05:00Z")).toBe("30 Nov 2026, 12:05 UTC");
  });

  it("formats the expiry as a plain date", () => {
    expect(formatExpires("2027-11-30T12:00:00Z")).toBe("30 Nov 2027");
  });

  it("shortens a commit to seven characters and shows a dash when there is none", () => {
    expect(shortCommit("abcdef1234567890")).toBe("abcdef1");
    expect(shortCommit("abc")).toBe("abc");
    expect(shortCommit(null)).toBe("—");
  });
});
