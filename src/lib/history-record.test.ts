import { describe, expect, it } from "vitest";
import type { RepositoryDfd, DetailState } from "@/hooks/use-repository-dfd";
import type { SnapshotSummary } from "@/lib/api/history";
import type { DfdGraph } from "@/lib/dfd/schema";
import { dfdToRecord, isRecentlyRecorded, recordingSettled, RECORD_INTERVAL_MS } from "./history-record";

const NOW= Date.parse("2026-11-30T12:00:00Z");
const MINUTE= 60_000;
const dfd= { nodes: 1, edges: 0, flows: 0, processes: 1, dataStores: 0, externalEntities: 0, filesParsed: 1, routes: 0, sampled: false, languages: [] };
const git= { totalCommits: 1, activeContributors: 1, medianPrMergeTime: null, openIssues: 0, ciPassing: null, license: null, branches: null };
const entry= (overrides: Partial<SnapshotSummary> = {}): SnapshotSummary => ({
  id: "a", schemaVersion: 1, createdAt: new Date(NOW - 10 * MINUTE).toISOString(), expiresAt: "2027-11-30T12:00:00Z",
  commitSha: "abc1234def5678", branch: "main", parts: { dfd, git }, ...overrides,
});

describe("isRecentlyRecorded", () => {
  it("is true when the same commit was recorded within the hour with both parts", () => {
    expect(isRecentlyRecorded([entry()], "abc1234", NOW)).toBe(true);
  });

  it("compares the short commit shown in the dashboard with the full one stored", () => {
    expect(isRecentlyRecorded([entry({ commitSha: "abc1234def5678" })], "abc1234", NOW)).toBe(true);
    expect(isRecentlyRecorded([entry({ commitSha: "fff0000def5678" })], "abc1234", NOW)).toBe(false);
  });

  it("is false after the hour", () => {
    expect(isRecentlyRecorded([entry({ createdAt: new Date(NOW - RECORD_INTERVAL_MS - MINUTE).toISOString() })], "abc1234", NOW)).toBe(false);
    expect(isRecentlyRecorded([entry({ createdAt: new Date(NOW - RECORD_INTERVAL_MS + MINUTE).toISOString() })], "abc1234", NOW)).toBe(true);
  });

  it("is false when the entry lacks a part, so a fuller analysis can still be recorded", () => {
    expect(isRecentlyRecorded([entry({ parts: { git } })], "abc1234", NOW)).toBe(false);
    expect(isRecentlyRecorded([entry({ parts: { dfd } })], "abc1234", NOW)).toBe(false);
  });

  it("looks at every entry, not only the first", () => {
    expect(isRecentlyRecorded([entry({ id: "b", commitSha: "other00" }), entry()], "abc1234", NOW)).toBe(true);
  });

  it("is false with nothing recorded or without a commit to compare (the server decides then)", () => {
    expect(isRecentlyRecorded([], "abc1234", NOW)).toBe(false);
    expect(isRecentlyRecorded([entry()], null, NOW)).toBe(false);
    expect(isRecentlyRecorded([entry({ commitSha: null })], "abc1234", NOW)).toBe(false);
  });
});

const evidence= { source: "code" as const, confidence: "high" as const, evidence: [{ file: "x" }] };
const node= (id: string, name: string) => ({ id, kind: "process" as const, name, path: id, provenance: evidence });
const overview: DfdGraph= { schema_version: "1", repository: { owner: "o", repo: "r", ref: null }, level: "overview", nodes: [node("process:a", "a")], edges: [], meta: { producer: "browser-overview", generated_at: "2026-11-30T12:00:00Z" } };
const detailGraph: DfdGraph= { schema_version: "1", repository: { owner: "o", repo: "r", ref: null }, level: "detail", nodes: [node("process:a/b", "b")], edges: [], meta: { producer: "backend-detail", generated_at: "2026-11-30T12:00:00Z" } };

const ready: RepositoryDfd= { status: "ready", model: { nodes: [], flows: [], edges: [] } as never, graph: overview, partial: false, cached: false, fetchedAt: "2026-11-30T12:00:00Z" };
const failed: RepositoryDfd= { status: "error", message: "x" };
const loading: RepositoryDfd= { status: "loading" };
const detailReady: DetailState= { status: "ready", graph: detailGraph };
const detailBusy: DetailState= { status: "loading", fraction: 0.3 };
const detailFailed: DetailState= { status: "error", message: "x" };
const detailIdle: DetailState= { status: "idle" };

describe("recordingSettled", () => {
  it("waits while the overview is loading", () => {
    expect(recordingSettled(loading, detailIdle, true)).toBe(false);
  });

  it("waits for the code analysis while it is idle or running, when there is a service for it", () => {
    expect(recordingSettled(ready, detailIdle, true)).toBe(false);
    expect(recordingSettled(ready, detailBusy, true)).toBe(false);
  });

  it("is settled once the code analysis finished or failed", () => {
    expect(recordingSettled(ready, detailReady, true)).toBe(true);
    expect(recordingSettled(ready, detailFailed, true)).toBe(true);
  });

  it("does not wait for code that can never come (no code analysis service)", () => {
    expect(recordingSettled(ready, detailIdle, false)).toBe(true);
  });

  it("is settled when the diagram could not be built at all, so the Git statistics are still kept", () => {
    expect(recordingSettled(failed, detailIdle, true)).toBe(true);
  });
});

describe("dfdToRecord", () => {
  it("is the overview with the code analysis next to it, as the page itself keeps them", () => {
    const saved= dfdToRecord({ ...ready, partial: true }, detailReady)!;

    expect(saved.overview).toBe(overview);
    expect(saved.detail).toBe(detailGraph);
    expect(saved.partial).toBe(true);
  });

  it("has no code detail when the code analysis failed or is not available", () => {
    expect(dfdToRecord(ready, detailFailed)).toEqual({ overview, detail: null, partial: false });
    expect(dfdToRecord(ready, detailIdle)).toEqual({ overview, detail: null, partial: false });
  });

  it("is nothing when the diagram could not be built", () => {
    expect(dfdToRecord(failed, detailIdle)).toBeNull();
    expect(dfdToRecord(loading, detailIdle)).toBeNull();
  });
});
