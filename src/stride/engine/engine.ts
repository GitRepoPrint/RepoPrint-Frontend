// Motor STRIDE: avalia as regras do catálogo sobre um DFD.
//
// - Uma regra pergunta por um controlo que falta. Se o DFD diz que falta (ou o esquema de um URL o prova), a ameaça é
//   "confirmed"; se o DFD não diz nada, a ameaça é a que o STRIDE-per-element manda considerar e fica "unverified".
// - A severidade é a matriz da OWASP Risk Rating Methodology (likelihood x impacto), com os valores publicados da CAPEC do
//   MITRE ou do OWASP API Security Top 10 que cada regra cita. Nada é medido aqui.
//
// Começou como uma passagem do motor Python do backend (app/engines/stride/defensive_stride_engine.py) e guarda a sua
// semântica onde ela difere da de JavaScript: o que é "verdadeiro" (uma lista vazia não é), `dict.get(chave, omissão)` (a
// omissão só conta se a chave não existir) e `str(None)`.
import type { DfdGraph } from "@/lib/dfd/schema";
import catalogData from "./catalog.json";
import type {
  FindingType,
  Grade,
  Level,
  RatingSource,
  StrideCategory,
  StrideEvidence,
  StrideReport,
  StrideRule,
  StrideThreat,
  TargetType,
  Verification,
} from "./types";

export const catalog = catalogData as unknown as {
  version: string;
  categories: Record<StrideCategory, { letter: string; description: string }>;
  stride_per_element: Record<TargetType, StrideCategory[]>;
  dfd_properties: Record<string, string>;
  rules: StrideRule[];
};

export interface StrideOptions {
  /** Ignorar testes, ambientes de desenvolvimento e ferramentas auxiliares. Por omissão, sim. */
  filterAuxiliary?: boolean;
  /** Incluir as recomendações de arquitetura nas ameaças do relatório (as vulnerabilidades vêm sempre). Por omissão, sim. */
  includeRecommendations?: boolean;
  now?: Date;
}

type Rec = Record<string, unknown>;

interface Context {
  elemById: Map<string, Rec>;
  inbound: Map<unknown, Rec[]>;
  outbound: Map<unknown, Rec[]>;
}

// --- a semântica do Python ---------------------------------------------------------------------------------------------

const isDict = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const has = (o: Rec, k: string) => Object.prototype.hasOwnProperty.call(o, k);
/** `o.get(k, omissão)`: a omissão só se a chave não existe. Um `null` guardado é devolvido. */
const get = (o: Rec, k: string, fallback: unknown = null): unknown => (has(o, k) ? o[k] : fallback);
const isNone = (v: unknown) => v === null || v === undefined;

/** O que o Python considera verdadeiro. */
function truthy(v: unknown): boolean {
  if (isNone(v)) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") return v.length > 0;
  if (Array.isArray(v)) return v.length > 0;
  if (isDict(v)) return Object.keys(v).length > 0;
  return true;
}

/** `a or b or c`: o primeiro verdadeiro, ou o último. */
function or(...values: unknown[]): unknown {
  for (const v of values) if (truthy(v)) return v;
  return values[values.length - 1];
}

/** `str(v)` para os valores simples que o DFD tem. */
function str(v: unknown): string {
  if (isNone(v)) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  return String(v);
}

