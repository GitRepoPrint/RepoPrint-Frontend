import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import flask from "@/lib/dfd/__fixtures__/flask-detail.json";
import voting from "@/lib/dfd/__fixtures__/voting-detail.json";
import { toGitAnalysis } from "@/lib/api/git-analysis";
import type { BackendActivity } from "@/lib/api/git-analysis";
import type { InstantReport } from "@/lib/api/types";
import { analyzable } from "@/lib/dfd/analysis-graph";
import type { DfdGraph } from "@/lib/dfd/schema";
import { analyzeLinddun, repositoryLinddunFindings, reviewWithHints, reviewWithoutHints } from "@/linddun";
import { analyzeStride, repositoryStrideFindings } from "@/stride";
import { groupByRule } from "@/stride/findings";
import { DashboardReportDocument } from "./dashboard-report-document";
import { InstantReportDocument } from "./instant-report-document";
import { reportDfdForDashboard, reportDfdFromGraph, reportDfdFromHook } from "./report-dfd";
import { LinddunFindings, linddunSummary } from "./report-engines";
import { ReportPageStyle } from "./report-parts";
import { ReportTeam } from "./report-team";
import { cappedNames, PLACES_IN_REPORT, StrideOverview, StrideThreats } from "./report-threats";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }),
}));

