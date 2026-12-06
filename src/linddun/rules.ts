// EXTRA RepoPrint: que sinais respondem às perguntas de que carta. As cartas oficiais não dizem como as automatizar.
//
// DETECTIONS: o sinal responde "sim" à carta, por isso é uma ameaça detetada.
// HINTS: o sinal ajuda, mas a resposta depende de algo que não se vê no repositório (se um dado é necessário, se há aviso
// de privacidade, se há base legal): a carta fica para rever, com a pista.
// Uma carta sem regra fica sempre para rever, com as perguntas oficiais.
import type { SignalKind } from "./signals";

/** Onde a ameaça fica: no pedido do utilizador, nas bases de dados que o processo usa, ou no elemento do próprio sinal. */
export type Place = "user" | "store" | "element";

export interface Detection {
  card: string;
  signals: SignalKind[];
  place: Place;
}

export const DETECTIONS: Detection[] = [
  { card: "L1", signals: ["auth"], place: "user" },
  { card: "L2", signals: ["location"], place: "user" },
  { card: "L4", signals: ["identity", "person-id", "person-model"], place: "store" },
  { card: "L5", signals: ["tracker"], place: "element" },
  { card: "I1", signals: ["identity"], place: "user" },
  { card: "I2", signals: ["search"], place: "user" },
  { card: "I3", signals: ["free-text"], place: "user" },
  { card: "I4", signals: ["person-id"], place: "user" },
  { card: "I5", signals: ["identity", "person-model"], place: "store" },
  { card: "Nr1", signals: ["auth"], place: "user" },
  { card: "Nr2", signals: ["signature"], place: "user" },
  { card: "Nr3", signals: ["read-receipt"], place: "user" },
  { card: "Nr4", signals: ["append-only"], place: "element" },
  { card: "D1", signals: ["user-exists"], place: "user" },
  { card: "D2", signals: ["sensitive"], place: "user" },
  { card: "D3", signals: ["notification"], place: "element" },
  { card: "D4", signals: ["record-exists"], place: "user" },
  { card: "DD3", signals: ["tracker"], place: "element" },
  { card: "DD5", signals: ["tracker", "page-resource"], place: "element" },
];

export const HINTS: { card: string; signals: SignalKind[] }[] = [
  { card: "DD1", signals: ["sensitive", "location"] },
  { card: "DD2", signals: ["identity"] },
  { card: "DD4", signals: ["identity", "person-model"] },
  { card: "DD5", signals: ["third-party"] },
  { card: "U1", signals: ["identity", "tracker"] },
  { card: "U2", signals: ["data-of-others"] },
  { card: "U3", signals: ["consent"] },
  { card: "U4", signals: ["export"] },
  { card: "U5", signals: ["erasure"] },
  { card: "Nr5", signals: ["upload"] },
  { card: "Nc4", signals: ["plain-http"] },
];