/** `a == b` entre valores simples (no Python, True == 1). */
function eq(a: unknown, b: unknown): boolean {
  if (isNone(a) && isNone(b)) return true;
  const numeric = (v: unknown) => typeof v === "boolean" || typeof v === "number";
  if (numeric(a) && numeric(b)) return Number(a) === Number(b);
  if (typeof a === "object" || typeof b === "object") return JSON.stringify(a) === JSON.stringify(b);
  return a === b;
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const dictOf = (v: unknown): Rec => (isDict(v) ? v : {});

// --- o motor -----------------------------------------------------------------------------------------------------------

/**
 * A matriz "Overall Risk Severity" da OWASP Risk Rating Methodology, chave `likelihood|impacto`. O "Note" (Low x Low) conta
 * como Low: https://owasp.org/www-community/OWASP_Risk_Rating_Methodology
 */
const OWASP_RISK_MATRIX: Record<`${Grade}|${Grade}`, Level> = {
  "Low|Low": "Low",
  "Medium|Low": "Low",
  "High|Low": "Medium",
  "Low|Medium": "Low",
  "Medium|Medium": "Medium",
  "High|Medium": "High",
  "Low|High": "Medium",
  "Medium|High": "High",
  "High|High": "Critical",
};

export const owaspSeverity = (likelihood: Grade, impact: Grade): Level => OWASP_RISK_MATRIX[`${likelihood}|${impact}`];

/** CAPEC Typical Severity (5 níveis) para o impacto da OWASP (3 níveis). */
const CAPEC_IMPACT: Record<string, Grade> = { "Very High": "High", High: "High", Medium: "Medium", Low: "Low", "Very Low": "Low" };
/** Os valores do OWASP API Top 10: Easy/Widespread/Severe = 3, Average/Common/Moderate = 2, Difficult/Minor = 1. */
const API_SCORE: Record<string, number> = { Easy: 3, Widespread: 3, Severe: 3, Average: 2, Common: 2, Moderate: 2, Difficult: 1, Minor: 1 };
/** Uma média na escala 1-3 para o nível mais próximo. */
const gradeOf = (score: number): Grade => (score >= 2.5 ? "High" : score >= 1.5 ? "Medium" : "Low");

/** A likelihood e o impacto dos valores publicados que a regra cita. */
export function ratingOf(source: RatingSource): { likelihood: Grade; impact: Grade; text: string } {
  if (source.kind === "capec") {
    const likelihood = source.likelihood_of_attack;
    const impact = CAPEC_IMPACT[source.typical_severity];
    return {
      likelihood,
      impact,
      text: `${source.id} (CAPEC ${source.version}): Likelihood Of Attack ${likelihood}, Typical Severity ${source.typical_severity} -> impact ${impact}`,
    };
  }
  const likelihood = gradeOf((API_SCORE[source.exploitability] + API_SCORE[source.prevalence] + API_SCORE[source.detectability]) / 3);
  const impact = gradeOf(API_SCORE[source.technical_impact]);
  return {
    likelihood,
    impact,
    text:
      `OWASP ${source.id}: Exploitability ${source.exploitability}, Prevalence ${source.prevalence}, Detectability ${source.detectability}` +
      ` -> likelihood ${likelihood}; Technical Impact ${source.technical_impact} -> impact ${impact}`,
  };
}

/** Esquemas de URL que dizem, por si, se o canal é cifrado. Os outros (postgres, mysql...) não dizem: fica desconhecido. */
const CLEARTEXT_SCHEMES = new Set(["http", "ws", "ftp", "telnet", "redis", "amqp"]);
const ENCRYPTED_SCHEMES = new Set(["https", "wss", "ftps", "rediss", "amqps"]);

const WEB_API_RULES = new Set(["STRIDE-S-01", "STRIDE-S-03", "STRIDE-D-01", "STRIDE-E-04", "STRIDE-E-05"]);
/**
 * As regras de injeção e de acesso indevido a recursos (injeção SQL/comandos/templates, SSRF, path traversal, execução de comandos):
 * só há por onde um atacante lhes chegar se o processo recebe pedidos, por isso valem as mesmas condições das regras de API.
 */
const INPUT_RULES = new Set(["STRIDE-T-02", "STRIDE-I-07", "STRIDE-I-08", "STRIDE-E-03"]);
/** Linguagens que descrevem configuração, não código: um processo feito só disto (nginx, supervisor, Dockerfile...) não corre lógica. */
const CONFIG_LANGUAGES = new Set(["nginx", "dockerfile", "ini", "toml", "yaml", "json", "properties", "hcl", "make", "cmake"]);
/** Pastas de migrações: correm uma vez, à mão, ao implantar; não são superfície de ataque em execução. */
const MIGRATION_DIRS = new Set(["migrations", "alembic"]);
/** Linguagens em que o programador gere a memória: só nestas faz sentido o buffer overflow da STRIDE-T-03. */
const MEMORY_UNSAFE_LANGUAGES = new Set(["c", "cpp", "objc", "cuda", "asm", "zig"]);
const NETWORK_RULES = new Set(["STRIDE-T-01", "STRIDE-I-01", "STRIDE-I-03"]);
const TEST_INDICATORS = new Set(["tests", "__tests__", "test_apps", "type_check", ".devcontainer", "fixtures", "mock", "mocks"]);
/** As evidências que o backend aceita guardar com um falso positivo. */
const MAX_EVIDENCE = 500;

const pathParts = (path: string) => path.split("/").map((p) => p.trim()).filter(Boolean);
const conditionsOf = (rule: StrideRule): Rec => dictOf(rule.conditions ?? {});

/** Os elementos (nós, com `type`) e as ligações (com `name`), como o `_normalize_dfd` do Python. */
function normalize(graph: DfdGraph): [Rec[], Rec[]] {
  const elements = (graph.nodes as unknown as Rec[]).map((node) => {
    const elem: Rec = { ...node };
    if (has(elem, "kind") && !has(elem, "type")) elem.type = elem.kind;
    return elem;
  });
  const flows = (graph.edges as unknown as Rec[]).map((edge) => {
    const flow: Rec = { ...edge };
    if (!has(flow, "name") && has(flow, "label")) flow.name = flow.label;
    return flow;
  });
  return [elements, flows];
}

function graphContext(elements: Rec[], flows: Rec[]): Context {
  const elemById = new Map<string, Rec>();
  for (const e of elements) if (truthy(get(e, "id"))) elemById.set(e.id as string, e);
  const inbound = new Map<unknown, Rec[]>();
  const outbound = new Map<unknown, Rec[]>();
  for (const f of flows) {
    const src = get(f, "source");
    const tgt = get(f, "target");
    if (truthy(src)) outbound.set(src, [...(outbound.get(src) ?? []), f]);
    if (truthy(tgt)) inbound.set(tgt, [...(inbound.get(tgt) ?? []), f]);
  }
  return { elemById, inbound, outbound };
}

/** As linguagens (em minúsculas) dos ficheiros que o processo contém, quando o DFD as diz (os nós lidos do código dizem). */
function languagesOf(comp: Rec): string[] {
  return Object.keys(dictOf(get(dictOf(get(comp, "extra", {})), "languages", {}))).map((l) => l.toLowerCase());
}

/** Testes, ambientes de desenvolvimento, migrações, configuração pura e ferramentas auxiliares. */
function isAuxiliaryOrTest(comp: Rec): boolean {
  const path = str(or(get(comp, "path"), get(comp, "file_path"), "")).toLowerCase();
  const cid = str(or(get(comp, "id"), "")).toLowerCase();
  const name = str(or(get(comp, "name"), "")).toLowerCase();
  // Um processo cujos ficheiros são todos configuração (nginx, supervisor, Dockerfile) não é código que corra: não tem ameaças próprias
  const languages = languagesOf(comp);
  if (languages.length > 0 && languages.every((l) => CONFIG_LANGUAGES.has(l))) return true;
  // Um id de arquitetura sem caminho (proc_1, proc_auth) fica
  if (!path) return cid.startsWith("test_") || name.startsWith("test ");
  return pathParts(path).some((part) => TEST_INDICATORS.has(part) || MIGRATION_DIRS.has(part));
}

function flowTouchesAuxiliary(flow: Rec, context: Context): boolean {
  const src = context.elemById.get(get(flow, "source") as string);
  const tgt = context.elemById.get(get(flow, "target") as string);
  return (!!src && isAuxiliaryOrTest(src)) || (!!tgt && isAuxiliaryOrTest(tgt));
}

/** Há uma condição da regra que o elemento declara (com um valor): então avalia-se sempre. */
function hasExplicitProp(conditions: Rec, props: Rec): boolean {
  return Object.keys(conditions).some((k) => k !== "protocol" && has(props, k) && !isNone(props[k]));
}

/**
 * As regras que fazem sentido para o papel e a superfície de ataque do elemento. Só se usa o que o DFD traz (rotas,
 * tráfego que entra, nome, caminho, tecnologia): sem pistas da superfície, a regra não se aplica.
 */
function appliesToElement(rule: StrideRule, elem: Rec, props: Rec, context: Context): boolean {
  const rid = rule.id ?? "";
  if (hasExplicitProp(conditionsOf(rule), props)) return true;

  // Pastas de templates (HTML sem rotas de API)
  const path = str(or(get(elem, "path"), get(elem, "file_path"), "")).toLowerCase();
  const parts = pathParts(path);
  const isTemplate = parts.includes("templates") || has(props, "html");
  const extra = dictOf(get(elem, "extra", {}));
  const routes = list(get(extra, "routes", []));
  const routeCount = get(extra, "route_count", routes.length);
  if (isTemplate && eq(routeCount, 0)) return false;

  // O processo tem uma superfície web / API? Só contam as rotas lidas do código e o tráfego que entra de fora.
  const id = str(get(elem, "id", "")).toLowerCase();
  const name = str(get(elem, "name", "")).toLowerCase();
  const inbound = context.inbound.get(get(elem, "id")) ?? [];
  const receivesExternalTraffic = inbound.some(
    (f) =>
      str(get(f, "source", "")).startsWith("external_entity") ||
      str(get(f, "label", "")).toLowerCase().includes("http") ||
      str(get(f, "label", "")).toLowerCase().includes("form"),
  );
  const hasApiSurface = (typeof routeCount === "number" && routeCount > 0) || receivesExternalTraffic;
  if ((WEB_API_RULES.has(rid) || INPUT_RULES.has(rid)) && !hasApiSurface) return false;

  // O buffer overflow é de quem gere a memória à mão. Se o DFD diz as linguagens e nenhuma é dessas, a regra não se aplica
  if (rid === "STRIDE-T-03") {
    const languages = languagesOf(elem);
    if (languages.length > 0 && !languages.some((l) => MEMORY_UNSAFE_LANGUAGES.has(l))) return false;
  }

  const routeMentions = (word: string) => routes.some((r) => str(get(dictOf(r), "path", "")).toLowerCase().includes(word));
  if (rid === "STRIDE-T-07") {
    const isWebhook = id.includes("webhook") || name.includes("webhook") || path.includes("webhook") || routeMentions("webhook");
    if (!isWebhook) return false;
  }
  if (rid === "STRIDE-E-06") {
    const isUpload = id.includes("upload") || name.includes("upload") || path.includes("upload") || routeMentions("upload");
    if (!isUpload) return false;
  }
  if (rid === "STRIDE-T-06") {
    const tech = str(or(get(elem, "technology"), "")).toLowerCase();
    const tags = list(get(elem, "tags", [])).map((t) => str(t).toLowerCase());
    const via = inbound.flatMap((f) => list(get(dictOf(get(f, "extra", {})), "via", [])).map((v) => str(v).toLowerCase()));
    const usesSerialization =
      ["celery", "redis", "pickle", "yaml", "serialize", "queue", "kafka", "rabbit"].some((k) => tech.includes(k)) ||
      ["queue", "celery", "worker", "serialization"].some((k) => tags.includes(k)) ||
      ["celery", "pickle", "yaml", "serialize"].some((k) => via.some((v) => v.includes(k)));
    if (!usesSerialization) return false;
  }

  return true;
}

/** O cliente entra numa subpasta de templates quando já entra na aplicação que a contém: conta só uma vez. */
function isDuplicateIngress(flow: Rec, context: Context): boolean {
  const srcId = str(get(flow, "source", ""));
  const tgtId = str(get(flow, "target", ""));
  if (srcId === "external_entity:client" && tgtId.includes("/templates")) {
    const parentId = tgtId.split("/templates")[0];
    return (context.inbound.get(parentId) ?? []).some((pf) => eq(get(pf, "source"), srcId));
  }
  return false;
}

/** As regras de rede não valem para imports dentro do mesmo processo nem para leituras do disco local. */
function appliesToFlow(rule: StrideRule, flow: Rec, props: Rec, context: Context): boolean {
  const rid = rule.id ?? "";
  const label = str(or(get(flow, "label"), get(flow, "name"), "")).toLowerCase();
  const srcId = str(get(flow, "source", ""));
  const tgtId = str(get(flow, "target", ""));
  const protocol = get(flow, "protocol");
  const srcElem = context.elemById.get(srcId) ?? {};
  const tgtElem = context.elemById.get(tgtId) ?? {};

  // Uma base de dados num ficheiro (SQLite, DuckDB) sem protocolo de rede: é leitura do disco, não um socket
  let datastore: Rec | null = null;
  if (srcId.startsWith("data_store:") || get(srcElem, "type") === "data_store") datastore = srcElem;
  else if (tgtId.startsWith("data_store:") || get(tgtElem, "type") === "data_store") datastore = tgtElem;
  if (datastore) {
    const dsTech = str(or(get(datastore, "technology"), "")).toLowerCase();
    const dsId = str(or(get(datastore, "id"), "")).toLowerCase();
    const isEmbedded =
      ["sqlite", "duckdb", "file-storage", "local_file", "disk", "sqlite3"].some((t) => dsTech.includes(t)) ||
      ["sqlite", "file-storage"].some((t) => dsId.includes(t));
    if (isEmbedded && (!truthy(protocol) || !["http", "https", "tcp", "sql", "grpc"].includes(str(protocol).toLowerCase()))) {
      if (NETWORK_RULES.has(rid)) return false;
    }
  }

  // URLs em comentários e docstrings de código lido (ficheiros sem rotas, sem clientes, sem main) e sem protocolo
  const srcExtra = dictOf(get(srcElem, "extra", {}));
  const srcRouteCount = get(srcElem, "route_count", list(get(srcExtra, "routes", [])).length);
  const srcIsLibrary =
    has(srcExtra, "files") &&
    eq(srcRouteCount, 0) &&
    !(context.inbound.get(srcId) ?? []).some((f) => String(get(f, "source", "")).startsWith("external_entity:client")) &&
    !list(get(srcExtra, "definitions", [])).some((d) => str(d).toLowerCase().includes("main"));
  if (srcIsLibrary && tgtId.startsWith("external_entity:") && !truthy(protocol)) return false;

  if (hasExplicitProp(conditionsOf(rule), props)) return true;

  const isNetwork =
    !isNone(protocol) ||
    srcId.startsWith("external_entity") ||
    tgtId.startsWith("external_entity") ||
    srcId.startsWith("data_store") ||
    tgtId.startsWith("data_store") ||
    ["http", "form", "publishes", "consumes", "socket", "api", "rpc", "remote"].some((kw) => label.includes(kw)) ||
    (!label && !srcId.startsWith("process:") && !tgtId.startsWith("process:"));
  if (NETWORK_RULES.has(rid) && !isNetwork) return false;

  return true;
}

/**
 * As propriedades de um componente: `extra`, depois `properties`, depois os campos de topo. A única que se deduz é
 * `is_encrypted`, do esquema do protocolo (http não é cifrado, https é); nada se deduz de nomes de funções ou ficheiros.
 */
function propertiesOf(component: Rec): Rec {
  const props: Rec = {};
  if (isDict(component.extra)) Object.assign(props, component.extra);
  if (isDict(component.properties)) Object.assign(props, component.properties);
  for (const [k, v] of Object.entries(component)) if (k !== "properties" && k !== "extra" && k !== "provenance") props[k] = v;

  if (isNone(props.is_encrypted) && typeof props.protocol === "string") {
    const scheme = props.protocol.toLowerCase();
    if (CLEARTEXT_SCHEMES.has(scheme)) props.is_encrypted = false;
    else if (ENCRYPTED_SCHEMES.has(scheme)) props.is_encrypted = true;
  }
  return props;
}

/**
 * As condições, num modelo defensivo: um controlo que não se sabe se existe (None) conta como ausente, mas a ameaça fica
 * "unverified". Só é "confirmed" quando todas as condições batem com valores que o componente tem de facto.
 */
function matches(conditions: Rec, properties: Rec): Verification | null {
  let verification: Verification = "confirmed";
  for (const [key, expected] of Object.entries(conditions)) {
    let actual = get(properties, key);
    if (isNone(actual)) {
      if (expected === false) {
        actual = false;
        verification = "unverified";
      } else if (expected === true) return null;
      else if (Array.isArray(expected)) return null;
    }
    if (Array.isArray(expected)) {
      if (typeof actual === "string") {
        if (!expected.map((x) => str(x).toUpperCase()).includes(actual.toUpperCase())) return null;
      } else if (Array.isArray(actual)) {
        if (!expected.some((item) => actual.some((a) => eq(a, item)))) return null;
      } else if (!expected.some((item) => eq(actual, item))) {
        return null;
      }
    } else if (!eq(actual, expected)) {
      return null;
    }
  }
  return verification;
}

/** O risco da regra, pela OWASP Risk Rating Methodology: likelihood x impacto, com os valores publicados que a regra cita. */
function riskOf(rule: StrideRule): { severity: Level; likelihood: Grade; impact: Grade; rationale: string } {
  const { likelihood, impact, text } = ratingOf(rule.rating_source);
  const severity = owaspSeverity(likelihood, impact);
  return { severity, likelihood, impact, rationale: `${text} | OWASP risk matrix: likelihood ${likelihood} x impact ${impact} -> ${severity}` };
}

/** As regras que dependem das rotas do processo: as rotas são a prova. */
function routesFor(rid: string, component: Rec): StrideEvidence[] {
  const wanted = rid === "STRIDE-T-07" ? "webhook" : rid === "STRIDE-E-06" ? "upload" : WEB_API_RULES.has(rid) ? "" : null;
  if (wanted === null) return [];
  return list(get(dictOf(get(component, "extra", {})), "routes", []))
    .filter(isDict)
    .filter((r) => str(get(r, "path", "")).toLowerCase().includes(wanted))
    .map((r) => {
      const file = get(r, "file");
      const line = get(r, "line");
      return {
        detail: `${str(or(get(r, "method"), "")).toUpperCase()} ${str(or(get(r, "path"), ""))}`.trim(),
        ...(typeof file === "string" && file ? { file } : {}),
        ...(typeof line === "number" ? { line } : {}),
      };
    });
}

/** As provas de uma ameaça: onde o DFD encontrou o componente e, nas regras de API, as rotas. Sem repetições. */
function evidenceFor(rule: StrideRule, component: Rec): StrideEvidence[] {
  const found: StrideEvidence[] = list(dictOf(get(component, "provenance", {})).evidence)
    .filter(isDict)
    .flatMap((e) => {
      const file = typeof e.file === "string" && e.file ? e.file : undefined;
      const detail = typeof e.note === "string" && e.note ? e.note : file;
      if (!detail) return [];
      return [{ detail, ...(file ? { file } : {}), ...(typeof e.line === "number" ? { line: e.line } : {}) }];
    });
  found.push(...routesFor(rule.id, component));
  const distinct = [...new Map(found.map((e) => [`${e.detail}|${e.file}|${e.line}`, e])).values()];
  return distinct.slice(0, MAX_EVIDENCE);
}

function toThreat(rule: StrideRule, component: Rec, isFlow: boolean, verification: Verification): StrideThreat {
  const { severity, likelihood, impact, rationale } = riskOf(rule);
  const id = get(component, "id") as string;
  const name = get(component, "name", get(component, "id"));
  const filePath = truthy(get(component, "file_path")) ? get(component, "file_path") : truthy(get(component, "path")) ? get(component, "path") : null;
  const source = isFlow ? (get(component, "source") as string | null) : null;
  const target = isFlow ? (get(component, "target") as string | null) : null;
  return {
    threat_id: rule.id,
    category: rule.category,
    stride_letter: rule.stride_letter ?? "",
    severity,
    likelihood,
    impact,
    rating_source: rule.rating_source,
    risk_rationale: rationale,
    verification,
    target_type: rule.applies_to,
    finding_type: (rule.finding_type ?? "vulnerability") as FindingType,
    confidence: verification === "confirmed" ? "High" : "Low",
    component_id: id,
    component_name: isNone(name) ? (id ?? "") : String(name),
    node_ids: [...new Set((isFlow ? [source, target] : [id]).filter((n): n is string => typeof n === "string" && n.length > 0))],
    title: rule.title,
    description: rule.description,
    mitigation: rule.mitigation ?? "",
    references: rule.references ?? [],
    source,
    target,
    protocol: isFlow && has(component, "protocol") ? ((component.protocol as string | null) ?? null) : null,
    file_path: isNone(filePath) ? null : String(filePath),
    evidence: evidenceFor(rule, component),
  };
}

/**
 * Caixa de fora -> a parte dentro dela com o mesmo caminho. É o mesmo código visto duas vezes: a configuração vê a aplicação
 * inteira (".") e a análise do código vê a pasta raiz (".") dentro dela.
 */
function sameCodeParts(elements: Rec[]): Map<string, string> {
  const byId = new Map(elements.map((e) => [e.id as string, e]));
  const parts = new Map<string, string>();
  for (const e of elements) {
    const outer = byId.get(e.parent as string);
    if (outer && outer !== e && truthy(e.path) && outer.path === e.path) parts.set(outer.id as string, e.id as string);
  }
  return parts;
}

/**
 * A mesma regra na caixa de fora e na parte de dentro conta uma vez: fica a de dentro (ou a confirmada, se só a outra o for),
 * com as provas das duas. O que só disparou na de fora fica, para nada se perder.
 */
function withoutRepeats(threats: StrideThreat[], parts: Map<string, string>): StrideThreat[] {
  if (parts.size === 0) return threats;
  const inner = (id: string) => {
    const seen = new Set<string>(); // um DFD mau pode ter ciclos
    while (parts.has(id) && !seen.has(id)) {
      seen.add(id);
      id = parts.get(id)!;
    }
    return id;
  };
  const isOuter = (t: StrideThreat) => t.node_ids.some((id) => parts.has(id));
  const keyOf = (t: StrideThreat) =>
    t.source && t.target ? `${t.threat_id}|${inner(t.source)}|${inner(t.target)}|${t.component_name}` : `${t.threat_id}|${inner(t.component_id)}`;

  const groups = new Map<string, StrideThreat[]>();
  for (const t of threats) groups.set(keyOf(t), [...(groups.get(keyOf(t)) ?? []), t]);

  const kept = new Map<StrideThreat, StrideThreat>();
  for (const group of groups.values()) {
    const own = group.filter((t) => !isOuter(t));
    const repeated = group.filter(isOuter);
    if (own.length === 0 || repeated.length === 0) {
      for (const t of group) kept.set(t, t);
      continue;
    }
    const confirmed = (list: StrideThreat[]) => list.filter((t) => t.verification === "confirmed");
    const stay = confirmed(own).length === 0 && confirmed(repeated).length > 0 ? confirmed(repeated) : own;
    const evidence = [...new Map(group.flatMap((t) => t.evidence).map((e) => [`${e.detail}|${e.file}|${e.line}`, e])).values()].slice(0, MAX_EVIDENCE);
    for (const t of stay) kept.set(t, { ...t, evidence });
  }
  return threats.flatMap((t) => kept.get(t) ?? []);
}

function repositoryName(repository: unknown): string {
  if (isDict(repository)) {
    return truthy(get(repository, "owner")) ? `${str(get(repository, "owner", ""))}/${str(get(repository, "repo", ""))}` : str(get(repository, "repo", "unknown"));
  }
  return isNone(repository) ? "unknown" : String(repository);
}

const count = <K extends string>(keys: readonly K[], threats: StrideThreat[], of: (t: StrideThreat) => string) =>
  Object.fromEntries(keys.map((k) => [k, threats.filter((t) => of(t) === k).length])) as Record<K, number>;

/**
 * Análise STRIDE de um DFD: cada regra do catálogo sobre cada elemento (processo, depósito, entidade externa) e cada
 * ligação do seu tipo, com a severidade da OWASP e a prova que o DFD dá. Função pura: o mesmo DFD dá sempre o mesmo resultado.
 */
export function analyzeStride(graph: DfdGraph, options: StrideOptions = {}): StrideReport {
  const { filterAuxiliary = true, includeRecommendations = true, now = new Date() } = options;
  const [elements, flows] = normalize(graph);
  const context = graphContext(elements, flows);
  const found: StrideThreat[] = [];

  for (const elem of elements) {
    if (filterAuxiliary && isAuxiliaryOrTest(elem)) continue;
    const props = propertiesOf(elem);
    for (const rule of catalog.rules) {
      if (rule.applies_to !== get(elem, "type")) continue;
      if (!appliesToElement(rule, elem, props, context)) continue;
      const verification = matches(conditionsOf(rule), props);
      if (verification) found.push(toThreat(rule, elem, false, verification));
    }
  }

  for (const flow of flows) {
    if (filterAuxiliary && flowTouchesAuxiliary(flow, context)) continue;
    if (isDuplicateIngress(flow, context)) continue;
    const props = propertiesOf(flow);
    for (const rule of catalog.rules) {
      if (rule.applies_to !== "data_flow") continue;
      if (!appliesToFlow(rule, flow, props, context)) continue;
      const verification = matches(conditionsOf(rule), props);
      if (verification) found.push(toThreat(rule, flow, true, verification));
    }
  }

  const threats = withoutRepeats(found, sameCodeParts(elements));

  const matrix: Record<string, StrideCategory[]> = {};
  for (const t of threats) {
    if (!t.component_id) continue;
    const categories = (matrix[t.component_id] ??= []);
    if (!categories.includes(t.category)) categories.push(t.category);
  }

  const active = includeRecommendations ? threats : threats.filter((t) => t.finding_type === "vulnerability");
  const nodes = graph.nodes ?? [];
  return {
    repository: repositoryName((graph as unknown as Rec).repository),
    analyzed_at: now.toISOString(),
    catalog_version: catalog.version,
    scope: nodes.some((n) => n.provenance?.source === "code") ? "code" : "configuration",
    summary: {
      total_findings: active.length,
      by_category: count(Object.keys(catalog.categories) as StrideCategory[], threats, (t) => t.category),
      by_severity: count(["Critical", "High", "Medium", "Low"] as const, threats, (t) => t.severity),
      by_type: count(["vulnerability", "architectural_hardening"] as const, threats, (t) => t.finding_type),
      by_confidence: count(["High", "Medium", "Low"] as const, threats, (t) => t.confidence),
      by_verification: count(["confirmed", "unverified"] as const, threats, (t) => t.verification),
    },
    threats: active,
    stride_matrix: matrix,
    parents: Object.fromEntries(nodes.flatMap((n) => (n.parent ? [[n.id, n.parent]] : []))),
    names: Object.fromEntries(nodes.flatMap((n) => (n.name ? [[n.id, n.name]] : []))),
  };
}
