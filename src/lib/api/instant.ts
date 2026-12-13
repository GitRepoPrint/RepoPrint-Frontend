import { activityStatus } from "@/lib/activity-status";
import { getActivity } from "@/lib/github/get-activity";
import type { InstantReport } from "./types";

export async function analyzeInstant(repository: string): Promise<InstantReport> {
  const [owner, repo]= repository.split("/");
  const { activity, fetchedAt, refreshAvailableAt, cached }= await getActivity(owner, repo);
  return {
    repository,
    branch: activity.defaultBranch,
    analyzedAt: fetchedAt,
    commitsPerMonth: Math.round(activity.commitsLast90d / 3),
    prMergeHours: null,
    activity: {
      fetchedAt,
      refreshAvailableAt,
      cached,
      status: activityStatus(activity.archived, activity.commitsLast90d).key,
      commitsLast90d: activity.commitsLast90d,
      lastCommitAt: activity.lastCommitAt,
      facts: {
        stars: activity.stars,
        forks: activity.forks,
        license: activity.license,
        createdAt: activity.createdAt,
        openIssuesAndPrs: activity.openIssuesAndPrs,
      },
      requests: activity.requests,
    },
  };
}
