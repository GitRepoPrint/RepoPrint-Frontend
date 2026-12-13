import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NEEDS_APP_TIP, needsApp } from "@/lib/analysis-progress";
import { AnalysisProgressBar } from "./analysis-progress";
import { RepositoryHealth } from "./repository-health";
import type { AnalysisProgress } from "@/lib/api/types";

const recent= new Date().toISOString();
const done: AnalysisProgress= { stages: { git: "completed", dfd: "completed", stride_linddun: "completed" }, lastAnalysisAt: recent };
const partial: AnalysisProgress= { stages: { git: "completed", dfd: "running", stride_linddun: "failed" }, lastAnalysisAt: recent };
const never: AnalysisProgress= { stages: { git: "pending", dfd: "pending", stride_linddun: "pending" }, lastAnalysisAt: null };
const old: AnalysisProgress= { ...done, lastAnalysisAt: "2020-01-01T00:00:00Z" };

describe("AnalysisProgressBar", () => {
  it("draws one segment per stage with its state and names the stages", () => {
    const out= renderToStaticMarkup(createElement(AnalysisProgressBar, { analysis: partial }));

    expect(out.match(/analysis-segment is-/g)).toHaveLength(3);
    expect(out).toContain("analysis-segment is-completed");
    expect(out).toContain("analysis-segment is-running");
    expect(out).toContain("analysis-segment is-failed");
    for (const label of ["GitStats", "DFD", "Stride-Linddun"]) expect(out).toContain(label);
  });

  it("summarises the stages for assistive technology", () => {
    const out= renderToStaticMarkup(createElement(AnalysisProgressBar, { analysis: partial }));

    expect(out).toContain('role="img"');
    expect(out).toContain('aria-label="GitStats: done, DFD: running, Stride-Linddun: failed"');
  });
});

describe("the needs_app stage", () => {
  const blocked: AnalysisProgress= { stages: { git: "completed", dfd: "needs_app", stride_linddun: "pending" }, lastAnalysisAt: recent };

  it("draws the segment as blocked and summarises it", () => {
    const out= renderToStaticMarkup(createElement(AnalysisProgressBar, { analysis: blocked }));

    expect(out).toContain("analysis-segment is-needs_app");
    expect(out).toContain("DFD: needs the app");
  });

  it("only that state asks for the app", () => {
    expect(needsApp(blocked)).toBe(true);
    expect(needsApp(partial)).toBe(false);
    expect(needsApp(never)).toBe(false);
    expect(NEEDS_APP_TIP).toContain("DFD tab");
  });
});

describe("RepositoryHealth", () => {
  const out= renderToStaticMarkup(createElement(RepositoryHealth, {
    repositories: [{ name: "a/done", analysis: done }, { name: "a/old", analysis: old }, { name: "a/never", analysis: never }],
  }));

  it("counts fully analyzed and stale repositories in the cards", () => {
    expect(out).toContain("FULLY ANALYZED");
    expect(out).toContain("All three stages done");
    expect(out).toContain("NEEDS ATTENTION");
    expect(out).toContain("Last analysis too long ago");
    expect(out).not.toContain("Security score");
    expect(out).toMatch(/FULLY ANALYZED<\/span><strong>01</);
    expect(out).toMatch(/NEEDS ATTENTION<\/span><strong>01</);
  });

  it("keeps never analyzed repositories out of both cards and in the pending legend", () => {
    expect(out).toContain("Pending analysis");
    expect(out).toContain("a/never · pending analysis");
    expect(out).toContain("1 fully analyzed, 1 needing attention, 1 pending analysis");
  });
});