const graph = voting as unknown as DfdGraph;
const stride = analyzeStride(analyzable(graph));
const groups = groupByRule(stride.threats);
const linddun = analyzeLinddun(analyzable(graph), new Date("2026-11-15T10:30:00Z"));
const findings = [...repositoryStrideFindings(stride), ...repositoryLinddunFindings(linddun)];
const dfd = reportDfdFromGraph(graph, { strideReport: stride, linddunReport: linddun, findings });
// O voting não tem ameaças LINDDUN detetadas (os CDNs são pistas): para a tabela de ameaças usa-se o tutorial do flask
// (sem analyzable, que tirava a pasta examples/)
const linddunPrinted = renderToStaticMarkup(<LinddunFindings report={analyzeLinddun(flask as unknown as DfdGraph)} />);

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
    expect(printed).toContain(`${groups.length} security threats in ${stride.threats.length} places (STRIDE)`);
    expect(printed).toContain(linddunSummary(linddun));
    expect(printed).toContain("2 findings marked as false positive are excluded from this report.");
    expect(printed).toContain("2 threats marked as false positive are not listed.");
    expect(printed).not.toMatch(/<p[^>]*>Not available<\/p>/);
  });

  it("lists the STRIDE threats with their evidence and the mitigations", () => {
    for (const { rule } of groups) {
      // um bloco por ameaça, com a explicação uma só vez
      expect(printed.split(`<h3>${rule.title}</h3>`)).toHaveLength(2);
      expect(printed).toContain(rule.threat_id);
      expect(printed).toContain(rule.rating_source.id);
    }
    expect(printed).toContain(groups[0].rule.mitigation);
    // a correção está em cada ameaça, e não numa secção própria
    expect(printed).not.toContain("Recommended Mitigations");
    expect(linddunPrinted).toContain("has no automatic mitigation");
    expect(linddunPrinted).toContain("confirm each one before acting on it");
  });

  it("names only the first places of a threat and counts the others", () => {
    const base = stride.threats[0];
    const threats = Array.from({ length: PLACES_IN_REPORT + 3 }, (_, i) => ({ ...base, component_id: `process:c${i}`, component_name: `component-${i}`, source: null, target: null, target_type: "process" as const }));
    const out = renderToStaticMarkup(<StrideThreats report={{ ...stride, threats }} />);
    expect(out).toContain(`${PLACES_IN_REPORT + 3} components:`);
    expect(out).toContain(`component-${PLACES_IN_REPORT - 1} +3 more`);
    expect(out).not.toContain(`component-${PLACES_IN_REPORT},`);
    // os mostrados mais os outros dão o total, mesmo com nomes repetidos
    expect(cappedNames(["a", "a", "b", "c"], 1)).toBe("a +3 more");
    expect(cappedNames(["a", "b"])).toBe("a, b");
  });

  it("lists every STRIDE threat once in the overview", () => {
    const out = renderToStaticMarkup(<StrideOverview report={stride} />);
    expect(out.match(/<tr>/g)).toHaveLength(groups.length + 1);
  });

  it("puts the repository in the page footer without letting it break out of the CSS", () => {
    expect(printed).toContain('@bottom-left { content: "dockersamples/example-voting-app · ');
    const style = renderToStaticMarkup(<ReportPageStyle repository={'a/b"; } </style><script>x'} date="1 May 2026" />);
    expect(style).not.toContain("<script>");
    expect(style.match(/"/g)).toHaveLength(2);
  });

  it("prints the LINDDUN table of the site: one row per detected threat and per card to review with signals", () => {
    const report = analyzeLinddun(flask as unknown as DfdGraph);
    const toReview = reviewWithHints(report);
    expect(report.threats.length).toBeGreaterThan(0);
    expect(linddunPrinted.match(/>Detected</g)).toHaveLength(report.threats.length);
    expect(linddunPrinted.match(/>Needs review</g)?.length ?? 0).toBe(toReview.length);
    for (const t of report.threats) expect(linddunPrinted).toContain(t.component_name.replace(/&/g, "&amp;"));
    // as cartas sem pistas ficam numa linha, pelo id, e não na tabela
    for (const r of reviewWithoutHints(report)) expect(linddunPrinted).not.toContain(`<strong>${r.card.title}</strong>`);
    expect(linddunSummary(report)).toBe(`${report.threats.length} privacy threats detected (LINDDUN GO), ${toReview.length} card${toReview.length === 1 ? "" : "s"} to review.`);
  });

  it("lists the LINDDUN cards to review of the repository, with their questions", () => {
    const toReview = reviewWithHints(linddun);
    expect(toReview.length).toBeGreaterThan(0);
    for (const r of toReview) {
      expect(printed).toContain(`<strong>${r.card.title}</strong>`);
      expect(printed).toContain(r.card.elicitation_questions[0]);
    }
    expect(printed).toContain(`${toReview.length} card${toReview.length === 1 ? "" : "s"} to review.`);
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
    expect(printed).toContain("<strong>140</strong><span>commits in the last 90 days</span>");
    expect(printed).toContain("<strong>7</strong><span>active contributors</span>");
    expect(printed).toContain("<strong>Contributor 1</strong></td><td>40</td><td>Not available</td><td>67%</td>");
    expect(printed).toContain("Names are withheld in exported reports.");
    // nem o login nem as iniciais, que se tiram dele
    expect(printed).not.toContain("ana-dev");
    expect(printed).not.toContain(analysis.team.contributors![0].initials + "<");
    expect(printed).toContain("MIT License");
    expect(printed).toContain("(GitHub Actions)");
  });

  it("draws the three activity charts and leaves out what has no data", () => {
    expect(printed).toContain('aria-label="Commits per week: 1, 2, 3"');
    expect(printed).toContain('aria-label="Hours to merge: 3"');
    expect(printed).toContain('aria-label="Commits by day of the week and hour of the day"');
    // um punch card sem commits não tem dia mais ativo
    expect(printed).toContain("No commits to place by day and hour.");
    expect(printed).not.toContain("<th>Languages</th>");
    expect(printed).not.toContain("Code Owners");
    expect(printed).not.toContain("test coverage");

    const team = { ...analysis.team, weeklyCommits: null, recentPrs: null, punchCard: null, contributors: null };
    const empty = renderToStaticMarkup(<ReportTeam analysis={{ ...analysis, team }} />);
    expect(empty).toContain("There is no commit or pull request history to chart.");
    expect(empty).toContain("Contributor data is not available.");
    expect(empty).not.toContain("<svg");
  });

  it("marks the pull requests that took longer than the target", () => {
    const team = { ...analysis.team, recentPrs: [{ number: 2, hours: 30 }, { number: 1, hours: 2 }] };
    const out = renderToStaticMarkup(<ReportTeam analysis={{ ...analysis, team }} />);
    expect(out).toContain('aria-label="Hours to merge: 2, 30"');
    expect(out).toContain('fill="#b45309"');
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

describe("diagram of the dashboard report", () => {
  const reports = { strideReport: stride, linddunReport: linddun, findings };
  // o separador do diagrama só tem a configuração: um grafo sem nós chega para se ver qual se desenha
  const overview = { ...graph, nodes: [], edges: [] };
  const hook = { dfd: { status: "ready" as const, model: { nodes: [], flows: [], edges: [] }, graph: overview, partial: true, cached: false, fetchedAt: "" }, detail: { status: "idle" as const } };

  it("draws the graph STRIDE analysed, keeping the warning about unread files", () => {
    const out = reportDfdForDashboard(hook, { status: "ready", graph }, false, reports);
    expect(out).toMatchObject({ status: "ready", partial: true });
    expect(out.status === "ready" && out.model.nodes.length).toBeGreaterThan(0);
  });

  it("waits for STRIDE and falls back to the diagram tab when it failed", () => {
    expect(reportDfdForDashboard(hook, { status: "loading", graph: null }, false, reports)).toEqual({ status: "loading" });
    const failed = reportDfdForDashboard(hook, { status: "error", graph: null }, false, reports);
    expect(failed.status === "ready" && failed.model.nodes).toHaveLength(0);
  });

  it("draws the saved diagram in a saved analysis", () => {
    const out = reportDfdForDashboard(hook, { status: "ready", graph }, true, reports);
    expect(out.status === "ready" && out.model.nodes).toHaveLength(0);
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
  const ready = <R,>(result: R) => ({ status: "ready" as const, report: result, error: null });
  const printed = renderToStaticMarkup(<InstantReportDocument report={report} stride={ready(stride)} linddun={ready(linddun)} dfd={dfd} />);

  it("has the same threat sections as the dashboard report", () => {
    expect(printed).toContain("formal-overview");
    expect(printed).toContain("formal-threat");
    // como o STRIDE: um bloco por carta detetada, com o que verificar e a prova
    expect(linddunPrinted).toContain("formal-linddun");
    expect(linddunPrinted).toContain("CC BY 4.0");
    expect(printed).toContain("@bottom-left");
    expect(printed).not.toContain("Recommended Mitigations");
    // conta ameaças (uma por regra) e sítios, como o cartão da página
    expect(printed).toMatch(/\d+ security threats? in \d+ places? \(STRIDE\)/);
  });

  it("warns that the diagram may be incomplete when files could not be read, like the dashboard report", () => {
    const incomplete = reportDfdFromGraph({ ...graph, meta: { ...graph.meta, partial: true } }, { findings: [] });

    expect(incomplete.status === "ready" && incomplete.partial).toBe(true);
  });

  it("says why an analysis is missing", () => {
    const out = renderToStaticMarkup(<InstantReportDocument report={report} stride={{ status: "error", report: null, error: "boom" }} />);

    expect(out).toContain("The STRIDE analysis could not run: boom");
  });

  it("includes the DFD, the STRIDE mitigations and the Git activity", () => {
    expect(printed).toContain("formal-live-dfd");
    expect(printed).toContain(stride.threats[0].mitigation);
    expect(printed).toContain("31 commits in the last 90 days");
    expect(printed).toContain("Apache License 2.0");
  });

  it("does not promise GDPR content it does not have", () => {
    // as cartas LINDDUN GO não têm artigos do RGPD, por isso o relatório não fala dele
    expect(printed).not.toContain("GDPR");
  });
});
