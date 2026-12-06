import { describe, expect, it } from "vitest";
import type { SnapshotDetail } from "@/lib/api/history";
import type { DfdGraph } from "@/lib/dfd/schema";
import { savedPageOf } from "./saved-page";

const graph = { schema_version: "1", repository: { owner: "o", repo: "r", ref: null }, level: "overview", nodes: [], edges: [], meta: { producer: "browser-overview", generated_at: "2026-11-30T12:00:00Z" } } as unknown as DfdGraph;
const activity = {
  default_branch: "main", total_commits: 120, active_contributors: 4,
  contributors_window: { complete: true, commits_read: 120, since: "2026-01-01T00:00:00Z" }, bots_excluded: 1, median_pr_merge_time: 6.5, open_issues: 9,
  fetched_at: "2026-11-30T11:59:00Z", refresh_available_at: "2026-11-30T11:59:00Z", cached: true,
  raw_metrics: { commits_last_30d: 10, commits_last_90d: 30, commits_per_week_90d: 2, open_prs: 1, merged_prs_sampled: 5, stars: 7 },
  commit_sha: "abc1234def",
};
const detail: SnapshotDetail = {
  id: "snap-1", schemaVersion: 1, createdAt: "2026-11-30T12:05:00Z", expiresAt: "2027-11-30T12:05:00Z", commitSha: "abc1234def", branch: "main",
  parts: {}, dfd: { overview: graph, detail: null, partial: true }, git: activity,
};

describe("savedPageOf", () => {
  it("builds the very same analysis the live page builds from the Git statistics", () => {
    const page = savedPageOf("o/r", "o--r", detail)!;

    expect(page.analysis.repository).toBe("o/r");
    expect(page.analysis.source).toBe("git");
    expect(page.analysis.commit).toBe("abc1234");
    expect(page.analysis.defaultBranch).toBe("main");
    expect(page.analysis.team.commits30d).toBe(10);
  });

  it("says where the saved copy lives, so its buttons and links stay inside it", () => {
    const { saved } = savedPageOf("o/r", "o--r", detail)!;

    expect(saved.id).toBe("snap-1");
    expect(saved.base).toBe("/repositories/o--r/history/snap-1");
    expect(saved.historyHref).toBe("/repositories/o--r/history");
  });

  it("carries what was saved: when, until when, the commit, the branch and the diagram", () => {
    const { saved } = savedPageOf("o/r", "o--r", detail)!;

    expect(saved).toMatchObject({ savedAt: "2026-11-30T12:05:00Z", expiresAt: "2027-11-30T12:05:00Z", commitSha: "abc1234def", branch: "main" });
    expect(saved.dfd).toEqual({ overview: graph, detail: null, partial: true });
  });

  it("has no diagram when none was saved", () => {
    expect(savedPageOf("o/r", "o--r", { ...detail, dfd: null })!.saved.dfd).toBeNull();
  });

  it("is nothing without the Git statistics, because the page cannot be drawn without them", () => {
    expect(savedPageOf("o/r", "o--r", { ...detail, git: null })).toBeNull();
  });
});
