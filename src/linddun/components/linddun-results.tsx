"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { ThreatPager, ThreatSearch, useThreatSearch } from "@/components/threats/threat-list-controls";
import type { LinddunFalsePositive } from "@/linddun/false-positives/api";
import { catalog } from "@/linddun/engine/engine";
import { evidenceText, threatKey } from "@/linddun/findings";
import type { LinddunReport, LinddunReview, LinddunThreat } from "@/linddun/engine/types";

type Props = {
  report: LinddunReport;
  falsePositives?: ReadonlyMap<string, LinddunFalsePositive>;
  /** Sem isto (análise sem login) não há ações. */
  onTriage?: (threat: LinddunThreat) => void;
  onUndo?: (falsePositive: LinddunFalsePositive) => void;
};

/**
 * Uma linha da tabela: uma ameaça detetada, ou uma carta para rever com pistas no repositório.
 * As cartas sem pistas não se mostram: são só as perguntas genéricas do baralho.
 */
type Row = { kind: "detected"; threat: LinddunThreat } | { kind: "review"; review: LinddunReview };
type Filter = "all" | Row["kind"];

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "detected", label: "Detected" },
  { value: "review", label: "Needs review" },
];

const muted = { color: "var(--c-text-2, #71717a)" };

const rowKey = (row: Row) => (row.kind === "detected" ? threatKey(row.threat) : `review:${row.review.card.id}`);

/** O texto em que a pesquisa procura: tudo o que a linha da tabela mostra. */
const searchText = (row: Row) => {
  if (row.kind === "detected") {
    const t = row.threat;
    return [t.category, t.threat_id, t.title, t.component_name, t.hotspot, ...t.threat_sources, t.description, ...t.evidence.map(evidenceText)].join(" ");
  }
  const { card, hints } = row.review;
  return [card.category, card.id, card.title, card.hotspot, ...card.threat_sources, card.description, ...card.elicitation_questions, ...hints.map(evidenceText)].join(" ");
};

function Evidence({ items }: { items: { detail: string; file?: string; line?: number }[] }) {
  return (
    <>
      <ul style={{ margin: "4px 0 0", paddingLeft: "16px" }}>
        {items.slice(0, 5).map((e) => <li key={evidenceText(e)}><code>{evidenceText(e)}</code></li>)}
      </ul>
      {items.length > 5 && <div className="threat-report-context">and {items.length - 5} more</div>}
    </>
  );
}

/**
 * Resultado da análise LINDDUN GO. Uma só tabela com o que se detetou (com provas) e as cartas para rever em que o
 * repositório deu pistas, cada linha com o seu estado.
 */
