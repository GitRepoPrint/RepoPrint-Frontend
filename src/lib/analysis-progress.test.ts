import { describe, expect, it } from "vitest";
import { needsPolling, progressSummary, repositoryKind } from "./analysis-progress";
import type { AnalysisProgress, SavedRepository, StageStatus } from "./api/types";

const NOW= Date.parse("2026-12-06T12:00:00Z");
const DAY= 24 * 60 * 60 * 1000;

const analysis= (git: StageStatus, dfd: StageStatus, stride: StageStatus, lastAnalysisAt: string | null): AnalysisProgress => ({
  stages: { git, dfd, stride_linddun: stride },
  lastAnalysisAt,
});

const daysAgo= (days: number) => new Date(NOW - days * DAY).toISOString();

const repository= (value: AnalysisProgress): SavedRepository => ({ id: "r", name: "o/r", isPrivate: false, defaultBranch: "main", addedAt: daysAgo(30), analysis: value });

describe("repositoryKind", () => {
  it("is pending for a repository that was never analyzed", () => {
    expect(repositoryKind(analysis("pending", "pending", "pending", null), NOW)).toBe("pending");
  });

  it("is healthy when the three stages are done and the last analysis is recent", () => {
    expect(repositoryKind(analysis("completed", "completed", "completed", daysAgo(2)), NOW)).toBe("healthy");
  });

  it("is pending while some stage is still missing and the analysis is recent", () => {
    expect(repositoryKind(analysis("completed", "running", "pending", daysAgo(1)), NOW)).toBe("pending");
  });

  it("needs attention after more than 14 days, whatever the stages", () => {
    expect(repositoryKind(analysis("completed", "completed", "completed", daysAgo(15)), NOW)).toBe("attention");
    expect(repositoryKind(analysis("completed", "pending", "pending", daysAgo(20)), NOW)).toBe("attention");
  });

  it("still counts exactly 14 days as recent", () => {
    expect(repositoryKind(analysis("completed", "completed", "completed", daysAgo(14)), NOW)).toBe("healthy");
  });
});

describe("needsPolling", () => {
  it("is true while any stage is running", () => {
    expect(needsPolling([repository(analysis("completed", "running", "pending", daysAgo(1)))])).toBe(true);
  });

  it("is false when nothing is running, failed stages included", () => {
    expect(needsPolling([repository(analysis("completed", "failed", "pending", daysAgo(1))), repository(analysis("pending", "pending", "pending", null))])).toBe(false);
  });

  it("is false for an empty list", () => {
    expect(needsPolling([])).toBe(false);
  });
});

describe("progressSummary", () => {
  it("names each stage with its state", () => {
    expect(progressSummary(analysis("completed", "running", "pending", null))).toBe("GitStats: done, DFD: running, Stride-Linddun: not started");
  });
});
