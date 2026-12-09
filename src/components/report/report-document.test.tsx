import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import voting from "@/lib/dfd/__fixtures__/voting-detail.json";
import { toGitAnalysis } from "@/lib/api/git-analysis";
import type { BackendActivity } from "@/lib/api/git-analysis";
import type { InstantReport } from "@/lib/api/types";
import { analyzable } from "@/lib/dfd/analysis-graph";
import type { DfdGraph } from "@/lib/dfd/schema";
import { analyzeLinddun, repositoryLinddunFindings } from "@/linddun";
import { analyzeStride, repositoryStrideFindings } from "@/stride";
import { DashboardReportDocument } from "./dashboard-report-document";
import { InstantReportDocument } from "./instant-report-document";
import { reportDfdFromGraph, reportDfdFromHook } from "./report-dfd";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }),
}));

const graph = voting as unknown as DfdGraph;
const stride = analyzeStride(analyzable(graph));
const linddun = analyzeLinddun(analyzable(graph), new Date("2026-11-15T10:30:00Z"));
const findings = [...repositoryStrideFindings(stride), ...repositoryLinddunFindings(linddun)];
const dfd = reportDfdFromGraph(graph, { strideReport: stride, linddunReport: linddun, findings });

const BODY: BackendActivity = {
  default_branch: "main",
  total_commits: 1200,
  active_contributors: 7,
  contributors_window: { complete: true, commits_read: 500, since: "2026-10-01T00:00:00Z" },
  bots_excluded: 0,
  median_pr_merge_time: 4.2,
  open_issues: 3,
  fetched_at: "2026-11-15T10:30:00Z",
  refresh_available_at: "2026-11-15T10:40:00Z",
  cached: false,
  raw_metrics: { commits_last_30d: 47, commits_last_90d: 140, commits_per_week_90d: 10.9, open_prs: 5, merged_prs_sampled: 12, stars: 9 },
  commit_sha: "a3f89c1d4e5b6a7c8d9e0f1a2b3c4d5e6f7a8b9c",
  license: { spdx_id: "MIT", name: "MIT License" },
  branches: { names: ["main", "dev"], total: 2, protected: ["main"], default_protected: true },
  ci: { provider: "GitHub Actions", conclusion: "success", passing: true, ran_at: "2026-11-14T09:00:00Z" },
  weekly_commits: [1, 2, 3],
  punch_card: Array.from({ length: 7 }, () => Array(24).fill(0)),
  recent_prs: [{ number: 7, hours: 3 }],
  contributors: [{ login: "ana-dev", commits: 40, last_commit_at: "2026-11-14T09:00:00Z", review_participation: 66.7 }],
};

const analysis = { ...toGitAnalysis("dockersamples/example-voting-app", BODY), findings };

