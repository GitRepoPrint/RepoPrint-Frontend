import { effortText } from "@/components/score/effort";
import { byFramework, gdprArticles, prioritize, SEVERITY_LABEL } from "@/lib/findings";
import type { Finding } from "@/lib/api/types";
import type { LinddunReview, LinddunThreat } from "@/linddun/engine/types";
import type { Level as StrideLevel, StrideThreat } from "@/stride/engine/types";
import { evidenceText, groupByRule } from "@/stride/findings";

// Tabelas do relatório formal (versão para impressão). Partilhadas pela landing e pelo dashboard.
// Sem hooks: podem ser renderizadas no servidor.

export function ExposureTable({ findings }: { findings: Finding[] }) {
  return (
    <table className="formal-table">
      <thead>
        <tr><th>Component</th><th>Risk</th><th>Impact</th><th>Fix effort</th></tr>
      </thead>
      <tbody>
        {findings.map((f) => (
          <tr key={f.id}>
            <td>{f.component}</td>
            <td>{f.title}</td>
            <td>{f.exposure ? `${SEVERITY_LABEL[f.exposure.impact]} · ${f.exposure.impactLabel}` : "—"}</td>
            <td>{f.effort ? effortText(f.effort) : "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function StrideTable({ findings }: { findings: Finding[] }) {
  const rows = byFramework(findings, "STRIDE");
  return (
    <table className="formal-table">
      <thead>
        <tr><th>Threat</th><th>Affected file / flow</th><th>Severity</th><th>Impact</th><th>Regulatory controls</th></tr>
      </thead>
      <tbody>
        {rows.length === 0 && <tr><td colSpan={5}>No findings reported.</td></tr>}
        {rows.map((f) => (
          <tr key={f.id}>
            <td>{f.category}</td>
            <td><code>{f.file}</code> · {f.location}</td>
            <td className={f.severity ? `formal-${f.severity}` : ""}>{f.severity ? SEVERITY_LABEL[f.severity] : "—"}</td>
            <td>{f.impactDetail}</td>
            <td>{f.regulatoryTags.join("; ")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function LinddunTable({ findings }: { findings: Finding[] }) {
  const rows = byFramework(findings, "LINDDUN");
  return (
    <table className="formal-table">
      <thead>
        <tr><th>Privacy Threat (LINDDUN GO)</th><th>Affected component</th><th>Hotspot</th><th>Description</th></tr>
      </thead>
      <tbody>
        {rows.length === 0 && <tr><td colSpan={4}>No findings reported.</td></tr>}
        {rows.map((f) => (
          <tr key={f.id}>
            <td><strong>{f.category}</strong>{f.ref ? ` [${f.ref}]` : ""}</td>
            <td>{f.component} · <code>{f.file}</code></td>
            <td>{f.topic || "Inbound User"}</td>
            <td>{f.impactDetail || f.title}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PrintMitigations({ findings }: { findings: Finding[] }) {
  return (
    <ol>
      {/* uma ameaça sem mitigação conhecida (ainda todas as LINDDUN) não entra na lista de mitigações */}
      {prioritize(findings.filter((f) => f.mitigation)).map((f) => (
        <li key={f.id}>
          <strong>{f.severity ? `${SEVERITY_LABEL[f.severity]} Priority · ` : ""}{f.topic}:</strong> {f.mitigation}
        </li>
      ))}
    </ol>
  );
}

// Tabelas dos relatórios dos motores no navegador (STRIDE e LINDDUN GO): mostram a ameaça toda, com as provas.
// Usam-nas o relatório da análise instantânea e o do dashboard de um repositório real.

const MAX_EVIDENCE = 5;

type Evidence = { detail: string; file?: string; line?: number };

/** As primeiras provas, sem repetidas. */
const evidenceList = (evidence: Evidence[]) => [...new Set(evidence.map(evidenceText))].slice(0, MAX_EVIDENCE).join("; ");
const strideSeverityClass = (severity: StrideLevel) => (severity === "Critical" || severity === "High" ? "formal-high" : severity === "Medium" ? "formal-medium" : "");

export function StrideThreatTable({ threats }: { threats: StrideThreat[] }) {
  return (
    <table className="formal-table">
      <thead>
        <tr>
          <th>Threat</th>
          <th>Affected Component</th>
          <th>Severity</th>
          <th>Description &amp; Evidence</th>
        </tr>
      </thead>
      <tbody>
        {threats.map((t) => (
          <tr key={`${t.threat_id}|${t.component_id}`}>
            <td><strong>[{t.threat_id}] {t.title}</strong><br />{t.category}</td>
            <td>{t.component_name}{t.source && t.target ? <><br />{t.source} → {t.target}</> : null}{t.file_path ? <><br /><code>{t.file_path}</code></> : null}</td>
            <td>
              <span className={strideSeverityClass(t.severity)}>{t.severity}</span> (likelihood {t.likelihood}, impact {t.impact}, {t.rating_source.id})
              {t.verification === "unverified" && " · control not verified"}
            </td>
            <td>{t.description} {evidenceList(t.evidence)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function LinddunThreatTable({ threats }: { threats: LinddunThreat[] }) {
  return (
    <table className="formal-table">
      <thead>
        <tr>
          <th>Threat / Card</th>
          <th>Affected Component</th>
          <th>Hotspot</th>
          <th>Description &amp; Evidence</th>
        </tr>
      </thead>
      <tbody>
        {threats.map((f) => (
          <tr key={`${f.threat_id}|${f.component_id}`}>
            <td><strong>[{f.threat_id}] {f.title}</strong><br />{f.category}</td>
            <td>{f.component_name}{f.file_path ? <><br /><code>{f.file_path}</code></> : null}</td>
            <td>{f.hotspot}</td>
            <td>{f.description} {evidenceList(f.evidence)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** As cartas LINDDUN GO cujo hotspot existe, mas a que só uma pessoa pode responder. */
export function LinddunReviewTable({ review }: { review: LinddunReview[] }) {
  return (
    <table className="formal-table">
      <thead>
        <tr><th>Card</th><th>Hotspot</th><th>Question to answer</th></tr>
      </thead>
      <tbody>
        {review.map(({ card, hints }) => (
          <tr key={card.id}>
            <td><strong>[{card.id}] {card.title}</strong><br />{card.category}</td>
            <td>{card.hotspot}</td>
            <td>
              {card.elicitation_questions[0] ?? card.description}
              {hints.length > 0 && <> Hints: {evidenceList(hints)}</>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Uma mitigação por regra STRIDE (a mesma regra em vários componentes diz-se uma vez), as mais graves primeiro. */
export function StrideMitigations({ threats }: { threats: StrideThreat[] }) {
  const ordered = groupByRule(threats.filter((t) => t.mitigation));
  if (ordered.length === 0) return <p>No mitigations to recommend: no security threats were detected.</p>;
  return (
    <ol>
      {ordered.map(({ rule, threats: found }) => (
        <li key={rule.threat_id}>
          <strong>{rule.severity} Priority · [{rule.threat_id}] {rule.title}:</strong> {rule.mitigation}{" "}
          <em>Applies to: {[...new Set(found.map((t) => t.component_name))].join(", ")}.</em>
        </li>
      ))}
    </ol>
  );
}
