import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { fetchGithubActivity } from "./activity";
import { fakeGithub } from "./fake-github";

const NOW= new Date("2026-12-06T12:00:00Z");

describe("fetchGithubActivity", () => {
  it("reads the details and the 90 day commit count", async () => {
    const { fetcher }= fakeGithub({ commits90d: 40, lastCommitAt: "2026-12-04T09:30:00Z" });

    const data= await fetchGithubActivity("o", "r", { fetcher, now: NOW });

    expect(data).toMatchObject({
      owner: "o",
      repo: "r",
      defaultBranch: "main",
      archived: false,
      stars: 7,
      forks: 2,
      license: "MIT License",
      createdAt: "2020-05-01T10:00:00Z",
      openIssuesAndPrs: 10,
      commitsLast90d: 40,
      lastCommitAt: "2026-12-04T09:30:00Z",
    });
  });

  it("counts a single commit and no commit without a Link header", async () => {
    const one= await fetchGithubActivity("o", "r", { fetcher: fakeGithub({ commits90d: 1 }).fetcher, now: NOW });
    const none= await fetchGithubActivity("o", "r", { fetcher: fakeGithub({ commits90d: 0 }).fetcher, now: NOW });

    expect(one.commitsLast90d).toBe(1);
    expect(none.commitsLast90d).toBe(0);
    expect(none.lastCommitAt).toBeNull();
  });

  it("asks for the commits since 90 days before now", async () => {
    const { fetcher, calls }= fakeGithub();

    await fetchGithubActivity("o", "r", { fetcher, now: NOW });

    const commits= calls.find((call) => call.url.pathname.endsWith("/commits"))!;
    expect(commits.url.searchParams.get("since")).toBe("2026-09-07T12:00:00Z");
    expect(commits.url.searchParams.get("per_page")).toBe("1");
  });

  it("falls back to the SPDX id and to no license", async () => {
    const named= await fetchGithubActivity("o", "r", { fetcher: fakeGithub({ license: { name: null, spdx_id: "MIT" } }).fetcher, now: NOW });
    const none= await fetchGithubActivity("o", "r", { fetcher: fakeGithub({ license: null }).fetcher, now: NOW });

    expect(named.license).toBe("MIT");
    expect(none.license).toBeNull();
  });

  it("keeps the archived flag", async () => {
    const { fetcher }= fakeGithub({ archived: true });

    expect((await fetchGithubActivity("o", "r", { fetcher, now: NOW })).archived).toBe(true);
  });

  it("only sends headers that need no CORS preflight", async () => {
    const { fetcher, calls }= fakeGithub();

    await fetchGithubActivity("o", "r", { fetcher, now: NOW });

    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) expect(Object.keys(call.headers)).toEqual(["Accept"]);
  });

  it("spends 2 requests and records each one with its purpose", async () => {
    const { fetcher, calls }= fakeGithub();

    const data= await fetchGithubActivity("o", "r", { fetcher, now: NOW });

    expect(calls).toHaveLength(2);
    expect(data.requests).toHaveLength(2);
    expect(data.requests.map((request) => request.path).sort()).toEqual(["/repos/o/r", "/repos/o/r/commits"]);
    for (const request of data.requests) {
      expect(request).toMatchObject({ method: "GET", status: 200 });
      expect(request.why.length).toBeGreaterThan(10);
    }
    expect(data.requests.find((request) => request.path.endsWith("/commits"))!.query).toEqual({ per_page: "1", since: "2026-09-07T12:00:00Z" });
  });

  it("spends only 2 requests on a repository that does not exist", async () => {
    const { fetcher, calls }= fakeGithub({ missing: true });

    await expect(fetchGithubActivity("o", "r", { fetcher, now: NOW })).rejects.toMatchObject({ status: 404 });

    expect(calls).toHaveLength(2);
  });

  it("spends only 2 requests on an empty repository", async () => {
    const { fetcher, calls }= fakeGithub({ empty: true });

    await expect(fetchGithubActivity("o", "r", { fetcher, now: NOW })).rejects.toMatchObject({ status: 422 });

    expect(calls).toHaveLength(2);
  });
});

describe("errors", () => {
  it("turns an empty repository into a 422", async () => {
    const { fetcher }= fakeGithub({ empty: true });

    const failure= fetchGithubActivity("o", "r", { fetcher });

    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({ status: 422, message: "This repository is empty." });
  });

  it("turns a missing repository into a 404", async () => {
    const { fetcher }= fakeGithub({ missing: true });

    await expect(fetchGithubActivity("o", "r", { fetcher })).rejects.toMatchObject({ status: 404 });
  });

  it("tells when the rate limit resets", async () => {
    const { fetcher }= fakeGithub({ limited: true });

    const failure= fetchGithubActivity("o", "r", { fetcher });

    await expect(failure).rejects.toMatchObject({ status: 429 });
    await expect(failure).rejects.toThrow(/rate limit reached for your network\. Try again at \d\d:\d\d\./);
  });

  it("treats a secondary limit with retry-after as a rate limit", async () => {
    const fetcher= async () => new Response(null, { status: 403, headers: { "retry-after": "60" } });

    await expect(fetchGithubActivity("o", "r", { fetcher })).rejects.toMatchObject({ status: 429 });
  });

  it("turns other GitHub failures into a 502", async () => {
    const fetcher= async () => new Response(null, { status: 500 });

    await expect(fetchGithubActivity("o", "r", { fetcher })).rejects.toMatchObject({ status: 502 });
  });

  it("lets network failures through", async () => {
    const fetcher= async (): Promise<Response> => {
      throw new TypeError("Failed to fetch");
    };

    await expect(fetchGithubActivity("o", "r", { fetcher })).rejects.toBeInstanceOf(TypeError);
  });
});
