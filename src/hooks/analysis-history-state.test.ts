import { describe, expect, it } from "vitest";
import type { SnapshotSummary } from "@/lib/api/history";
import { historyReducer, INITIAL_HISTORY, type HistoryState } from "./analysis-history-state";

const git= { totalCommits: 1, activeContributors: 1, medianPrMergeTime: null, openIssues: 0, ciPassing: null, license: null, branches: null };
const make= (id: string, createdAt: string): SnapshotSummary => ({ id, schemaVersion: 1, createdAt, expiresAt: "2027-01-01T00:00:00Z", commitSha: null, branch: null, parts: { git } });

const old= make("old", "2026-11-01T10:00:00Z");
const mid= make("mid", "2026-11-15T10:00:00Z");
const fresh= make("new", "2026-11-29T10:00:00Z");
const ready= (snapshots: SnapshotSummary[]): HistoryState => ({ status: "ready", snapshots });

describe("historyReducer", () => {
  it("starts loading", () => {
    expect(INITIAL_HISTORY).toEqual({ status: "loading" });
  });

  it("shows what was loaded, newest first", () => {
    expect(historyReducer(INITIAL_HISTORY, { type: "loaded", snapshots: [old, fresh, mid] })).toEqual(ready([fresh, mid, old]));
  });

  it("reports a failure with its message", () => {
    expect(historyReducer(INITIAL_HISTORY, { type: "failed", message: "boom" })).toEqual({ status: "failed", message: "boom" });
  });

  it("goes back to loading on a retry", () => {
    expect(historyReducer({ status: "failed", message: "x" }, { type: "loading" })).toEqual({ status: "loading" });
  });

  it("removes a deleted entry", () => {
    expect(historyReducer(ready([fresh, mid, old]), { type: "removed", id: "mid" })).toEqual(ready([fresh, old]));
  });

  it("ignores a removal while there is nothing loaded", () => {
    expect(historyReducer(INITIAL_HISTORY, { type: "removed", id: "a" })).toEqual(INITIAL_HISTORY);
    expect(historyReducer({ status: "failed", message: "x" }, { type: "removed", id: "a" })).toEqual({ status: "failed", message: "x" });
  });
});
