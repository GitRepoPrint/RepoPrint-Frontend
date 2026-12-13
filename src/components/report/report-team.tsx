import type { ReactNode } from "react";
import type { RepositoryAnalysis, TeamStats } from "@/lib/api/types";
import { average, DAY_NAMES, DAY_ORDER, formatHour, HOUR_MARKS, MERGE_TARGET_HOURS, summarize } from "@/lib/team-summary";

// A equipa e a higiene do repositório no relatório formal. Os gráficos são SVG estáticos com cores fixas: o do separador
// Team mostra um de cada vez, tem estado e usa as cores do tema, que no tema escuro continuam escuras ao imprimir.

const NA= "Not available";
const BAR = "#6d4fc4";
const WARN = "#b45309";
const INK = "#27272a";
const MUTED = "#71717a";
const EMPTY = "#f4f4f5";

export function ciText({ source, hygiene: { quality } }: Pick<RepositoryAnalysis, "source" | "hygiene">) {
  if (quality.ci?.passing == null) return `CI status ${NA.toLowerCase()}`;
  return `CI checks ${quality.ci.passing ? "passing" : "failing"} on the latest ${source === "git" ? "completed run" : "analyzed commit"}`;
}

const WIDTH = 340;
const HEIGHT = 150;
const PLOT = { left: 2, right: 44, top: 14, bottom: 16 };

/** Colunas com uma linha de referência. Os valores escrevem-se em todas quando são poucas; senão só na maior e nas que passam. */
function Bars({ label, values, line, lineName, warnAbove, ends }: {
  label: string;
  values: number[];
  line: number;
  lineName: string;
  warnAbove?: number;
  ends: [string, string];
}) {
  const top = Math.max(line, 1, ...values) * 1.15;
  const plotW = WIDTH - PLOT.left - PLOT.right;
  const base = HEIGHT - PLOT.bottom;
  const plotH = base - PLOT.top;
  const slot = plotW / values.length;
  const width = Math.max(2, Math.min(24, slot - 2));
  const peak = Math.max(...values);
  const lineY = base - (line / top) * plotH;
  const column = (value: number, index: number) => {
    const h = (value / top) * plotH;
    return { x: PLOT.left + index * slot + (slot - width) / 2, y: base - h, h };
  };
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${label}: ${values.join(", ")}`}>
      {values.map((value, index) => {
        const { x, y, h } = column(value, index);
        const r = Math.min(4, width / 2, h);
        const over = warnAbove !== undefined && value > warnAbove;
        return value > 0 && <path key={index} d={`M${x} ${base}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${base}Z`} fill={over ? WARN : BAR} />;
      })}
      <line x1={PLOT.left} x2={WIDTH - PLOT.right} y1={base} y2={base} stroke="#d4d4d8" />
      <line x1={PLOT.left} x2={WIDTH - PLOT.right} y1={lineY} y2={lineY} stroke={MUTED} strokeWidth="1.2" strokeDasharray="6 4" />
      {/* os valores por cima da linha, com um halo branco para se lerem onde a cruzam */}
      {values.map((value, index) => {
        const { x, y } = column(value, index);
        const shown = values.length <= 14 || value === peak || (warnAbove !== undefined && value > warnAbove);
        return shown && <text key={index} x={x + width / 2} y={y - 3} textAnchor="middle" fontSize="8.5" fill={INK} stroke="#fff" strokeWidth="2.5" paintOrder="stroke">{value}</text>;
      })}
      <text x={WIDTH - PLOT.right + 4} y={lineY + 3} fontSize="8.5" fill={MUTED}>{lineName}</text>
      <text x={PLOT.left} y={HEIGHT - 4} fontSize="8.5" fill={MUTED}>{ends[0]}</text>
      <text x={WIDTH - PLOT.right} y={HEIGHT - 4} fontSize="8.5" fill={MUTED} textAnchor="end">{ends[1]}</text>
    </svg>
  );
}

/** De quase branco ao roxo da marca; uma célula sem commits fica cinzenta. */
function heat(value: number, peak: number) {
  if (!value) return EMPTY;
  const share = 0.18 + (value / peak) * 0.82;
  const mix = (to: number) => Math.round(255 + (to - 255) * share).toString(16).padStart(2, "0");
  return `#${mix(0x6d)}${mix(0x4f)}${mix(0xc4)}`;
}

function Heatmap({ punchCard }: { punchCard: number[][] }) {
  const peak = Math.max(1, ...punchCard.flat());
  const left = 30;
  const cell = 27.5;
  const rowH = 12;
  const width = left + 24 * cell;
  const gridBottom = 7 * rowH;
  return (
    <svg viewBox={`0 0 ${width} ${gridBottom + 32}`} role="img" aria-label="Commits by day of the week and hour of the day">
      {DAY_ORDER.map((day, row) => (
        <g key={day}>
          <text x={0} y={row * rowH + 10} fontSize="9" fill={MUTED}>{DAY_NAMES[day].slice(0, 3)}</text>
          {punchCard[day].map((value, hour) => (
            <rect key={hour} x={left + hour * cell} y={row * rowH} width={cell - 2} height={rowH - 2} rx="2" fill={heat(value, peak)}>
              <title>{`${DAY_NAMES[day]} ${formatHour(hour)}: ${value} commits`}</title>
            </rect>
          ))}
        </g>
      ))}
      {HOUR_MARKS.map((hour) => <text key={hour} x={left + hour * cell} y={gridBottom + 9} fontSize="9" fill={MUTED}>{formatHour(hour)}</text>)}
      <text x={left} y={gridBottom + 26} fontSize="9" fill={MUTED}>Less</text>
      {[0, 0.25, 0.5, 0.75, 1].map((level, index) => (
        <rect key={level} x={left + 24 + index * 14} y={gridBottom + 18} width="11" height="10" rx="2" fill={heat(level * peak, peak)} />
      ))}
      <text x={left + 98} y={gridBottom + 26} fontSize="9" fill={MUTED}>More ({peak} {peak === 1 ? "commit" : "commits"})</text>
    </svg>
  );
}

