import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./errors";
import {
  AVAILABLE_KINDS,
  RESERVED_KINDS,
  createSnapshots,
  deleteSnapshot,
  findRepositoryId,
  getSnapshot,
  kindLabel,
  listSnapshots,
  saveErrorMessage,
} from "./history";

const REPO= "6f1c1f0e-7a52-4d3e-9c43-1f2a9a0b7c11";
const SNAP= "0d3b6c1a-2b54-4c79-8a7e-3d1f4b5c6d7e";
const base= `/api/backend/repositories/${REPO}/history/snapshots`;

const dfdSummary= { nodes: 4, edges: 2, flows: 1, processes: 2, data_stores: 1, external_entities: 1, files_parsed: 12, routes: 3, sampled: false, languages: [{ name: "python", files: 10 }] };
const gitSummary= { total_commits: 120, active_contributors: 4, median_pr_merge_time: 6.5, open_issues: 9, ci_passing: true, license: "MIT", branches: 3 };

const row= (kind: "dfd" | "git", extra: object= {}) => ({
  id: SNAP, kind, schema_version: 1, created_at: "2026-11-30T12:00:00Z", expires_at: "2027-11-30T12:00:00Z",
  commit_sha: "abc123", branch: "main", summary: kind === "dfd" ? dfdSummary : gitSummary, ...extra,
});

const evidence= { source: "code", confidence: "high", evidence: [{ file: "app/main.py" }] };
const graph= {
  schema_version: "1", repository: { owner: "o", repo: "r", ref: null }, level: "detail",
  nodes: [{ id: "process:app", kind: "process", name: "app", provenance: evidence }, { id: "data_store:pg", kind: "data_store", name: "Postgres", provenance: evidence }],
  edges: [{ id: "e1", source: "process:app", target: "data_store:pg", label: "SQL", provenance: evidence }],
  meta: { producer: "backend-detail", generated_at: "2026-11-30T12:00:00Z" }, extra: { flows: [] },
};
const activity= {
  default_branch: "main", total_commits: 120, active_contributors: 4,
  contributors_window: { complete: true, commits_read: 120, since: "2026-01-01T00:00:00Z" }, bots_excluded: 1, median_pr_merge_time: 6.5,
  open_issues: 9, fetched_at: "2026-11-30T11:59:00Z",
  raw_metrics: { commits_last_30d: 10, commits_last_90d: 30, commits_per_week_90d: 2, open_prs: 1, merged_prs_sampled: 5, stars: 7 },
  commit_sha: "abc123",
};

const answer= (status: number, body?: unknown) => vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }));

describe("kinds", () => {
  it("offers DFD and Git statistics now, and keeps STRIDE and LINDDUN as reserved", () => {
    expect(AVAILABLE_KINDS).toEqual(["dfd", "git"]);
    expect(RESERVED_KINDS).toEqual(["stride", "linddun"]);
    expect(kindLabel("dfd")).toBe("Data flow diagram");
    expect(kindLabel("git")).toBe("Git statistics");
    expect(kindLabel("stride")).toBe("STRIDE security analysis");
    expect(kindLabel("linddun")).toBe("LINDDUN privacy analysis");
  });
});

