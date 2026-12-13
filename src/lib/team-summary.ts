import type { TeamStats } from "@/lib/api/types";

// Os números e as frases dos três gráficos de atividade: o separador Team e o relatório em PDF dizem o mesmo.

export type TeamView = "commits" | "merge" | "activity";

export const MERGE_TARGET_HOURS = 8;
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** A semana começa na segunda (o punch card começa no domingo). */
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const HOUR_MARKS = [0, 6, 12, 18];

export const formatHour = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

export const average = (values: number[]) => Math.round(values.reduce((sum, n) => sum + n, 0) / values.length);

export function median(values: number[]) {
  const sorted= [...values].sort((a, b) => a - b);
  const middle= Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function summarize(view: TeamView, team: TeamStats) {
  if (view === "commits") {
    const weeks = team.weeklyCommits;
    if (!weeks?.length) return null;
    return `Average of ${average(weeks)} commits per week over the last ${weeks.length} weeks. Busiest week: ${Math.max(...weeks)} commits.`;
  }
  if (view === "merge") {
    const prs = team.recentPrs;
    if (!prs?.length) return null;
    const typical= median(prs.map((pr) => pr.hours));
    const slow = prs.filter((pr) => pr.hours > MERGE_TARGET_HOURS).length;
    return `Median of ${typical.toFixed(1)}h from opened to merged. ${slow} of the last ${prs.length} pull requests took more than ${MERGE_TARGET_HOURS}h.`;
  }
  const card = team.punchCard;
  if (!card) return null;
  const perDay = card.map((hours) => hours.reduce((sum, n) => sum + n, 0));
  const perHour = Array.from({ length: 24 }, (_, hour) => card.reduce((sum, day) => sum + day[hour], 0));
  // sem commits não há dia mais ativo
  if (!perDay.some((n) => n > 0)) return "No commits to place by day and hour.";
  const zone = team.timeZone ? ` ${team.timeZone}` : "";
  return `Most commits land on ${DAY_NAMES[perDay.indexOf(Math.max(...perDay))]}s, around ${formatHour(perHour.indexOf(Math.max(...perHour)))}${zone}.`;
}
