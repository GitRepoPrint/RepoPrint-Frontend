import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./errors";
import { deleteSnapshot, findRepositoryId, getSnapshot, listSnapshots, recordSnapshot, recordErrorMessage } from "./history";
import type { DfdGraph } from "@/lib/dfd/schema";
import type { SavedDfd } from "./history";

const REPO= "6f1c1f0e-7a52-4d3e-9c43-1f2a9a0b7c11";
const SNAP= "0d3b6c1a-2b54-4c79-8a7e-3d1f4b5c6d7e";
const base= `/api/backend/repositories/${REPO}/history/snapshots`;

const dfdSummary= { nodes: 4, edges: 2, flows: 1, processes: 2, data_stores: 1, external_entities: 1, files_parsed: 12, routes: 3, sampled: false, languages: [{ name: "python", files: 10 }] };
const gitSummary= { total_commits: 120, active_contributors: 4, median_pr_merge_time: 6.5, open_issues: 9, ci_passing: true, license: "MIT", branches: 3 };

const row= (extra: object= {}, summary: object= { parts: ["dfd", "git"], dfd: dfdSummary, git: gitSummary }) => ({
  id: SNAP, kind: "analysis", schema_version: 1, created_at: "2026-11-30T12:00:00Z", expires_at: "2027-11-30T12:00:00Z",
  commit_sha: "abc123", branch: "main", summary, ...extra,
});

const evidence= { source: "code", confidence: "high", evidence: [{ file: "app/main.py" }] };
const graph= {
  schema_version: "1", repository: { owner: "o", repo: "r", ref: null }, level: "detail",
  nodes: [{ id: "process:app", kind: "process", name: "app", provenance: evidence }, { id: "data_store:pg", kind: "data_store", name: "Postgres", provenance: evidence }],
  edges: [{ id: "e1", source: "process:app", target: "data_store:pg", label: "SQL", provenance: evidence }],
  meta: { producer: "combined", generated_at: "2026-11-30T12:00:00Z" },
} as unknown as DfdGraph;
const detailGraph= { ...graph, level: "detail", meta: { producer: "backend-detail", generated_at: "2026-11-30T12:01:00Z", stats: { files_parsed: 12 } } } as unknown as DfdGraph;
const savedDfd: SavedDfd= { overview: graph, detail: detailGraph, partial: true };
const activity= {
  default_branch: "main", total_commits: 120, active_contributors: 4,
  contributors_window: { complete: true, commits_read: 120, since: "2026-01-01T00:00:00Z" }, bots_excluded: 1, median_pr_merge_time: 6.5,
  open_issues: 9, fetched_at: "2026-11-30T11:59:00Z",
  raw_metrics: { commits_last_30d: 10, commits_last_90d: 30, commits_per_week_90d: 2, open_prs: 1, merged_prs_sampled: 5, stars: 7 },
  commit_sha: "abc123",
};

const answer= (status: number, body?: unknown) => vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }));

describe("findRepositoryId", () => {
  const analysis= { stages: { git: "pending", dfd: "pending", stride_linddun: "pending" }, lastAnalysisAt: null } as const;
  const repositories= [
    { id: "a", name: "Octo/App", isPrivate: false, defaultBranch: "main", addedAt: "2026-01-01T00:00:00Z", analysis },
    { id: "b", name: "octo/other", isPrivate: true, defaultBranch: null, addedAt: "2026-01-01T00:00:00Z", analysis },
  ];

  it("matches the repository name regardless of capitalization", () => {
    expect(findRepositoryId(repositories, "octo/app")).toBe("a");
    expect(findRepositoryId(repositories, "OCTO/OTHER")).toBe("b");
  });

  it("is null for a repository that is not associated", () => {
    expect(findRepositoryId(repositories, "octo/missing")).toBeNull();
  });
});

