import type { LinddunReview, LinddunThreat } from "@/linddun/engine/types";
import { evidenceText } from "@/linddun/findings";
import { cappedNames } from "./report-threats";

// LINDDUN no relatório formal: uma linha por carta, e não por sítio.

function byCard(threats: LinddunThreat[]) {
  const groups = new Map<string, LinddunThreat[]>();
  for (const t of threats) groups.set(t.threat_id, [...(groups.get(t.threat_id) ?? []), t]);
  return [...groups.values()];
}

export function LinddunSummaryTable({ threats }: { threats: LinddunThreat[] }) {
  return (
    <table className="formal-table formal-cards">
      <thead><tr><th>Privacy threat</th><th>What it is</th><th>Where</th></tr></thead>
      <tbody>
        {byCard(threats).map((found) => {
          const [card] = found;
          return (
            <tr key={card.threat_id}>
              <td><strong>[{card.threat_id}] {card.title}</strong><br />{card.category}</td>
              <td>{card.description}</td>
              <td><strong>{found.length} {found.length === 1 ? "place" : "places"}:</strong> {cappedNames(found.map((t) => t.component_name), 6)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** As cartas por responder, em duas colunas: a primeira pergunta e a pista que o repositório deu. */
export function LinddunQuestions({ review }: { review: LinddunReview[] }) {
  return (
    <ul className="formal-questions">
      {review.map(({ card, hints }) => (
        <li key={card.id}>
          <strong>[{card.id}] {card.title}</strong>
          <span>{card.elicitation_questions[0] ?? card.description}</span>
          {hints.length > 0 && <span>Signal: {cappedNames(hints.map(evidenceText), 2)}</span>}
        </li>
      ))}
    </ul>
  );
}
