export type ActivityStatusKey= "archived" | "stopped" | "low" | "active" | "very-active";

export interface ActivityStatus {
  key: ActivityStatusKey;
  label: string;
  rule: string;
}

export const ACTIVITY_STATUSES: ActivityStatus[]= [
  { key: "archived", label: "Archived", rule: "The owner archived the repository." },
  { key: "stopped", label: "Stopped", rule: "No commits." },
  { key: "low", label: "Low activity", rule: "1 to 10 commits." },
  { key: "active", label: "Active", rule: "11 to 80 commits." },
  { key: "very-active", label: "Very active", rule: "81 or more commits." },
];

const LOW_MAX= 10;
const ACTIVE_MAX= 80;

export function activityStatus(archived: boolean, commitsLast90d: number): ActivityStatus {
  const key: ActivityStatusKey= archived
    ? "archived"
    : commitsLast90d === 0
      ? "stopped"
      : commitsLast90d <= LOW_MAX
        ? "low"
        : commitsLast90d <= ACTIVE_MAX
          ? "active"
          : "very-active";
  return ACTIVITY_STATUSES.find((status) => status.key=== key)!;
}
