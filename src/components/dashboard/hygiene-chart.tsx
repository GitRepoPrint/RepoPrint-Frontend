"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { TeamStats } from "@/lib/api/types";
import { average, DAY_NAMES, DAY_ORDER, formatHour, HOUR_MARKS, MERGE_TARGET_HOURS, summarize } from "@/lib/team-summary";
import type { TeamView } from "@/lib/team-summary";

const VIEWS: { id: TeamView; label: string }[] = [
  { id: "commits", label: "Commits per week" },
  { id: "merge", label: "PR merge time" },
  { id: "activity", label: "Activity by day and hour" },
];

function Bars({ values, labels, lineAt, limit, warnAbove, caption, unit }: {
  values: number[];
  labels: [string, string];
  lineAt: number;
  limit: number;
  warnAbove?: number;
  caption: string;
  unit: string;
}) {
  const top = Math.max(limit, 1, ...values) * 1.18;
  return (
    <figure className="chart-figure">
      <div className="chart-plot" role="img" aria-label={`${caption}: ${values.join(", ")} ${unit}`}>
        <span className="chart-line" style={{ bottom: `${(lineAt / top) * 100}%` }} />
        {values.map((value, index) => (
          <span className="chart-column" key={index} title={`${value} ${unit}`}>
            <span
              className={warnAbove !== undefined && value > warnAbove ? "chart-bar warn" : "chart-bar"}
              style={{ height: `${(value / top) * 100}%` }}
            >
              <b>{value}</b>
            </span>
          </span>
        ))}
      </div>
      <div className="chart-axis"><span>{labels[0]}</span><span>{labels[1]}</span></div>
      <figcaption className="chart-legend"><span className="chart-legend-line" aria-hidden="true" />{caption}</figcaption>
    </figure>
  );
}

function Unavailable({ label }: { label: string }) {
  return (
    <figure className="chart-figure">
      <div className="chart-plot chart-unavailable" role="img" aria-label={`${label}: not available`}>Not available</div>
    </figure>
  );
}

function Heatmap({ punchCard }: { punchCard: number[][] }) {
  const peak = Math.max(1, ...punchCard.flat());
  return (
    <figure className="chart-figure">
      <div className="chart-heat" role="img" aria-label="Commits by day of the week and hour of the day">
        {DAY_ORDER.map((day) => (
          <div className="chart-heat-row" key={day}>
            <span className="chart-heat-day">{DAY_NAMES[day].slice(0, 3)}</span>
            {punchCard[day].map((value, hour) => (
              <span
                className="chart-heat-cell"
                key={hour}
                title={`${DAY_NAMES[day]} ${formatHour(hour)}: ${value} commits`}
                style={value ? { background: `color-mix(in srgb, var(--c-accent) ${Math.round(18 + (value / peak) * 82)}%, var(--c-surface))` } : undefined}
              />
            ))}
          </div>
        ))}
        <div className="chart-heat-row chart-heat-hours" aria-hidden="true">
          <span className="chart-heat-day" />
          {HOUR_MARKS.map((hour) => <span key={hour}>{formatHour(hour)}</span>)}
        </div>
      </div>
      <figcaption className="chart-legend">
        Less
        {[0, 25, 50, 75, 100].map((level) => (
          <span
            key={level}
            className="chart-heat-swatch"
            aria-hidden="true"
            style={{ background: level ? `color-mix(in srgb, var(--c-accent) ${level}%, var(--c-surface))` : undefined }}
          />
        ))}
        More
      </figcaption>
    </figure>
  );
}

export function HygieneChart({ team }: { team: TeamStats }) {
  const [view, setView] = useState<TeamView>("commits");

  const weeks = team.weeklyCommits?.length ? team.weeklyCommits : null;
  const prs = team.recentPrs?.length ? [...team.recentPrs].sort((a, b) => a.number - b.number) : null;
  const mean = weeks ? average(weeks) : 0;
  const summary = summarize(view, team);

  return (
    <Tabs asChild value={view} onValueChange={(next) => setView(next as TeamView)}>
      <section className="hygiene-chart" aria-labelledby="hygiene-chart-title">
        <header className="hygiene-chart-header">
          <h4 id="hygiene-chart-title">Git activity</h4>
          <TabsList className="chart-tabs" aria-label="Chart">
            {VIEWS.map((item) => (
              <TabsTrigger key={item.id} value={item.id} className="chart-tab">
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </header>

        <TabsContent value={view}>
          {view === "commits" && !weeks && <Unavailable label="Commits per week" />}
          {view === "commits" && weeks && (
            <Bars
              values={weeks}
              labels={[`${weeks.length} weeks ago`, "This week"]}
              lineAt={mean}
              limit={mean}
              caption={`Average, ${mean} commits per week`}
              unit="commits"
            />
          )}
          {view === "merge" && !prs && <Unavailable label="PR merge time" />}
          {view === "merge" && prs && (
            <Bars
              values={prs.map((pr) => pr.hours)}
              labels={[`PR #${prs[0].number}`, `PR #${prs[prs.length - 1].number}`]}
              lineAt={MERGE_TARGET_HOURS}
              limit={MERGE_TARGET_HOURS}
              warnAbove={MERGE_TARGET_HOURS}
              caption={`Hours to merge. Line marks ${MERGE_TARGET_HOURS}h`}
              unit="hours"
            />
          )}
          {view === "activity" && !team.punchCard && <Unavailable label="Activity by day and hour" />}
          {view === "activity" && team.punchCard && <Heatmap punchCard={team.punchCard} />}
          {summary && <p className="chart-summary">{summary}</p>}
          {view !== "merge" && team.chartNote && <p className="chart-summary">{team.chartNote}</p>}
        </TabsContent>
      </section>
    </Tabs>
  );
}
