"use client";

import { ThreatPager, ThreatSearch, useThreatSearch } from "@/components/threats/threat-list-controls";
import type { LinddunFalsePositive } from "@/linddun/false-positives/api";
import { catalog } from "@/linddun/engine/engine";
import { evidenceText, threatKey } from "@/linddun/findings";
import type { LinddunReport, LinddunThreat } from "@/linddun/engine/types";

type Props = {
  report: LinddunReport;
  falsePositives?: ReadonlyMap<string, LinddunFalsePositive>;
  /** Sem isto (análise sem login) não há ações. */
  onTriage?: (threat: LinddunThreat) => void;
  onUndo?: (falsePositive: LinddunFalsePositive) => void;
};

const muted = { color: "var(--c-text-2, #71717a)" };

/** O texto em que a pesquisa procura: tudo o que a linha da tabela mostra. */
const searchText = (t: LinddunThreat) =>
  [t.category, t.threat_id, t.title, t.component_name, t.hotspot, ...t.threat_sources, t.description, ...t.evidence.map(evidenceText)].join(" ");

/** Resultado da análise LINDDUN GO: o que se detetou, com provas, e as cartas que uma pessoa tem de rever. */
export function LinddunResults({ report, falsePositives = new Map(), onTriage, onUndo }: Props) {
  const active = report.threats.filter((t) => !falsePositives.has(threatKey(t)));
  const dismissed = report.threats.filter((t) => falsePositives.has(threatKey(t)));
  const search = useThreatSearch(active, searchText);

  return (
    <div className="threat-report-view">
      <div className="threat-report-toolbar">
        <p style={{ ...muted, margin: 0 }}>
          {active.length} detected · {report.review.length} cards to review · {report.not_applicable.length} cards not applicable.{" "}
          {report.scope === "code"
            ? "Based on the source code and configuration."
            : "Quick analysis based only on configuration files: threats that only show in the code are not detected."}
        </p>
        {active.length > 0 && <ThreatSearch value={search.query} onChange={search.setQuery} label="Search LINDDUN threats" />}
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
            {active.length === 0 && (
              <tr>
                <td colSpan={onTriage ? 6 : 5} style={{ ...muted, textAlign: "center", padding: "32px 16px" }}>
                  No privacy threats detected automatically. The cards below still need a person to review them.
                </td>
              </tr>
            )}
            {active.length > 0 && search.matches.length === 0 && (
              <tr>
                <td colSpan={onTriage ? 6 : 5} style={{ ...muted, textAlign: "center", padding: "32px 16px" }}>
                  No threats match &ldquo;{search.query}&rdquo;.
                </td>
              </tr>
            )}
            {search.visible.map((t) => (
              <tr key={threatKey(t)}>
                <td>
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
                  <ul style={{ margin: "4px 0 0", paddingLeft: "16px" }}>
                    {t.evidence.slice(0, 5).map((e) => <li key={evidenceText(e)}><code>{evidenceText(e)}</code></li>)}
                  </ul>
                  {t.evidence.length > 5 && <div className="threat-report-context">and {t.evidence.length - 5} more</div>}
                </td>
                {onTriage && (
                  <td className="threat-report-action-cell">
                    <button type="button" className="threat-report-action" onClick={() => onTriage(t)}>Mark as False Positive</button>
                  </td>
                )}
              </tr>
            ))}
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

      {report.review.length > 0 && (
        <details style={{ marginTop: "16px" }}>
          <summary><strong>Cards to review ({report.review.length})</strong></summary>
          <p style={muted}>These are not detected threats: the repository alone cannot answer them. Answer the questions for your system.</p>
          {report.review.map(({ card, hints }) => (
            <details key={card.id}>
              <summary>[{card.id}] {card.title}{hints.length > 0 ? " · hints found" : ""}</summary>
              <p>{card.description}</p>
              <ul>{card.elicitation_questions.map((q) => <li key={q}>{q}</li>)}</ul>
              {hints.length > 0 && <p className="threat-report-context">{hints.slice(0, 5).map(evidenceText).join(" · ")}</p>}
            </details>
          ))}
        </details>
      )}

      <p style={{ ...muted, fontSize: "12px", marginTop: "16px" }}>
        Cards: {catalog.attribution} ({catalog.version}), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Detection rules by RepoPrint.
      </p>
    </div>
  );
}
