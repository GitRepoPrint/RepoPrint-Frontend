// EXTRA RepoPrint: factos do DFD que ajudam a responder às perguntas das cartas. Cada sinal traz a prova (rota, ficheiro,
// linha). Comparam-se palavras inteiras, nunca bocados: "blog" não é "log", "zip" não é "ip".
import type { DfdGraph, GraphEdge } from "@/lib/dfd/schema";
import type { Flows } from "./hotspots";
import type { LinddunEvidence } from "./types";

export type SignalKind =
  | "auth" | "identity" | "person-id" | "free-text" | "maybe-free-text" | "search" | "location" | "sensitive" | "user-exists" | "record-exists"
  | "signature" | "read-receipt" | "data-of-others" | "upload" | "export" | "erasure" | "consent" // das rotas
  | "person-model" // das classes
  | "tracker" | "page-resource" | "notification" | "third-party" | "plain-http" | "append-only"; // das ligações e nós

export interface Signal {
  kind: SignalKind;
  evidence: LinddunEvidence;
  /** Processo onde o sinal está. */
  process?: string;
  /** Rota ("POST /users"), quando o sinal vem de uma. */
  route?: string;
  /** Ligação ou depósito onde o sinal está. */
  element?: string;
}

// "account" fica de fora: tanto é a conta de uma pessoa como a de uma empresa, de uma cloud ou de faturação.
const PERSON = new Set(["user", "customer", "patient", "employee", "member", "student", "profile", "person", "subscriber", "voter"]);
// "auth" sozinho não chega: /auth/callback e /auth/refresh são passos técnicos de um login, não o login (ver logsIn).
const LOGIN = new Set(["login", "signin", "logon", "oauth", "sso"]);
const AUTH_TECHNICAL = new Set(["callback", "refresh", "jwks", "verify", "verification", "status"]);
const REGISTER = new Set(["register", "registration", "signup"]);
const LOGOUT = new Set(["logout", "signout"]);
const IDENTITY = new Set(["checkout", "newsletter", "kyc"]);
// Texto livre escrito por uma pessoa. As do MAYBE_FREE_TEXT tanto o são como não (uma fila de mensagens, uma code review,
// um "POST" de um formulário): só dão pista.
const FREE_TEXT = new Set(["comment", "feedback", "chat"]);
const MAYBE_FREE_TEXT = new Set(["message", "review", "post", "note", "ticket"]);
const LOCATION = new Set(["location", "geolocation", "gps", "coordinate", "fingerprint", "telemetry"]);
// "health" fica de fora: quase sempre é o /health que diz se o serviço está vivo.
const SENSITIVE = new Set(["patient", "medical", "diagnosis", "prescription", "symptom", "therapy", "biometric", "religion", "ethnicity", "whistleblower", "ballot"]);
const EXISTS = new Set(["exist", "available", "availability", "taken"]);
const IDENTIFIER = new Set(["email", "username", "user", "phone", "account"]);
const UPLOAD = new Set(["upload", "photo", "image", "picture", "avatar", "document", "attachment"]);
const CONSENT = new Set(["consent", "preference", "privacy", "cookie", "unsubscribe"]);
const ENTITY_SUFFIX = new Set(["profile", "account", "model", "entity", "record"]);

const TRACKER_HOSTS = [
  "google-analytics.com", "googletagmanager.com", "doubleclick.net", "connect.facebook.net", "hotjar.com", "mixpanel.com",
  "segment.com", "segment.io", "amplitude.com", "clarity.ms", "posthog.com", "fullstory.com", "heapanalytics.com",
  "mouseflow.com", "crazyegg.com", "snap.licdn.com", "analytics.tiktok.com", "bat.bing.com", "mc.yandex.ru",
];
// Slugs do catálogo de tecnologias do DFD. Os genéricos (http-api, grpc, websocket) não dizem quem está do outro lado.
const NAMED_THIRD_PARTIES = new Set(["stripe", "sentry", "openai", "anthropic", "aws", "google-cloud", "azure", "twilio", "sendgrid-smtp"]);
const NOTIFIERS = new Set(["twilio", "sendgrid-smtp"]);
const AUTH_TECHNOLOGY = "auth-oauth-jwt";
const APPEND_ONLY = new Set(["kafka"]);

const singular = (w: string) => (/(ss|us|is)$/.test(w) ? w : w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.replace(/s$/, ""));
/** "userProfiles", "user_profiles" e "user-profiles" -> ["user", "profile"] */
export const words = (text: string): string[] =>
  text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(singular);

