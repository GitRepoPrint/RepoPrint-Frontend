import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DashboardReportDocument } from "@/components/report/dashboard-report-document";
import { toGitAnalysis } from "@/lib/api/git-analysis";
import type { BackendActivity } from "@/lib/api/git-analysis";
import { DashboardHeader } from "./dashboard-header";
import { NotAvailableCard } from "./not-available-card";
import { TeamTab } from "./team-tab";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }),
}));

const BODY: BackendActivity= {
  default_branch: "main",
  total_commits: 1200,
  active_contributors: 7,
  contributors_window: { complete: false, commits_read: 500, since: "2026-10-01T00:00:00Z" },
  bots_excluded: 0,
  median_pr_merge_time: 4.2,
  open_issues: 3,
  fetched_at: "2026-11-15T10:30:00Z",
  refresh_available_at: "2026-11-15T10:40:00Z",
  cached: false,
  raw_metrics: { commits_last_30d: 47, commits_last_90d: 140, commits_per_week_90d: 10.9, open_prs: 5, merged_prs_sampled: 12, stars: 9 },
  commit_sha: "a3f89c1d4e5b6a7c8d9e0f1a2b3c4d5e6f7a8b9c",
  license: { spdx_id: "MIT", name: "MIT License" },
  branches: { names: ["main", "dev", "old"], total: 3, protected: ["main", "dev"], default_protected: true },
  ci: { provider: "GitHub Actions", conclusion: "failure", passing: false, ran_at: "2026-11-14T09:00:00Z" },
  weekly_commits: [1, 2, 3],
  punch_card: Array.from({ length: 7 }, () => Array(24).fill(0)),
  recent_prs: [{ number: 7, hours: 3 }],
  contributors: [
    { login: "ana-dev", commits: 40, last_commit_at: "2026-11-14T09:00:00Z", review_participation: 66.7 },
    { login: null, commits: 12, last_commit_at: "2026-11-02T18:30:00Z" },
  ],
};

const html= (body: BackendActivity) => renderToStaticMarkup(<TeamTab analysis={toGitAnalysis("org/repo", body)} />);

describe("team tab with GitHub data", () => {
  const page= html(BODY);

  it("shows the real numbers", () => {
    expect(page).toContain("At least 7 active contributors");
    expect(page).toContain("<strong>11</strong>");
    expect(page).toContain("<strong>4.2h</strong>");
    expect(page).toContain("Median of 12 merged PRs, from the last 100 closed");
    expect(page).toContain("MIT License");
    expect(page).toContain("Failing");
    expect(page).toContain("Protected");
    expect(page).toContain("<code>dev</code>");
    expect(page).toContain("1 other branches");
    expect(page).toContain("Average of 2 commits per week over the last 3 weeks");
  });

  it("lists the contributors with the real commit counts", () => {
    expect(page).toContain("<strong>ana-dev</strong><small>Last commit 14 Nov 2026</small>");
    expect(page).toContain("Unlinked author");
    expect(page).toContain("<td>40</td>");
    expect(page).toContain("Top 2 of at least 7 contributors. Commits since 1 Oct 2026, from the 500 most recent commits. Bots are excluded.");
    expect(page).not.toContain("secret");
  });

  it("shows the review participation bar when it exists", () => {
    expect(page).toContain("<strong>67%</strong>");
    expect(page).toContain("width:67%");
  });

  it("has no GIT DATA box and captions the approximate numbers instead", () => {
    for (const text of ["GIT DATA", "How these numbers are measured", "data-notes"]) expect(page).not.toContain(text);
    expect(page).toContain("Last 90 days");
    expect(page).toContain("Commits and pull request reviews in the last 90 days.");
    expect(page).toContain("Charts use only the 500 most recent commits, back to 1 Oct 2026.");
  });

  it("has no hygiene grade and no Code Owners", () => {
    for (const text of ["Git hygiene grade", "hygiene-grade", "Code Owners", "/ 100"]) expect(page).not.toContain(text);
  });

  it("says Not available where GitHub gives nothing", () => {
    expect(page).toContain("<td>Not available</td><td>Not available</td>");
    expect(page).toContain("Test coverage: Not available");
    expect(page).toContain("Commercial use: Not available");
    expect(page).toMatch(/Rules<\/dt><dd>Not available<\/dd>/);
  });

  it("does not invent a score, owners or coverage", () => {
    expect(page).not.toContain("Enforced");
    expect(page).not.toContain("OSI approved");
    expect(page).not.toContain("Allows commercial use");
  });

  it("degrades when the optional blocks are missing", () => {
    const bare= html({ ...BODY, contributors: [], license: null, branches: null, ci: null, weekly_commits: null, punch_card: null, recent_prs: [], median_pr_merge_time: null });

    expect(bare).toContain('colSpan="4">Not available</td>');
    expect(bare).not.toContain("team-table-note");
    expect(bare).toContain("No license found");
    expect(bare).toContain("<strong>N/A</strong>");
    expect(bare.match(/chart-unavailable/g)?.length ?? 0).toBeGreaterThanOrEqual(1);
    expect(bare).toContain("Not available");
  });
});