function Figure({ title, notes, wide, children }: { title: string; notes: (string | false | null | undefined)[]; wide?: boolean; children: ReactNode }) {
  return (
    <figure className={wide ? "formal-chart wide" : "formal-chart"}>
      <h3>{title}</h3>
      {children}
      <figcaption>{notes.filter((note): note is string => Boolean(note)).map((note) => <p key={note}>{note}</p>)}</figcaption>
    </figure>
  );
}

function Charts({ team }: { team: TeamStats }) {
  const weeks = team.weeklyCommits?.length ? team.weeklyCommits : null;
  const prs = team.recentPrs?.length ? [...team.recentPrs].sort((a, b) => a.number - b.number) : null;
  const card = team.punchCard;
  if (!weeks && !prs && !card) return <p>There is no commit or pull request history to chart.</p>;
  const mean = weeks ? average(weeks) : 0;
  return (
    <div className="formal-charts">
      {weeks && (
        <Figure title="Commits per week" notes={[summarize("commits", team), !card && team.chartNote]}>
          <Bars label="Commits per week" values={weeks} line={mean} lineName={`avg ${mean}`} ends={[`${weeks.length} weeks ago`, "This week"]} />
        </Figure>
      )}
      {prs && (
        <Figure title="PR merge time (hours)" notes={[summarize("merge", team), `Orange columns took more than ${MERGE_TARGET_HOURS}h.`]}>
          <Bars label="Hours to merge" values={prs.map((pr) => pr.hours)} line={MERGE_TARGET_HOURS} lineName={`${MERGE_TARGET_HOURS}h target`} warnAbove={MERGE_TARGET_HOURS} ends={[`PR #${prs[0].number}`, `PR #${prs[prs.length - 1].number}`]} />
        </Figure>
      )}
      {card && (
        <Figure wide title="Activity by day and hour" notes={[summarize("activity", team), team.chartNote]}>
          <Heatmap punchCard={card} />
        </Figure>
      )}
    </div>
  );
}

function Tile({ value, label, note }: { value: string | number; label: string; note?: string | null }) {
  return (
    <div>
      <strong>{value}</strong>
      <span>{label}</span>
      {note && <small>{note}</small>}
    </div>
  );
}

/** Secção 05 do relatório do dashboard. Numa análise real os nomes dos contribuidores não saem do ecrã. */
export function ReportTeam({ analysis }: { analysis: RepositoryAnalysis }) {
  const { team, hygiene } = analysis;
  const { branches, quality, license, languages } = hygiene;
  const real = analysis.source === "git";
  const other = branches.total === null ? null : branches.total - 1 - branches.protectedBranches.length;
  return (
    <>
      <div className="formal-team-stats">
        <Tile value={team.commits30d} label="commits in the last 30 days" />
        <Tile value={team.commits90d} label="commits in the last 90 days" note={`About ${Math.round(team.commits90d / (90 / 7))} per week`} />
        <Tile value={team.prMergeHours === null ? "N/A" : `${team.prMergeHours}h`} label="median PR merge time" note={team.prMergeStatus} />
        <Tile value={team.activeContributors ?? team.contributors?.length ?? NA} label="active contributors" />
      </div>

      <Charts team={team} />

      <div className="formal-team-block">
        <h3 className="formal-subheading">Contributors</h3>
        {team.contributors ? (
          <>
            <table className="formal-table">
              <thead><tr><th>Contributor</th><th>Commits</th><th>PRs made</th><th>Review participation</th></tr></thead>
              <tbody>
                {team.contributors.map((person, index) => (
                  <tr key={index}>
                    <td><strong>{real ? `Contributor ${index + 1}` : person.name}</strong></td>
                    <td>{person.commits}</td>
                    <td>{person.prsMade ?? NA}</td>
                    <td>{person.reviewParticipation === null ? NA : `${person.reviewParticipation}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="formal-team-note">{[team.contributorsNote, real && "Names are withheld in exported reports."].filter(Boolean).join(" ")}</p>
          </>
        ) : <p>Contributor data is not available.</p>}
      </div>

      <div className="formal-team-block">
        <h3 className="formal-subheading">Repository hygiene</h3>
        <table className="formal-table">
          <tbody>
            <tr>
              <th>Branches</th>
              <td>
                <code>{branches.defaultBranch}</code> (default{branches.protected ? ", protected" : branches.protected === false ? ", not protected" : ""})
                {branches.protectedBranches.map((name) => <span key={name}> · <code>{name}</code> (protected)</span>)}
                {other !== null && <span> · {other} other branches not protected</span>}
                {branches.rules && branches.rules.length > 0 && <span> · Rules: {branches.rules.join(", ")}</span>}
              </td>
            </tr>
            <tr>
              <th>Tests / CI</th>
              <td>
                {quality.coverage !== null && `${quality.coverage}% test coverage · `}
                {ciText(analysis)}
                {real && quality.ci?.provider ? ` (${quality.ci.provider})` : ""}
              </td>
            </tr>
            {real && <tr><th>License</th><td>{license.name ?? "No license found"}</td></tr>}
            {languages && <tr><th>Languages</th><td>{languages.map((l) => `${l.name} ${l.percent}%`).join(" · ")}</td></tr>}
            {team.codeOwnersCoverage !== null && <tr><th>Code Owners</th><td>{team.codeOwnersCoverage}% coverage</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
