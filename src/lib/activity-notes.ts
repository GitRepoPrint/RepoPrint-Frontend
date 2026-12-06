import type { InstantActivity } from "@/lib/api/types";
import { formatClock } from "@/lib/format";

export const DATA_TIME_ZONE= "UTC";

export function cachedMessage(activity: Pick<InstantActivity, "fetchedAt" | "refreshAvailableAt">): string {
  return `Showing the result from ${formatClock(activity.fetchedAt)}. Wait until ${formatClock(activity.refreshAvailableAt)} to analyze this repository again.`;
}