describe("listSnapshots", () => {
  it("asks the backend through the session proxy and maps the entries to camelCase", async () => {
    const fetcher= answer(200, [row()]);

    const result= await listSnapshots(REPO, fetcher);

    expect(fetcher).toHaveBeenCalledWith(base, { cache: "no-store" });
    expect(result).toEqual([{
      id: SNAP, schemaVersion: 1, createdAt: "2026-11-30T12:00:00Z", expiresAt: "2027-11-30T12:00:00Z", commitSha: "abc123", branch: "main",
      parts: {
        dfd: { nodes: 4, edges: 2, flows: 1, processes: 2, dataStores: 1, externalEntities: 1, filesParsed: 12, routes: 3, sampled: false, languages: [{ name: "python", files: 10 }] },
        git: { totalCommits: 120, activeContributors: 4, medianPrMergeTime: 6.5, openIssues: 9, ciPassing: true, license: "MIT", branches: 3 },
      },
    }]);
  });

  it("returns an empty list when nothing was recorded yet", async () => {
    expect(await listSnapshots(REPO, answer(200, []))).toEqual([]);
  });

  it("accepts an entry that only has one of the parts", async () => {
    const result= await listSnapshots(REPO, answer(200, [row({}, { parts: ["git"], git: gitSummary }), row({ id: "x" }, { parts: ["dfd"], dfd: dfdSummary })]));

    expect(Object.keys(result[0].parts)).toEqual(["git"]);
    expect(Object.keys(result[1].parts)).toEqual(["dfd"]);
  });

  it("accepts an entry without a commit or branch, and a git summary with missing numbers", async () => {
    const result= await listSnapshots(REPO, answer(200, [row({ commit_sha: null, branch: null }, { parts: ["git"], git: { ...gitSummary, median_pr_merge_time: null, ci_passing: null, license: null, branches: null } })]));

    expect(result[0].commitSha).toBeNull();
    expect(result[0].parts.git).toMatchObject({ medianPrMergeTime: null, ciPassing: null, license: null, branches: null });
  });

  it("ignores parts it does not know yet, and entries of another kind, so a newer backend does not break the page", async () => {
    const future= row({}, { parts: ["dfd", "stride"], dfd: dfdSummary, stride: { total: 3 } });
    const result= await listSnapshots(REPO, answer(200, [future, { ...row({ id: "old" }), kind: "dfd" }]));

    expect(result).toHaveLength(1);
    expect(Object.keys(result[0].parts)).toEqual(["dfd"]);
  });

  it("rejects an answer with the wrong shape", async () => {
    await expect(listSnapshots(REPO, answer(200, { rows: [] }))).rejects.toBeInstanceOf(ApiError);
    await expect(listSnapshots(REPO, answer(200, [{ id: "x" }]))).rejects.toThrow("Could not load the history");
    await expect(listSnapshots(REPO, answer(200, [row({ created_at: "not a date" })]))).rejects.toBeInstanceOf(ApiError);
    await expect(listSnapshots(REPO, answer(200, [row({}, { parts: ["dfd"], dfd: { nodes: "many" } })]))).rejects.toBeInstanceOf(ApiError);
    await expect(listSnapshots(REPO, answer(200, [row({}, { parts: [] })]))).rejects.toBeInstanceOf(ApiError);
  });

  it.each([
    [401, "Your session expired. Sign in again."],
    [404, "Repository not found."],
    [503, "The history is not available right now. Try again later."],
    [500, "Could not load the history. Please try again."],
  ])("explains a %i answer", async (status, message) => {
    await expect(listSnapshots(REPO, answer(status, { detail: "x" }))).rejects.toMatchObject({ message, status });
  });

  it("explains a network failure", async () => {
    const down= vi.fn(async () => { throw new TypeError("fetch failed"); });

    await expect(listSnapshots(REPO, down)).rejects.toThrow("Could not reach RepoPrint");
  });

  it("never lets an id change the path it calls", async () => {
    const fetcher= answer(200, []);

    await listSnapshots("../../me", fetcher);

    expect(fetcher).toHaveBeenCalledWith("/api/backend/repositories/..%2F..%2Fme/history/snapshots", { cache: "no-store" });
  });
});

describe("recordSnapshot", () => {
  it("posts the full diagram and says the entry is new on a 201", async () => {
    const fetcher= answer(201, row());

    const result= await recordSnapshot(REPO, savedDfd, fetcher);

    expect(fetcher).toHaveBeenCalledWith(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dfd: savedDfd }) });
    expect(result.created).toBe(true);
    expect(result.snapshot.id).toBe(SNAP);
  });

  it("says nothing was added on a 200 (the same commit was already recorded)", async () => {
    expect((await recordSnapshot(REPO, savedDfd, answer(200, row()))).created).toBe(false);
  });

  it("can record without a diagram when it could not be built", async () => {
    const fetcher= answer(201, row({}, { parts: ["git"], git: gitSummary }));

    await recordSnapshot(REPO, null, fetcher);

    expect(fetcher).toHaveBeenCalledWith(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
  });

  it.each([
    [401, "Your session expired. Sign in again."],
    [404, "Repository not found, or it is not yours."],
    [413, "This analysis is too large to keep in the history."],
    [422, "This analysis could not be kept in the history."],
    [429, "Too many saves in a short time. Try again in a minute."],
    [502, "GitHub did not respond. Please try again."],
    [503, "The history is not available right now. Try again later."],
    [500, "Could not save the analysis to the history."],
  ])("explains a %i answer", async (status, message) => {
    await expect(recordSnapshot(REPO, savedDfd, answer(status, { detail: "x" }))).rejects.toMatchObject({ message, status });
  });

  it("keeps a special message for a private repository whose GitHub app is not installed", () => {
    expect(recordErrorMessage(404, JSON.stringify({ detail: { code: "app_not_installed", message: "Instala a app" } }))).toBe("Install the RepoPrint GitHub App on this repository to analyze it.");
  });

  it("rejects an answer with the wrong shape", async () => {
    await expect(recordSnapshot(REPO, savedDfd, answer(201, { ok: true }))).rejects.toBeInstanceOf(ApiError);
  });
});