export function LinddunResults({ report, falsePositives = new Map(), onTriage, onUndo }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const active = report.threats.filter((t) => !falsePositives.has(threatKey(t)));
  const dismissed = report.threats.filter((t) => falsePositives.has(threatKey(t)));
  const needsReview = report.review.filter((r) => r.hints.length > 0);

  const rows: Row[] = [
    ...active.map((threat) => ({ kind: "detected" as const, threat })),
    ...needsReview.map((review) => ({ kind: "review" as const, review })),
  ];
  const filtered = filter === "all" ? rows : rows.filter((r) => r.kind === filter);
  const search = useThreatSearch(filtered, searchText);
  const columns = onTriage ? 6 : 5;

  const emptyRow = (message: ReactNode) => (
    <tr>
      <td colSpan={columns} style={{ ...muted, textAlign: "center", padding: "32px 16px" }}>{message}</td>
    </tr>
  );

  return (
    <div className="threat-report-view">
      <div className="threat-report-toolbar">
        {report.scope !== "code" && (
          <p style={{ ...muted, margin: 0 }}>Quick analysis based only on configuration files: threats that only show in the code are not detected.</p>
        )}
        {rows.length > 0 && (
          <div className="threat-report-toolbar-controls">
            <div className="threat-report-filter" role="group" aria-label="Filter LINDDUN threats by status">
              {FILTERS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  className={filter === value ? "active" : undefined}
                  onClick={() => { setFilter(value); search.setPage(1); }}
                >
                  {label} <span>{value === "all" ? rows.length : value === "detected" ? active.length : needsReview.length}</span>
                </button>
              ))}
            </div>
            <ThreatSearch value={search.query} onChange={search.setQuery} label="Search LINDDUN threats" />
          </div>
        )}
      </div>

      <div className="threat-report-table-wrap">
        <table className="formal-table formal-table-linddun">
          <thead>
            <tr>
              <th className="col-threat">Privacy Threat / Card</th>
              <th className="col-component">Affected component</th>
              <th className="col-hotspot">Hotspot</th>
              <th className="col-source">Threat source</th>
              <th className="col-desc">Description &amp; Evidence</th>
              {onTriage && <th className="col-actions">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && emptyRow("No privacy threats detected automatically and no cards with evidence to review.")}
            {rows.length > 0 && filtered.length === 0 && emptyRow(filter === "detected" ? "No privacy threats detected automatically." : "No cards with evidence to review.")}
            {filtered.length > 0 && search.matches.length === 0 && emptyRow(<>No threats match &ldquo;{search.query}&rdquo;.</>)}
            {search.visible.map((row) => {
              if (row.kind === "detected") {
                const t = row.threat;
                return (
                  <tr key={rowKey(row)}>
                    <td>
                      <span className="threat-report-status detected">Detected</span>
                      <strong>{t.category}</strong>
                      <div className="threat-report-context">[{t.threat_id}] {t.title}</div>
                    </td>
                    <td>{t.component_name}</td>
                    <td><span className="threat-report-hotspot-badge">{t.hotspot}</span></td>
                    <td>
                      <div className="threat-report-tags">
                        {t.threat_sources.map((s) => <span className="threat-report-tag" key={s}>{s}</span>)}
                      </div>
                    </td>
                    <td>
                      <div className="threat-report-desc">{t.description}</div>
                      <Evidence items={t.evidence} />
                    </td>
                    {onTriage && (
                      <td className="threat-report-action-cell">
                        <button type="button" className="threat-report-action" onClick={() => onTriage(t)}>Mark as False Positive</button>
                      </td>
                    )}
                  </tr>
                );
              }
              const { card, hints } = row.review;
              return (
                <tr key={rowKey(row)} className="threat-report-row-review">
                  <td>
                    <span className="threat-report-status review">Needs review</span>
                    <strong>{card.category}</strong>
                    <div className="threat-report-context">[{card.id}] {card.title}</div>
                  </td>
                  <td><span className="threat-report-context">Not tied to one component</span></td>
                  <td><span className="threat-report-hotspot-badge">{card.hotspot}</span></td>
                  <td>
                    <div className="threat-report-tags">
                      {card.threat_sources.map((s) => <span className="threat-report-tag" key={s}>{s}</span>)}
                    </div>
                  </td>
                  <td>
                    <div className="threat-report-desc">{card.description}</div>
                    <div className="threat-report-context" style={{ marginTop: "4px" }}>
                      Signals found in the repository, not enough to conclude on their own:
                    </div>
                    <Evidence items={hints} />
                    {card.elicitation_questions.length > 0 && (
                      <details className="threat-report-questions">
                        <summary>{card.elicitation_questions.length} {card.elicitation_questions.length === 1 ? "question" : "questions"} to answer</summary>
                        <ul>{card.elicitation_questions.map((q) => <li key={q}>{q}</li>)}</ul>
                      </details>
                    )}
                  </td>
                  {onTriage && <td className="threat-report-action-cell" />}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ThreatPager page={search.page} pageCount={search.pageCount} start={search.start} shown={search.visible.length} total={search.matches.length} onPage={search.setPage} />

      {dismissed.length > 0 && (
        <details style={{ marginTop: "16px" }}>
          <summary><strong>Marked as false positive ({dismissed.length})</strong></summary>
          <ul>
            {dismissed.map((t) => {
              const mark = falsePositives.get(threatKey(t))!;
              return (
                <li key={threatKey(t)}>
                  [{t.threat_id}] {t.title}: {t.component_name}
                  {mark.reason && <span className="threat-report-context"> {mark.reason}</span>}{" "}
                  {onUndo && <button type="button" className="threat-report-action" onClick={() => onUndo(mark)}>Undo</button>}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      <p style={{ ...muted, fontSize: "12px", marginTop: "16px" }}>
        Cards: {catalog.attribution} ({catalog.version}), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Detection rules by RepoPrint.
      </p>
    </div>
  );
}