const isParam = (segment: string) => /[:{<[]/.test(segment);
/** "{user_id}", ":userId", "<int:user_id>" e "[userId]" -> "user_id" ou "userId" */
const paramName = (segment: string) => (segment.startsWith("<") ? (segment.split(":").pop() ?? "") : segment.replace(/^\{?([^:}]*):.*\}$/, "$1")).replace(/[^\w]/g, "");

/** O que uma rota diz sobre os dados que por ela passam. */
export function routeSignals(method: string, path: string): SignalKind[] {
  const segments = path.split("?")[0].split("/").filter(Boolean);
  const list = segments.filter((s) => !isParam(s)).flatMap(words);
  const has = (set: ReadonlySet<string>) => list.some((w) => set.has(w));
  const pair = (a: string, b: string) => list.some((w, i) => w === a && list[i + 1] === b);
  if (has(LOGOUT) || pair("log", "out") || pair("sign", "out")) return [];

  const write = ["POST", "PUT", "PATCH"].includes(method.toUpperCase());
  const erase = method.toUpperCase() === "DELETE" || list.includes("delete") || list.includes("deactivate");
  const registers = has(REGISTER) || pair("sign", "up");
  const technical = has(AUTH_TECHNICAL) || pair("well", "known");
  const logsIn = !technical && (has(LOGIN) || pair("log", "in") || pair("sign", "in") || (write && (list.includes("session") || list.includes("auth"))));
  const checksExistence = has(EXISTS);
  const out = new Set<SignalKind>();

  if (logsIn) out.add("auth");
  if (write && !erase && !checksExistence && (registers || has(IDENTITY) || (has(PERSON) && !logsIn))) out.add("identity");
  if (segments.some((s, i) => isParam(s) && (words(paramName(s)).some((w) => PERSON.has(w) || w === "email" || w === "username") || (i > 0 && !isParam(segments[i - 1]) && PERSON.has(words(segments[i - 1]).at(-1) ?? ""))))) out.add("person-id");
  if (write && !erase && has(FREE_TEXT)) out.add("free-text");
  else if (write && !erase && has(MAYBE_FREE_TEXT)) out.add("maybe-free-text");
  if (list.includes("search")) out.add("search");
  if (write && has(LOCATION)) out.add("location");
  if (has(SENSITIVE)) out.add("sensitive");
  if (checksExistence) out.add(has(IDENTIFIER) ? "user-exists" : "record-exists");
  if (list.includes("signature") || list.includes("esign")) out.add("signature");
  if (list.includes("seen") || pair("read", "receipt") || pair("mark", "read")) out.add("read-receipt");
  if (write && (list.includes("invite") || list.includes("invitation") || list.includes("referral") || pair("import", "contact"))) out.add("data-of-others");
  if (write && has(UPLOAD)) out.add("upload");
  // Exportar ou apagar a conta é o direito de acesso e de apagamento: aqui "account" conta (são só pistas)
  const own = has(PERSON) || list.includes("account") || list.includes("me");
  if (list.includes("gdpr") || (list.includes("export") && (own || list.includes("data")))) out.add("export");
  if (erase && own) out.add("erasure");
  if (has(CONSENT)) out.add("consent");
  return [...out];
}

/** "class User" e "class UserProfile" são pessoas; "class UserService" não. */
export function isPersonModel(definition: string): boolean {
  const match = /^class (\w+)$/.exec(definition);
  if (!match) return false;
  const [first, second, ...rest] = words(match[1]);
  return PERSON.has(first) && rest.length === 0 && (second === undefined || ENTITY_SUFFIX.has(second));
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => typeof v === "object" && v !== null) : []);
const isTrackerHost = (host: string) => TRACKER_HOSTS.some((t) => host === t || host.endsWith(`.${t}`));
const hostOf = (url: string) => {
  try {
    return new URL(url.startsWith("//") ? `https:${url}` : url).hostname.toLowerCase();
  } catch {
    return "";
  }
};
/** Pelo nome do nó (que costuma ser o host) ou pelos endereços da ligação: o nome pode ser só um rótulo ("Google Analytics"). */
const isTracker = (name: string, urls: string[]) => isTrackerHost(name.toLowerCase()) || urls.some((u) => isTrackerHost(hostOf(u)));

function edgeSignals(edge: GraphEdge, flows: Flows): Signal[] {
  const target = flows.nodes.get(edge.target);
  if (!target) return [];
  const found = edge.provenance.evidence.find((e) => e.file);
  const where = found ? { file: found.file ?? undefined, line: found.line ?? undefined } : {};
  const signal = (kind: SignalKind, detail: string): Signal => ({ kind, evidence: { detail, ...where }, process: edge.source, element: edge.id });
  const via = strings(edge.extra?.via);
  const out: Signal[] = [];
  const technology = target.technology ?? "";

  if (target.kind === "external_entity") {
    const tracker = isTracker(target.name, via);
    if (tracker) out.push(signal("tracker", `sends data to ${target.name}, a user tracking service`));
    const loads = /^(loads|embeds) /.test(edge.label);
    if (loads && !tracker) out.push(signal("page-resource", `the page ${edge.label} from ${target.name}`));
    const plain = via.find((u) => u.startsWith("http://"));
    if (loads && plain) out.push(signal("plain-http", `loads ${plain} without encryption`));
    if (NAMED_THIRD_PARTIES.has(technology)) out.push(signal("third-party", `uses ${target.name}`));
    if (NOTIFIERS.has(technology)) out.push(signal("notification", `sends messages through ${target.name}`));
    if (technology === AUTH_TECHNOLOGY) out.push({ ...signal("auth", `uses an authentication library (${target.name})`), element: undefined });
  }
  return out;
}

export function signalsOf(graph: DfdGraph, flows: Flows): Signal[] {
  const out: Signal[] = [];
  for (const node of graph.nodes) {
    if (node.kind === "data_store" && APPEND_ONLY.has(node.technology ?? "")) {
      out.push({ kind: "append-only", element: node.id, evidence: { detail: `${node.name} is an append-only log` } });
    }
    if (node.kind !== "process") continue;
    for (const r of records(node.extra?.routes)) {
      const route = `${r.method} ${r.path}`;
      for (const kind of routeSignals(String(r.method), String(r.path))) {
        out.push({
          kind, process: node.id, route,
          evidence: { detail: route, ...(typeof r.file === "string" ? { file: r.file } : {}), ...(typeof r.line === "number" ? { line: r.line } : {}) },
        });
      }
    }
    for (const definition of strings(node.extra?.definitions).filter(isPersonModel)) {
      out.push({ kind: "person-model", process: node.id, evidence: { detail: definition, ...(node.path ? { file: node.path } : {}) } });
    }
  }
  for (const edge of flows.all) out.push(...edgeSignals(edge, flows));
  return out;
}