describe("getSnapshot", () => {
  it("returns the whole analysis: the diagram (overview, code detail and the partial flag) and the git statistics", async () => {
    const fetcher= answer(200, { ...row(), payload: { dfd: savedDfd, git: activity } });

    const result= await getSnapshot(REPO, SNAP, fetcher);

    expect(fetcher).toHaveBeenCalledWith(`${base}/${SNAP}`, { cache: "no-store" });
    expect(result.dfd?.overview.nodes).toHaveLength(2);
    expect(result.dfd?.detail?.meta.producer).toBe("backend-detail");
    expect(result.dfd?.partial).toBe(true);
    expect(result.git).toMatchObject({ total_commits: 120, cached: true, refresh_available_at: "2026-11-30T11:59:00Z" });
    expect(result.id).toBe(SNAP);
  });

  it("accepts a diagram without the code detail", async () => {
    const result= await getSnapshot(REPO, SNAP, answer(200, { ...row(), payload: { dfd: { overview: graph, detail: null, partial: false }, git: activity } }));

    expect(result.dfd?.detail).toBeNull();
  });

  it("accepts an entry that only has one part", async () => {
    const onlyGit= await getSnapshot(REPO, SNAP, answer(200, { ...row({}, { parts: ["git"], git: gitSummary }), payload: { git: activity } }));

    expect(onlyGit.dfd).toBeNull();
    expect(onlyGit.git?.total_commits).toBe(120);
  });

  it("refuses a payload that does not match what it says it has", async () => {
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row(), payload: { dfd: { overview: { nodes: "x" }, detail: null, partial: false }, git: activity } }))).rejects.toThrow("This saved analysis could not be read");
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row(), payload: { dfd: savedDfd, git: { total_commits: "many" } } }))).rejects.toBeInstanceOf(ApiError);
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row(), payload: { dfd: { overview: graph, detail: { nodes: "x" }, partial: false }, git: activity } }))).rejects.toBeInstanceOf(ApiError);
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row(), payload: { dfd: { overview: graph, detail: null, partial: "yes" }, git: activity } }))).rejects.toBeInstanceOf(ApiError);
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row(), payload: { dfd: graph, git: activity } }))).rejects.toBeInstanceOf(ApiError);
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row() }))).rejects.toBeInstanceOf(ApiError);
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row(), payload: {} }))).rejects.toBeInstanceOf(ApiError);
  });

  it.each([
    [401, "Your session expired. Sign in again."],
    [404, "This saved analysis no longer exists. It may have been deleted or expired."],
    [500, "This saved analysis could not be read."],
    [503, "The history is not available right now. Try again later."],
  ])("explains a %i answer", async (status, message) => {
    await expect(getSnapshot(REPO, SNAP, answer(status, { detail: "x" }))).rejects.toMatchObject({ message, status });
  });
});

describe("deleteSnapshot", () => {
  it("deletes through the proxy", async () => {
    const fetcher= answer(204);

    await expect(deleteSnapshot(REPO, SNAP, fetcher)).resolves.toBeUndefined();

    expect(fetcher).toHaveBeenCalledWith(`${base}/${SNAP}`, { method: "DELETE" });
  });

  it.each([
    [401, "Your session expired. Sign in again."],
    [404, "This saved analysis no longer exists. It may have been deleted or expired."],
    [503, "The history is not available right now. Try again later."],
    [500, "Could not delete the analysis. Please try again."],
  ])("explains a %i answer", async (status, message) => {
    await expect(deleteSnapshot(REPO, SNAP, answer(status, { detail: "x" }))).rejects.toMatchObject({ message, status });
  });
});