describe("branch rules in the team tab", () => {
  const rules= { branch: "main", protected: true, pull_request_required: true, required_approvals: 2, required_checks: ["ci"], force_push_blocked: true, deletion_blocked: false };

  it("lists what the branch enforces", () => {
    const page= html({ ...BODY, branch_rules: rules });

    expect(page).toContain("Pull request required");
    expect(page).toContain("2 approvals required");
    expect(page).toContain("Required checks: ci");
    expect(page).toContain("Force pushes blocked");
    expect(page).not.toContain("Deletion blocked");
  });

  it("says No rules only for a branch with no protection at all", () => {
    const none= { ...rules, protected: false, pull_request_required: false, required_approvals: null, required_checks: [], force_push_blocked: false, deletion_blocked: false };

    expect(html({ ...BODY, branch_rules: none })).toMatch(/Rules<\/dt><dd>No rules<\/dd>/);
  });
});

describe("request log", () => {
  const requests= [{ method: "GET", path: "/repos/org/repo/commits", query: { per_page: "1" }, status: 200, why: "Commit count" }];
  const withLog= () => html({ ...BODY, requests });

  it("is hidden outside development", () => {
    expect(withLog()).not.toContain("DEVELOPMENT ONLY");
  });

  it("lists each request with its purpose in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    try {
      const page= withLog();

      expect(page).toContain("DEVELOPMENT ONLY");
      expect(page).toContain("1 request to GitHub, through the RepoPrint backend");
      expect(page).toContain("GET /repos/org/repo/commits?per_page=1");
      expect(page).toContain("Commit count");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("header and report with GitHub data", () => {
  const analysis= toGitAnalysis("org/repo", BODY);

  const header= (historyHref?: string) => renderToStaticMarkup(
    <DashboardHeader
      repository={analysis.repository}
      lastScanned={analysis.lastScanned}
      branches={analysis.branches}
      branch={analysis.defaultBranch}
      onBranchChange={() => undefined}
      historyHref={historyHref}
      onBack={() => undefined}
      onScan={() => undefined}
      onExport={() => undefined}
    />,
  );

  it("keeps the header and links to the analysis history instead of showing a placeholder", () => {
    const out= header("/repositories/org--repo/history");

    expect(out).toContain("Last scanned at 10:30 UTC");
    expect(out).toMatch(/<a [^>]*href="\/repositories\/org--repo\/history"[^>]*>.*Analysis history<\/a>/);
    expect(out).not.toContain("<select");
    expect(out).not.toContain("Not available");
  });

  it("offers no history link when there is nowhere to link to", () => {
    const out= header();

    expect(out).toContain("Last scanned at 10:30 UTC");
    expect(out).not.toContain("Analysis history");
  });

  it("prints Not available for the code analysis and real data for the team section", () => {
    const report= renderToStaticMarkup(<DashboardReportDocument analysis={analysis} branch="main" />);

    expect(report).toContain("a3f89c1");
    expect(report.match(/<p[^>]*>Not available<\/p>/g)?.length).toBe(3);
    expect(report).toContain("47 commits in the last 30 days");
    expect(report).toContain("<strong>Contributor 1</strong></td><td>40</td>");
    expect(report).toContain("<strong>Contributor 2</strong></td><td>12</td>");
    expect(report).toContain("Names are withheld in exported reports.");
    expect(report).not.toContain("ana-dev");
    expect(report).toContain("CI checks failing on the latest completed run");
    expect(report).not.toContain("Auth Gateway");
    // os gráficos da equipa são SVG; o que não há é diagrama
    expect(report).not.toContain("formal-live-dfd");
  });

  it("renders the Not available card", () => {
    const card= renderToStaticMarkup(<NotAvailableCard title="Threat Modeling" reason="Nothing to show." />);

    expect(card).toContain("team-box");
    expect(card).toContain("Not available");
    expect(card).toContain("Nothing to show.");
  });
});

describe("header of a saved analysis", () => {
  const analysis= toGitAnalysis("org/repo", BODY);
  const render= () => renderToStaticMarkup(
    <DashboardHeader
      repository={analysis.repository}
      lastScanned={analysis.lastScanned}
      branches={analysis.branches}
      branch={analysis.defaultBranch}
      onBranchChange={() => undefined}
      historyHref="/repositories/org--repo/history"
      backLabel="Back to the history"
      onBack={() => undefined}
      onExport={() => undefined}
    />,
  );

  it("has no Scan Now (there is nothing to scan) but keeps the time and the export", () => {
    const out= render();

    expect(out).not.toContain("Scan Now");
    expect(out).toContain("Last scanned at 10:30 UTC");
    expect(out).toContain("Export PDF Report");
  });

  it("turns the export off while the analyses are still running", () => {
    const button= (waiting: boolean) => renderToStaticMarkup(
      <DashboardHeader repository="org/repo" lastScanned="now" branches={["main"]} branch="main" onBranchChange={() => undefined} onBack={() => undefined} onExport={() => undefined} exportWaiting={waiting} />,
    ).match(/<button[^>]*export-report[^>]*>/)![0];

    expect(button(true)).toContain('disabled=""');
    expect(button(true)).toContain('aria-busy="true"');
    expect(button(false)).not.toContain("disabled");
  });

  it("names where the back button goes", () => {
    expect(render()).toContain('aria-label="Back to the history"');
    expect(render()).not.toContain("Back to repositories");
  });
});
