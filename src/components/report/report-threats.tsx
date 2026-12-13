import type { StrideReport } from "@/stride/engine/types";
import { affectedText, evidenceText, groupByRule, placeOf, referenceUrl } from "@/stride/findings";
import type { StrideGroup } from "@/stride/findings";

// As ameaças STRIDE no relatório formal, agrupadas como na app: um bloco curto por ameaça.

/** Quantos sítios se listam por ameaça; os outros contam-se (a lista completa está na app). */
export const PLACES_IN_REPORT = 8;

/** "a, b, c +4 more": os primeiros nomes, sem repetir, e quantos sítios faltam. Os mostrados mais os outros dão o total. */
export function cappedNames(names: string[], limit = PLACES_IN_REPORT) {
  const shown = [...new Set(names)].slice(0, limit);
  const hidden = names.length - shown.length;
  return `${shown.join(", ")}${hidden > 0 ? ` +${hidden} more` : ""}`;
}

export const Severity = ({ level }: { level: string }) => <span className={`formal-severity ${level.toLowerCase()}`}>{level}</span>;

function Threat({ group, names }: { group: StrideGroup; names?: Record<string, string> }) {
  const { rule, threats } = group;
  const example = threats.find((t) => t.evidence.length > 0)?.evidence[0];
  return (
    <article className="formal-threat">
      <header>
        <Severity level={rule.severity} />
        <h3>{rule.title}</h3>
        <span>
          {[rule.threat_id, `likelihood ${rule.likelihood} × impact ${rule.impact} (${rule.rating_source.id})`].join(" · ")}
          {rule.references.map((reference) => {
            const url = referenceUrl(reference);
            return <span key={reference}> · {url ? <a href={url}>{reference}</a> : reference}</span>;
          })}
        </span>
      </header>
      <dl>
        <div><dt>What it is</dt><dd>{rule.description}</dd></div>
        {rule.mitigation && <div><dt>How to fix</dt><dd>{rule.mitigation}</dd></div>}
      </dl>
      <p>
        <strong>{affectedText(group)}:</strong> {cappedNames(threats.map((t) => placeOf(t, names).name))}
        {example && <> — e.g. <code>{evidenceText(example)}</code></>}
      </p>
    </article>
  );
}

/** As ameaças numa tabela só, para ver de uma vez o que há. */
export function StrideOverview({ report }: { report: StrideReport }) {
  return (
    <table className="formal-table formal-overview">
      <thead><tr><th>Severity</th><th>Security threat</th><th>Category</th><th>Affects</th></tr></thead>
      <tbody>
        {groupByRule(report.threats).map((group) => (
          <tr key={group.threatId}>
            <td><Severity level={group.rule.severity} /></td>
            <td>{group.rule.title}</td>
            <td>{group.rule.category}</td>
            <td>{affectedText(group)}{group.confirmed > 0 && `, ${group.confirmed} confirmed`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function StrideThreats({ report }: { report: StrideReport }) {
  const unverified = report.threats.filter((t) => t.verification === "unverified").length;
  return (
    <>
      {unverified > 0 && (
        <p className="formal-note">
          {unverified === report.threats.length ? "None of these threats is confirmed" : `${unverified} of ${report.threats.length} are not confirmed`}: the
          diagram does not say whether the control exists, so the severity is the one the threat would have if confirmed.
        </p>
      )}
      {groupByRule(report.threats).map((group) => <Threat key={group.threatId} group={group} names={report.names} />)}
    </>
  );
}
