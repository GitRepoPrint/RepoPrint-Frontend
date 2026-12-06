export type ActivityMetrics = { prMergeHours: number | null; commitsPerMonth: number };

const MERGE_BEST_HOURS = 8;
const MERGE_WORST_HOURS = 72;
const COMMITS_FOR_FULL_SCORE = 30;
const WEIGHTS = { merge: 0.35, activity: 0.25 };
const SHARE = { merge: WEIGHTS.merge / (WEIGHTS.merge + WEIGHTS.activity), activity: WEIGHTS.activity / (WEIGHTS.merge + WEIGHTS.activity) };

const clamp = (value: number) => Math.min(100, Math.max(0, value));

const mergeScore = (hours: number | null) => hours === null ? 0 : clamp(((MERGE_WORST_HOURS - hours) / (MERGE_WORST_HOURS - MERGE_BEST_HOURS)) * 100);
const activityScore = (commits: number) => clamp((commits / COMMITS_FOR_FULL_SCORE) * 100);

export function hygieneGradeWithoutOwners(git: ActivityMetrics) {
  const merge = mergeScore(git.prMergeHours);
  const activity = activityScore(git.commitsPerMonth);
  const total = merge * SHARE.merge + activity * SHARE.activity;
  return { total: Math.round(total), merge: Math.round(merge), activity: Math.round(activity) };
}