describe("findRepositoryId", () => {
  const repositories= [
    { id: "a", name: "Octo/App", isPrivate: false, defaultBranch: "main", addedAt: "2026-01-01T00:00:00Z" },
    { id: "b", name: "octo/other", isPrivate: true, defaultBranch: null, addedAt: "2026-01-01T00:00:00Z" },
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
  it("asks the backend through the session proxy and maps the rows to camelCase", async () => {
    const fetcher= answer(200, [row("git"), row("dfd")]);

    const result= await listSnapshots(REPO, undefined, fetcher);

    expect(fetcher).toHaveBeenCalledWith(base, { cache: "no-store" });
    expect(result[0]).toEqual({
      id: SNAP, kind: "git", schemaVersion: 1, createdAt: "2026-11-30T12:00:00Z", expiresAt: "2027-11-30T12:00:00Z", commitSha: "abc123", branch: "main",
      summary: { totalCommits: 120, activeContributors: 4, medianPrMergeTime: 6.5, openIssues: 9, ciPassing: true, license: "MIT", branches: 3 },
    });
    expect(result[1].summary).toEqual({ nodes: 4, edges: 2, flows: 1, processes: 2, dataStores: 1, externalEntities: 1, filesParsed: 12, routes: 3, sampled: false, languages: [{ name: "python", files: 10 }] });
  });

  it("can filter by kind", async () => {
    const fetcher= answer(200, []);

    await listSnapshots(REPO, "git", fetcher);

    expect(fetcher).toHaveBeenCalledWith(`${base}?kind=git`, { cache: "no-store" });
  });

  it("returns an empty list when nothing was saved yet", async () => {
    expect(await listSnapshots(REPO, undefined, answer(200, []))).toEqual([]);
  });

  it("accepts a snapshot without a commit or branch, and a git summary with missing numbers", async () => {
    const result= await listSnapshots(REPO, undefined, answer(200, [row("git", { commit_sha: null, branch: null, summary: { ...gitSummary, median_pr_merge_time: null, ci_passing: null, license: null, branches: null } })]));

    expect(result[0].commitSha).toBeNull();
    expect(result[0].summary).toMatchObject({ medianPrMergeTime: null, ciPassing: null, license: null, branches: null });
  });

  it("ignores a kind this version does not know, so a newer backend does not break the page", async () => {
    const result= await listSnapshots(REPO, undefined, answer(200, [row("dfd"), { ...row("dfd"), kind: "sbom" }]));

    expect(result).toHaveLength(1);
  });

  it("rejects an answer with the wrong shape", async () => {
    await expect(listSnapshots(REPO, undefined, answer(200, { rows: [] }))).rejects.toBeInstanceOf(ApiError);
    await expect(listSnapshots(REPO, undefined, answer(200, [{ id: "x" }]))).rejects.toThrow("Could not load the history");
    await expect(listSnapshots(REPO, undefined, answer(200, [row("dfd", { created_at: "not a date" })]))).rejects.toBeInstanceOf(ApiError);
    await expect(listSnapshots(REPO, undefined, answer(200, [row("dfd", { summary: { nodes: "many" } })]))).rejects.toBeInstanceOf(ApiError);
  });

  it.each([
    [401, "Your session expired. Sign in again."],
    [404, "Repository not found."],
    [503, "The history is not available right now. Try again later."],
    [500, "Could not load the history. Please try again."],
  ])("explains a %i answer", async (status, message) => {
    await expect(listSnapshots(REPO, undefined, answer(status, { detail: "x" }))).rejects.toMatchObject({ message, status });
  });

  it("explains a network failure", async () => {
    const down= vi.fn(async () => { throw new TypeError("fetch failed"); });

    await expect(listSnapshots(REPO, undefined, down)).rejects.toThrow("Could not reach RepoPrint");
  });

  it("never lets an id change the path it calls", async () => {
    const fetcher= answer(200, []);

    await listSnapshots("../../me", undefined, fetcher);

    expect(fetcher).toHaveBeenCalledWith("/api/backend/repositories/..%2F..%2Fme/history/snapshots", { cache: "no-store" });
  });
});

describe("createSnapshots", () => {
  it("posts only the kinds to save and returns the new summaries", async () => {
    const fetcher= answer(201, [row("dfd"), row("git")]);

    const result= await createSnapshots(REPO, ["dfd", "git"], fetcher);

    expect(fetcher).toHaveBeenCalledWith(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kinds: ["dfd", "git"] }) });
    expect(result.map((item) => item.kind)).toEqual(["dfd", "git"]);
  });

  it.each([
    [401, "Your session expired. Sign in again."],
    [404, "Repository not found, or it is not yours."],
    [409, "You reached the limit of saved analyses for this repository. Delete an old one first."],
    [413, "This analysis is too large to save."],
    [429, "Too many saves in a short time. Try again in a minute."],
    [502, "GitHub did not respond. Please try again."],
    [503, "The history is not available right now. Try again later."],
    [500, "Could not save the analysis. Please try again."],
  ])("explains a %i answer", async (status, message) => {
    await expect(createSnapshots(REPO, ["dfd"], answer(status, { detail: "x" }))).rejects.toMatchObject({ message, status });
  });

  it("keeps the backend's own message for a private repository whose app is not installed", () => {
    expect(saveErrorMessage(404, JSON.stringify({ detail: { code: "app_not_installed", message: "Instala a app" } }))).toBe("Install the RepoPrint GitHub App on this repository to analyze it.");
  });

  it("rejects an answer with the wrong shape", async () => {
    await expect(createSnapshots(REPO, ["dfd"], answer(201, { ok: true }))).rejects.toBeInstanceOf(ApiError);
  });
});

describe("getSnapshot", () => {
  it("returns a DFD snapshot with its graph", async () => {
    const fetcher= answer(200, { ...row("dfd"), payload: graph });

    const result= await getSnapshot(REPO, SNAP, fetcher);

    expect(fetcher).toHaveBeenCalledWith(`${base}/${SNAP}`, { cache: "no-store" });
    expect(result.kind).toBe("dfd");
    if (result.kind === "dfd") expect(result.graph.nodes).toHaveLength(2);
  });

  it("returns a git snapshot with its activity, restoring the fields the backend leaves out", async () => {
    const result= await getSnapshot(REPO, SNAP, answer(200, { ...row("git"), payload: activity }));

    expect(result.kind).toBe("git");
    if (result.kind === "git") expect(result.activity).toMatchObject({ total_commits: 120, cached: true, refresh_available_at: "2026-11-30T11:59:00Z" });
  });

  it("refuses a payload that does not match its kind", async () => {
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row("dfd"), payload: { nodes: "x" } }))).rejects.toThrow("This saved analysis could not be read");
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row("git"), payload: graph }))).rejects.toBeInstanceOf(ApiError);
    await expect(getSnapshot(REPO, SNAP, answer(200, { ...row("dfd") }))).rejects.toBeInstanceOf(ApiError);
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
