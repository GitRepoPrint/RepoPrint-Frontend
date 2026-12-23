import type { InstantActivity } from "@/lib/api/types";
import { formatClock } from "@/lib/format";

export function cachedMessage(activity: Pick<InstantActivity, "fetchedAt" | "refreshAvailableAt">): string {
  return `Showing the result from ${formatClock(activity.fetchedAt)}. Wait until ${formatClock(activity.refreshAvailableAt)} to analyze this repository again.`;
}
