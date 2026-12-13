import { catalog } from "@/linddun/engine/engine";
import type { LinddunEvidence, LinddunReport, LinddunReview, LinddunThreat } from "@/linddun/engine/types";
import { evidenceText, reviewWithHints } from "@/linddun/findings";
import { cappedNames } from "./report-threats";

// LINDDUN no relatório formal: a mesma tabela que o site mostra (uma linha por ameaça detetada e por carta para rever
// com pistas), com o que a linha mostra ao abrir logo por baixo, porque no papel não se abre nada.

type Row = { kind: "detected"; threat: LinddunThreat } | { kind: "review"; review: LinddunReview };

const EVIDENCE_SHOWN = 3;

function Evidence({ items }: { items: LinddunEvidence[] }) {
  const texts = [...new Set(items.map(evidenceText))];
  return <code>{cappedNames(texts, EVIDENCE_SHOWN)}</code>;
}

function LinddunRow({ row }: { row: Row }) {
  const detected = row.kind === "detected";
  const card = detected ? { ...row.threat, id: row.threat.threat_id } : row.review.card;
  const affected = detected ? row.threat.component_name : "Not tied to one component";
  return (
    <tbody className="formal-linddun-row">
      <tr>
        <td>{detected ? <span className="formal-severity medium">Detected</span> : <span className="formal-severity review">Needs review</span>}</td>
        <td><strong>{card.title}</strong><br /><span className="formal-linddun-id">{card.id}</span></td>
        <td>{card.category}</td>
        <td>{affected}</td>
      </tr>
      <tr className="formal-linddun-detail">
        <td />
        <td colSpan={3}>
          <p>{card.description}</p>
          <p><strong>Hotspot:</strong> {card.hotspot} · <strong>Threat source:</strong> {card.threat_sources.join(", ")}</p>
          {detected ? (
            row.threat.evidence.length > 0 && <p><strong>Evidence:</strong> <Evidence items={row.threat.evidence} /></p>
          ) : (
            <>
              <p><strong>Signals found in the repository</strong> (not enough to conclude on their own): <Evidence items={row.review.hints} /></p>
              {card.elicitation_questions.length > 0 && (
                <ol>{card.elicitation_questions.map((q) => <li key={q}>{q}</li>)}</ol>
              )}
            </>
          )}
        </td>
      </tr>
    </tbody>
  );
}

/** A tabela LINDDUN do site, no papel: as ameaças detetadas e depois as cartas para rever com pistas. */
export function LinddunReportTable({ report }: { report: LinddunReport }) {
  const rows: Row[] = [
    ...report.threats.map((threat) => ({ kind: "detected" as const, threat })),
    ...reviewWithHints(report).map((review) => ({ kind: "review" as const, review })),
  ];
  return (
    <table className="formal-table formal-linddun">
      <thead><tr><th>Status</th><th>Privacy threat</th><th>Category</th><th>Affected component</th></tr></thead>
      {rows.map((row) => <LinddunRow key={row.kind === "detected" ? `${row.threat.threat_id}|${row.threat.component_id}` : `review:${row.review.card.id}`} row={row} />)}
    </table>
  );
}

/** O texto das cartas é do baralho oficial: diz-se de quem é e com que licença, como no site. */
export function LinddunAttribution() {
  return (
    <p className="formal-attribution">
      Cards: {catalog.attribution} ({catalog.version}), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Detection rules by RepoPrint.
    </p>
  );
}