describe("dashboard report of a real repository", () => {
  const printed = renderToStaticMarkup(
    <DashboardReportDocument
      analysis={analysis}
      branch="main"
      stride={{ status: "ready", report: stride, error: null }}
      linddun={{ status: "ready", report: linddun, error: null }}
      dfd={dfd}
      dismissed={{ stride: 2, linddun: 0 }}
    />,
  );

  it("has something to analyze", () => {
    expect(stride.threats.length).toBeGreaterThan(0);
    expect(linddun.threats.length + linddun.review.length).toBeGreaterThan(0);
    expect(dfd.status).toBe("ready");
  });

  it("summarizes every analysis", () => {
    expect(printed).toContain(`${stride.threats.length} security threats detected (STRIDE)`);
    expect(printed).toContain(`${linddun.threats.length} privacy threat`);
    expect(printed).toContain("2 findings marked as false positive are excluded from this report.");
    expect(printed).toContain("2 threats marked as false positive are not listed.");
    expect(printed).not.toMatch(/<p[^>]*>Not available<\/p>/);
  });

  it("lists the STRIDE threats with their evidence and the mitigations", () => {
    const first = stride.threats[0];
    expect(printed).toContain(`[${first.threat_id}] ${first.title}`);
    expect(printed).toContain(first.rating_source.id);
    expect(printed).toContain(first.mitigation);
    expect(printed).toContain("Applies to:");
  });

  it("lists the LINDDUN threats and the cards to review", () => {
    for (const t of linddun.threats.slice(0, 3)) expect(printed).toContain(`[${t.threat_id}] ${t.title}`);
    if (linddun.review.length) expect(printed).toContain(`LINDDUN GO cards to review (${linddun.review.length})`);
  });

  it("draws the inferred DFD and lists its components and flows", () => {
    if (dfd.status !== "ready") throw new Error("no DFD");
    expect(printed).toContain("formal-live-dfd");
    expect(printed).toContain("<svg");
    expect(printed).toContain("Components");
    expect(printed).toContain("Data flows");
    for (const node of dfd.model.nodes) expect(printed).toContain(node.code);
  });

  it("keeps the Git data, without contributor names", () => {
    expect(printed).toContain("47 commits in the last 30 days");
    expect(printed).toContain("140 commits in the last 90 days · 7 active contributors");
    expect(printed).toContain("Contributor 1 (40 commits)");
    expect(printed).not.toContain("ana-dev");
    expect(printed).toContain("MIT License");
    expect(printed).toContain("(GitHub Actions)");
  });

  it("says when an analysis was still running or failed", () => {
    const pending = renderToStaticMarkup(
      <DashboardReportDocument
        analysis={analysis}
        branch="main"
        stride={{ status: "loading", report: null, error: null }}
        linddun={{ status: "error", report: null, error: "GitHub rate limit" }}
        dfd={{ status: "loading" }}
      />,
    );
    expect(pending).toContain("The STRIDE analysis was still running when this report was generated.");
    expect(pending).toContain("The LINDDUN analysis could not run: GitHub rate limit");
    expect(pending).toContain("The data flow diagram was still being inferred when this report was generated.");
  });
});

describe("report DFD from the dashboard hook", () => {
  it("passes loading and errors through and says when the code is still being read", () => {
    const reports = { findings: [] };
    expect(reportDfdFromHook({ dfd: { status: "loading" }, detail: { status: "idle" } }, reports)).toEqual({ status: "loading" });
    expect(reportDfdFromHook({ dfd: { status: "error", message: "x" }, detail: { status: "idle" } }, reports)).toEqual({ status: "error", message: "x" });
    const ready = reportDfdFromHook(
      { dfd: { status: "ready", model: { nodes: [], flows: [], edges: [] }, graph, partial: true, cached: false, fetchedAt: "" }, detail: { status: "loading", fraction: 0.5 } },
      reports,
    );
    expect(ready).toMatchObject({ status: "ready", partial: true, readingCode: true });
  });
});

describe("instant report", () => {
  const report: InstantReport = {
    repository: "dockersamples/example-voting-app",
    branch: "main",
    analyzedAt: "2026-11-15T10:30:00Z",
    commitsPerMonth: 10,
    prMergeHours: 5,
    activity: {
      fetchedAt: "2026-11-15T10:30:00Z",
      refreshAvailableAt: "2026-11-15T10:40:00Z",
      cached: false,
      status: "active",
      commitsLast90d: 31,
      lastCommitAt: "2026-11-14T09:00:00Z",
      facts: { stars: 5000, forks: 9000, license: "Apache License 2.0", createdAt: "2016-06-01T00:00:00Z", openIssuesAndPrs: 12 },
      requests: [],
    },
  };
  const printed = renderToStaticMarkup(<InstantReportDocument report={report} strideReport={stride} linddunReport={linddun} dfd={dfd} />);

  it("includes the DFD, the STRIDE mitigations and the Git activity", () => {
    expect(printed).toContain("formal-live-dfd");
    expect(printed).toContain(stride.threats[0].mitigation);
    expect(printed).toContain("31 commits in the last 90 days");
    expect(printed).toContain("Apache License 2.0");
  });
});
