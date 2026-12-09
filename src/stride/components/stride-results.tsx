"use client";

import { ThreatPager, ThreatSearch, useThreatSearch } from "@/components/threats/threat-list-controls";
import type { StrideFalsePositive } from "@/stride/false-positives/api";
import { catalog } from "@/stride/engine/engine";
import { evidenceText, threatKey } from "@/stride/findings";
import { STRIDE_CATEGORIES } from "@/stride/engine/types";
import type { Level, StrideReport, StrideThreat, Verification } from "@/stride/engine/types";

type Props = {
  report: StrideReport;
  falsePositives?: ReadonlyMap<string, StrideFalsePositive>;
  /** Sem isto (análise sem login) não há ações. */
  onTriage?: (threat: StrideThreat) => void;
  onUndo?: (falsePositive: StrideFalsePositive) => void;
};

const muted = { color: "var(--c-text-2, #71717a)" };
const LEVELS: Level[] = ["Critical", "High", "Medium", "Low"];
const VERIFICATIONS: Verification[] = ["confirmed", "unverified"];

/** As confirmadas primeiro; depois por categoria, pela ordem STRIDE; dentro de cada uma, as mais graves primeiro. */
const byVerificationCategoryAndSeverity = (a: StrideThreat, b: StrideThreat) =>
  VERIFICATIONS.indexOf(a.verification) - VERIFICATIONS.indexOf(b.verification) ||
  STRIDE_CATEGORIES.indexOf(a.category) - STRIDE_CATEGORIES.indexOf(b.category) ||
  LEVELS.indexOf(a.severity) - LEVELS.indexOf(b.severity);

const where = (t: StrideThreat) => t.file_path ?? (t.source && t.target ? `${t.source} → ${t.target}${t.protocol ? ` (${t.protocol})` : ""}` : null);

/** O texto em que a pesquisa procura: tudo o que a linha da tabela mostra. */
const searchText = (t: StrideThreat) =>
  [t.category, t.threat_id, t.title, where(t), t.component_name, t.severity, t.description, t.risk_rationale, t.mitigation, ...t.references, ...t.evidence.map(evidenceText)]
    .filter(Boolean)
    .join(" ");

/** Resultado da análise STRIDE: as ameaças detetadas, com o risco no contexto, mitigação e provas. */
export function StrideResults({ report, falsePositives = new Map(), onTriage, onUndo }: Props) {
  const active = report.threats.filter((t) => !falsePositives.has(threatKey(t))).sort(byVerificationCategoryAndSeverity);
  const unverified = active.filter((t) => t.verification === "unverified").length;
  const dismissed = report.threats.filter((t) => falsePositives.has(threatKey(t)));
  const search = useThreatSearch(active, searchText);
  const bySeverity = LEVELS.map((level) => [level, active.filter((t) => t.severity === level).length] as const).filter(([, n]) => n > 0);

  return (
    <div className="threat-report-view">
      <div className="threat-report-toolbar">
        <p style={{ ...muted, margin: 0 }}>
          {active.length} detected{bySeverity.length > 0 && ` (${bySeverity.map(([level, n]) => `${n} ${level.toLowerCase()}`).join(", ")})`}
          {unverified > 0 && `, ${active.length - unverified} confirmed and ${unverified} with the control not verified`}.{" "}
          {report.scope === "code"
            ? "Based on the source code and configuration."
            : "Configuration only: quick analysis based on configuration files, threats that only show in the code are not detected."}
        </p>
        {active.length > 0 && <ThreatSearch value={search.query} onChange={search.setQuery} label="Search STRIDE threats" />}
      </div>

      <div className="threat-report-table-wrap">
        <table className="formal-table formal-table-stride">
          <thead>
            <tr>
              <th className="col-threat">Threat</th>
              <th className="col-component">Affected file / flow</th>
              <th className="threat-report-severity-cell">Severity</th>
              <th className="col-desc">Impact, Evidence &amp; Mitigation</th>
              <th className="col-controls">References</th>
              {onTriage && <th className="col-actions">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {active.length === 0 && (
              <tr>
                <td colSpan={onTriage ? 6 : 5} style={{ ...muted, textAlign: "center", padding: "32px 16px" }}>
                  No security threats detected automatically.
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
            {search.visible.map((t) => {
              const file = where(t);
              return (
                <tr key={threatKey(t)}>
                  <td>
                    <strong>{t.category}</strong>
                    <div className="threat-report-context">[{t.threat_id}] {t.title}</div>
                  </td>
                  <td>
                    {file && <code>{file}</code>}
                    {file && " "}
                    <span className="threat-report-context">{file ? `(${t.component_name})` : t.component_name}</span>
                  </td>
                  <td className="threat-report-severity-cell">
                    <span className={`threat-report-severity ${t.severity.toLowerCase()}`}>{t.severity}</span>
                    <div className="threat-report-context">Likelihood {t.likelihood} · Impact {t.impact}</div>
                    {t.verification === "unverified" && <div className="threat-report-context"><strong>Control not verified</strong></div>}
                  </td>
                  <td>
                    <div className="threat-report-desc">{t.description}</div>
                    <div className="threat-report-context" style={{ marginTop: "4px" }}>
                      {t.risk_rationale}{" "}
                      <a href={t.rating_source.url} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>Source</a>
                    </div>
                    {t.evidence.length > 0 && (
                      <ul style={{ margin: "4px 0 0", paddingLeft: "16px" }}>
                        {t.evidence.slice(0, 5).map((e) => <li key={evidenceText(e)}><code>{evidenceText(e)}</code></li>)}
                      </ul>
                    )}
                    {t.evidence.length > 5 && <div className="threat-report-context">and {t.evidence.length - 5} more</div>}
                    {t.mitigation && <div className="threat-report-context" style={{ marginTop: "4px" }}><strong>Mitigation:</strong> {t.mitigation}</div>}
                  </td>
                  <td>
                    <div className="threat-report-tags">
                      {t.references.map((ref) => <span className="threat-report-tag" key={ref}>{ref}</span>)}
                    </div>
                  </td>
                  {onTriage && (
                    <td className="threat-report-action-cell">
                      <button type="button" className="threat-report-action" onClick={() => onTriage(t)}>Mark as False Positive</button>
                    </td>
                  )}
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
        Rules: RepoPrint STRIDE catalog ({catalog.version}). Severity follows the OWASP Risk Rating Methodology (likelihood × impact), with the
        values published by MITRE CAPEC or the OWASP API Security Top 10 for each rule. &quot;Control not verified&quot;: STRIDE asks to consider
        this threat for this kind of component, but the diagram does not say whether the control exists; the severity is the one it would have
        if confirmed.
      </p>
    </div>
  );
}
