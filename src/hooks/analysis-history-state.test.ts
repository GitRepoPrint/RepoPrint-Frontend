import { describe, expect, it } from "vitest";
import type { SnapshotSummary } from "@/lib/api/history";
import { filterSnapshots, historyReducer, INITIAL_HISTORY, type HistoryState } from "./analysis-history-state";

const dfd= { nodes: 4, edges: 2, flows: 1, processes: 2, dataStores: 1, externalEntities: 1, filesParsed: 12, routes: 3, sampled: false, languages: [] };
const git= { totalCommits: 1, activeContributors: 1, medianPrMergeTime: null, openIssues: 0, ciPassing: null, license: null, branches: null };
const make= (id: string, kind: "dfd" | "git", createdAt: string): SnapshotSummary =>
  kind === "dfd"
    ? { id, kind, schemaVersion: 1, createdAt, expiresAt: "2027-01-01T00:00:00Z", commitSha: null, branch: null, summary: dfd }
    : { id, kind, schemaVersion: 1, createdAt, expiresAt: "2027-01-01T00:00:00Z", commitSha: null, branch: null, summary: git };

const old= make("old", "dfd", "2026-11-01T10:00:00Z");
const mid= make("mid", "git", "2026-11-15T10:00:00Z");
const fresh= make("new", "dfd", "2026-11-29T10:00:00Z");
const ready= (snapshots: SnapshotSummary[]): HistoryState => ({ status: "ready", snapshots });

describe("historyReducer", () => {
  it("starts loading", () => {
    expect(INITIAL_HISTORY).toEqual({ status: "loading" });
  });

  it("shows what was loaded, newest first", () => {
    const state= historyReducer(INITIAL_HISTORY, { type: "loaded", snapshots: [old, fresh, mid] });

    expect(state).toEqual(ready([fresh, mid, old]));
  });

  it("reports a failure with its message", () => {
    expect(historyReducer(INITIAL_HISTORY, { type: "failed", message: "boom" })).toEqual({ status: "failed", message: "boom" });
  });

  it("goes back to loading on a retry", () => {
    expect(historyReducer({ status: "failed", message: "x" }, { type: "loading" })).toEqual({ status: "loading" });
  });

  it("puts newly saved snapshots on top without reloading", () => {
    const state= historyReducer(ready([mid, old]), { type: "saved", snapshots: [fresh] });

    expect(state).toEqual(ready([fresh, mid, old]));
  });

  it("does not list a snapshot twice if it is saved again", () => {
    expect(historyReducer(ready([fresh, old]), { type: "saved", snapshots: [fresh] })).toEqual(ready([fresh, old]));
  });

  it("removes a deleted snapshot", () => {
    expect(historyReducer(ready([fresh, mid, old]), { type: "removed", id: "mid" })).toEqual(ready([fresh, old]));
  });

  it("ignores saves and removals while there is nothing loaded", () => {
    expect(historyReducer(INITIAL_HISTORY, { type: "saved", snapshots: [fresh] })).toEqual(INITIAL_HISTORY);
    expect(historyReducer({ status: "failed", message: "x" }, { type: "removed", id: "a" })).toEqual({ status: "failed", message: "x" });
  });
});

describe("filterSnapshots", () => {
  const all= [fresh, mid, old];

  it("returns everything for 'all' and only that kind otherwise", () => {
    expect(filterSnapshots(all, "all")).toEqual(all);
    expect(filterSnapshots(all, "dfd").map((item) => item.id)).toEqual(["new", "old"]);
    expect(filterSnapshots(all, "git").map((item) => item.id)).toEqual(["mid"]);
  });

  it("is empty for a kind that has no snapshots yet", () => {
    expect(filterSnapshots(all, "stride")).toEqual([]);
    expect(filterSnapshots(all, "linddun")).toEqual([]);
  });
});
