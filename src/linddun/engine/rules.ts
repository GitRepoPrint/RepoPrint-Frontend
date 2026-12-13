// EXTRA RepoPrint: que sinais respondem às perguntas de que carta. As cartas oficiais não dizem como as automatizar.
//
// DETECTIONS: o sinal responde "sim" à carta, por isso é uma ameaça detetada.
// HINTS: o sinal ajuda, mas a resposta depende de algo que não se vê no repositório (se um dado é necessário, se há aviso
// de privacidade, se há base legal, se há registos, quem vê as mensagens): a carta fica para rever, com a pista.
// Uma carta sem regra fica sempre para rever, com as perguntas oficiais.
//
// Em dúvida, uma regra é HINT: uma deteção errada no relatório custa mais do que uma pista a mais.
import type { SignalKind } from "./signals";

/**
 * Onde a ameaça fica. Tem de ser um elemento do hotspot da carta (engine.ts verifica):
 * - "user": o pedido do utilizador ao processo do sinal;
 * - "store": as bases de dados que o processo usa (hotspot "Storage");
 * - "store-flow": as ligações entre o processo e essas bases de dados ("Storing", "Retrieving", "Storing/retrieving");
 * - "process": o processo do sinal ("Processing", "Processing personal data");
 * - "element": a ligação ou o depósito do próprio sinal.
 */
export type Place = "user" | "store" | "store-flow" | "process" | "element";

export interface Detection {
  card: string;
  signals: SignalKind[];
  place: Place;
}

export const DETECTIONS: Detection[] = [
  { card: "L1", signals: ["auth"], place: "user" },
  { card: "L2", signals: ["location"], place: "user" },
  { card: "L4", signals: ["identity", "person-id", "person-model"], place: "store-flow" },
  { card: "L5", signals: ["tracker"], place: "process" },
  { card: "I1", signals: ["identity"], place: "user" },
  { card: "I2", signals: ["search"], place: "user" },
  { card: "I3", signals: ["free-text"], place: "user" },
  { card: "I4", signals: ["person-id"], place: "user" },
  { card: "I5", signals: ["identity", "person-model"], place: "store" },
  { card: "Nr2", signals: ["signature"], place: "user" },
  { card: "Nr3", signals: ["read-receipt"], place: "user" },
  { card: "D1", signals: ["user-exists"], place: "user" },
  { card: "D2", signals: ["sensitive"], place: "user" },
  { card: "D4", signals: ["record-exists"], place: "store-flow" },
  { card: "DD3", signals: ["tracker"], place: "process" },
  { card: "DD5", signals: ["tracker"], place: "element" },
];

export const HINTS: { card: string; signals: SignalKind[] }[] = [
  // Ter login não diz que se guarda quem fez o quê (registos atribuíveis): é isso que a carta pergunta.
  { card: "Nr1", signals: ["auth"] },
  // Um registo que só cresce (Kafka) tem retenção e compactação: não é uma blockchain.
  { card: "Nr4", signals: ["append-only"] },
  // Mandar emails ou SMS não diz que alguém de fora vê os eventos.
  { card: "D3", signals: ["notification"] },
  // Palavras que tanto podem ser texto livre de uma pessoa como outra coisa (uma fila de mensagens, uma code review).
  { card: "I3", signals: ["maybe-free-text"] },
  { card: "DD1", signals: ["sensitive", "location"] },
  { card: "DD2", signals: ["identity"] },
  { card: "DD4", signals: ["identity", "person-model"] },
  // Uma fonte ou um script de uma CDN leva o IP de quem visita, mas não chega para dizer que há dados pessoais a mais.
  { card: "DD5", signals: ["third-party", "page-resource"] },
  { card: "U1", signals: ["identity", "tracker"] },
  { card: "U2", signals: ["data-of-others"] },
  { card: "U3", signals: ["consent"] },
  { card: "U4", signals: ["export"] },
  { card: "U5", signals: ["erasure"] },
  { card: "Nr5", signals: ["upload"] },
  { card: "Nc4", signals: ["plain-http"] },
];
