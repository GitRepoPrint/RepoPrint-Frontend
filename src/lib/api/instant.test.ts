import { beforeEach, describe, expect, it, vi } from "vitest";

const getActivity= vi.fn();
vi.mock("@/lib/github/get-activity", () => ({ getActivity }));

const { analyzeInstant }= await import("./instant");

const REQUESTS= [{ method: "GET", path: "/repos/pallets/click", query: {}, status: 200, why: "Repository details" }];

const RESULT= {
  activity: {
    defaultBranch: "main",
    archived: false,
    stars: 15000,
    forks: 1400,
    license: "BSD 3-Clause",
    createdAt: "2014-04-24T10:00:00Z",
    openIssuesAndPrs: 180,
    commitsLast90d: 31,
    lastCommitAt: "2026-12-04T09:30:00Z",
    requests: REQUESTS,
  },
  fetchedAt: "2026-11-15T10:30:00.000Z",
  refreshAvailableAt: "2026-11-15T10:40:00.000Z",
  cached: false,
};

beforeEach(() => {
  getActivity.mockReset();
  getActivity.mockResolvedValue(RESULT);
});

describe("analyzeInstant", () => {
  it("returns the activity status and the repository facts", async () => {
    const report= await analyzeInstant("pallets/click");

    expect(report).toEqual({
      repository: "pallets/click",
      branch: "main",
      analyzedAt: RESULT.fetchedAt,
      commitsPerMonth: 10,
      prMergeHours: null,
      activity: {
        fetchedAt: RESULT.fetchedAt,
        refreshAvailableAt: RESULT.refreshAvailableAt,
        cached: false,
        status: "active",
        commitsLast90d: 31,
        lastCommitAt: "2026-12-04T09:30:00Z",
        facts: { stars: 15000, forks: 1400, license: "BSD 3-Clause", createdAt: "2014-04-24T10:00:00Z", openIssuesAndPrs: 180 },
        requests: REQUESTS,
      },
    });
    expect(getActivity).toHaveBeenCalledWith("pallets", "click");
  });

  it("calls an archived repository archived and one without commits stopped", async () => {
    getActivity.mockResolvedValueOnce({ ...RESULT, activity: { ...RESULT.activity, archived: true } });
    getActivity.mockResolvedValueOnce({ ...RESULT, activity: { ...RESULT.activity, commitsLast90d: 0, lastCommitAt: null } });

    expect((await analyzeInstant("a/b")).activity.status).toBe("archived");
    expect((await analyzeInstant("a/b")).activity.status).toBe("stopped");
  });

  it("asks GitHub even for the old demo repository name", async () => {
    await analyzeInstant("deti-org/payment-service");

    expect(getActivity).toHaveBeenCalledWith("deti-org", "payment-service");
  });
});
