import { describe, expect, it } from "vitest";
import type { SnapshotParts } from "@/lib/api/history";
import { describeParts, formatExpires, formatSavedAt, shortCommit } from "./history-format";

const dfd= { nodes: 4, edges: 2, flows: 1, processes: 2, dataStores: 1, externalEntities: 1, filesParsed: 12, routes: 3, sampled: false, languages: [] };
const git= { totalCommits: 120, activeContributors: 4, medianPrMergeTime: 6.5, openIssues: 9, ciPassing: true, license: "MIT", branches: 3 };

describe("describeParts", () => {
  it("summarizes the diagram and the Git statistics in two short lines", () => {
    expect(describeParts({ dfd, git })).toEqual(["4 components · 2 connections · 12 files read", "120 commits · 4 contributors · 9 open issues"]);
  });

  it("uses singular words for one", () => {
    expect(describeParts({ dfd: { ...dfd, nodes: 1, edges: 1, filesParsed: 1 }, git: { ...git, totalCommits: 1, activeContributors: 1, openIssues: 1 } }))
      .toEqual(["1 component · 1 connection · 1 file read", "1 commit · 1 contributor · 1 open issue"]);
  });

  it("says when the diagram came from a sample of the repository", () => {
    expect(describeParts({ dfd: { ...dfd, sampled: true } })[0]).toBe("4 components · 2 connections · 12 files read (sampled)");
  });

  it("only mentions the parts the entry has", () => {
    expect(describeParts({ git } as SnapshotParts)).toEqual(["120 commits · 4 contributors · 9 open issues"]);
    expect(describeParts({ dfd } as SnapshotParts)).toEqual(["4 components · 2 connections · 12 files read"]);
  });
});

describe("dates and commits", () => {
  it("formats the moment an entry was saved in UTC", () => {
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
