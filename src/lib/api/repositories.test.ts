import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./errors";
import { associateErrorMessage, associateRepository, formatAdded, listRepositories, parseGithubRepository, repoFromSlug, repoSlug, reportStrideLinddun } from "./repositories";

const row= { id: "r1", name: "Octo/Repo", url: "https://github.com/octo/repo", provider: "github", is_private: true, default_branch: "main", created_at: "2026-11-15T10:30:00Z" };

const PENDING= { stages: { git: "pending", dfd: "pending", stride_linddun: "pending" }, lastAnalysisAt: null };

const answer= (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("listRepositories", () => {
  it("asks the backend through the session proxy and maps the rows", async () => {
    const fetcher= answer(200, [row]);

    const result= await listRepositories(fetcher);

    expect(fetcher).toHaveBeenCalledWith("/api/backend/repositories", undefined);
    expect(result).toEqual([{ id: "r1", name: "Octo/Repo", isPrivate: true, defaultBranch: "main", addedAt: "2026-11-15T10:30:00Z", analysis: PENDING }]);
  });

  it("maps the analysis stages and the last analysis date", async () => {
    const analysis= { stages: { git: "completed", dfd: "running", stride_linddun: "pending" }, last_analysis_at: "2026-12-01T09:00:00Z" };

    const result= await listRepositories(answer(200, [{ ...row, analysis }]));

    expect(result[0].analysis).toEqual({ stages: { git: "completed", dfd: "running", stride_linddun: "pending" }, lastAnalysisAt: "2026-12-01T09:00:00Z" });
  });

  it("accepts the needs_app stage status", async () => {
    const analysis= { stages: { git: "completed", dfd: "needs_app", stride_linddun: "pending" }, last_analysis_at: null };

    const result= await listRepositories(answer(200, [{ ...row, analysis }]));

    expect(result[0].analysis.stages.dfd).toBe("needs_app");
  });

  it("falls back to pending for unknown stage values and a bad date", async () => {
    const analysis= { stages: { git: "weird", dfd: "failed" }, last_analysis_at: "not a date" };

    const result= await listRepositories(answer(200, [{ ...row, analysis }]));

    expect(result[0].analysis).toEqual({ stages: { git: "pending", dfd: "failed", stride_linddun: "pending" }, lastAnalysisAt: null });
  });

  it("returns an empty list for a new user", async () => {
    expect(await listRepositories(answer(200, []))).toEqual([]);
  });

  it("accepts a repository without a default branch", async () => {
    const result= await listRepositories(answer(200, [{ ...row, default_branch: null }]));

    expect(result[0].defaultBranch).toBeNull();
  });

  it("rejects an answer with the wrong shape", async () => {
    await expect(listRepositories(answer(200, [{ id: "x" }]))).rejects.toThrow("Could not load your repositories");
    await expect(listRepositories(answer(200, { rows: [] }))).rejects.toBeInstanceOf(ApiError);
  });

  it.each([
    [401, "Your session expired. Sign in again."],
    [500, "Could not load your repositories. Please try again."],
    [503, "Could not load your repositories. Please try again."],
  ])("explains a %i answer", async (status, message) => {
    await expect(listRepositories(answer(status, { detail: "x" }))).rejects.toMatchObject({ message, status });
  });

  it("explains a network failure", async () => {
    const down= vi.fn(async () => { throw new TypeError("fetch failed"); });

    await expect(listRepositories(down)).rejects.toThrow("Could not reach RepoPrint");
  });
});

describe("associateRepository", () => {
  it("posts the GitHub URL and returns the saved repository", async () => {
    const fetcher= answer(201, row);

    const saved= await associateRepository("octo/repo", fetcher);

    const [path, init]= fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/api/backend/repositories");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ url: "https://github.com/octo/repo" });
    expect(saved).toMatchObject({ id: "r1", name: "Octo/Repo", isPrivate: true });
  });

  it.each([
    [400, "Enter a valid GitHub repository URL."],
    [401, "Your session expired. Sign in again."],
    [404, "Repository not found, or your GitHub account has no access to it."],
    [429, "GitHub rate limit reached. Try again in a while."],
    [502, "GitHub did not respond. Please try again."],
    [503, "GitHub did not respond. Please try again."],
  ])("explains a %i answer", async (status, message) => {
    await expect(associateRepository("o/r", answer(status, { detail: "erro" }))).rejects.toMatchObject({ message, status });
  });

  it("tells a duplicate from a broken GitHub connection by the 409 detail", async () => {
    await expect(associateRepository("o/r", answer(409, { detail: "Este repositório já está associado" })))
      .rejects.toThrow("This repository is already associated.");
    await expect(associateRepository("o/r", answer(409, { detail: "A ligação ao GitHub deixou de ser válida. Liga a conta outra vez." })))
      .rejects.toThrow("Your GitHub connection is no longer valid. Connect GitHub again in Account, under GitHub access.");
  });

  it("copes with an error body that is not JSON", async () => {
    const broken= vi.fn(async () => new Response("<html>", { status: 409 }));

    await expect(associateRepository("o/r", broken)).rejects.toThrow("already associated");
  });

  it("rejects a success answer with the wrong shape", async () => {
    await expect(associateRepository("o/r", answer(201, { id: 1 }))).rejects.toBeInstanceOf(ApiError);
  });

  it("explains a network failure", async () => {
    const down= vi.fn(async () => { throw new TypeError("fetch failed"); });

    await expect(associateRepository("o/r", down)).rejects.toThrow("Could not reach RepoPrint");
  });
});

describe("reportStrideLinddun", () => {
  const done= { stages: { git: "completed", dfd: "completed", stride_linddun: "completed" }, last_analysis_at: "2026-12-08T10:00:00Z" };

  it("puts the outcome through the session proxy and maps the new progress", async () => {
    const fetcher= answer(200, done);

    const result= await reportStrideLinddun("octo/repo", "completed", fetcher);

    expect(fetcher).toHaveBeenCalledWith("/api/backend/repositories/analysis/stride_linddun", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repository: "octo/repo", status: "completed" }),
    });
    expect(result).toEqual({ stages: { git: "completed", dfd: "completed", stride_linddun: "completed" }, lastAnalysisAt: "2026-12-08T10:00:00Z" });
  });

  it("sends a failure too", async () => {
    const fetcher= answer(200, { ...done, stages: { ...done.stages, stride_linddun: "failed" } });

    const result= await reportStrideLinddun("octo/repo", "failed", fetcher);

    const [, init]= fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ repository: "octo/repo", status: "failed" });
    expect(result.stages.stride_linddun).toBe("failed");
  });

  it.each([
    [404, "Could not save the progress of the threat analysis."],
    [401, "Your session expired. Sign in again."],
    [500, "Could not save the progress of the threat analysis."],
  ])("rejects a %i answer", async (status, message) => {
    const error= await reportStrideLinddun("octo/repo", "completed", answer(status, { detail: "x" })).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe(message);
    expect((error as ApiError).status).toBe(status);
  });

  it("rejects a success answer with the wrong shape", async () => {
    await expect(reportStrideLinddun("octo/repo", "completed", answer(200, [1, 2]))).rejects.toBeInstanceOf(ApiError);
  });

  it("explains a network failure", async () => {
    const fetcher= vi.fn(async () => { throw new TypeError("network"); });

    await expect(reportStrideLinddun("octo/repo", "completed", fetcher)).rejects.toThrow("Could not reach RepoPrint");
  });
});

describe("associateErrorMessage", () => {
  it("falls back to the GitHub message for unknown statuses", () => {
    expect(associateErrorMessage(418)).toBe("GitHub did not respond. Please try again.");
  });
});

describe("formatAdded", () => {
  it("shows the day, short month and year in UTC", () => {
    expect(formatAdded("2026-11-15T23:30:00Z")).toBe("15 Nov 2026");
  });
});

describe("repository names", () => {
  it.each([
    ["https://github.com/Octo/Repo", "Octo/Repo"],
    ["github.com/octo/repo.git", "octo/repo"],
    ["  https://www.github.com/octo/repo/tree/main?tab=x ", "octo/repo"],
    ["https://gitlab.com/octo/repo", null],
    ["https://github.com/octo", null],
    ["https://github.com/a--b/repo", null],
  ])("parses %s", (input, expected) => {
    expect(parseGithubRepository(input)).toBe(expected);
  });

  it("round-trips a name through its slug", () => {
    expect(repoSlug("octo/repo")).toBe("octo--repo");
    expect(repoFromSlug("octo--repo")).toBe("octo/repo");
    expect(repoFromSlug("octo")).toBeNull();
  });
});
