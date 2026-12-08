// Motor STRIDE: avalia as regras do catálogo sobre um DFD, com um modelo defensivo (um controlo de segurança que não se
// sabe se existe conta como ausente) e risco contextual (matriz OWASP: impacto da regra x exposição do componente).
//
// É uma passagem função a função do motor Python que o backend tinha (app/engines/stride/defensive_stride_engine.py). Para
// dar exatamente as mesmas respostas (ver golden.test.ts) imita a semântica do Python onde ela difere da de JavaScript: o
// que é "verdadeiro" (uma lista vazia não é), `dict.get(chave, omissão)` (a omissão só conta se a chave não existir) e
// `str(None)`. Os nomes das funções são os do Python em camelCase.
import type { DfdGraph } from "@/lib/dfd/schema";
import catalogData from "./catalog.json";
import type { FindingType, Grade, Level, StrideCategory, StrideEvidence, StrideReport, StrideRule, StrideThreat, TargetType } from "./types";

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

const RISK_MATRIX: Record<string, Level> = {
  "Critical|High": "Critical",
  "Critical|Medium": "Critical",
  "Critical|Low": "High",
  "High|High": "High",
  "High|Medium": "High",
  "High|Low": "Medium",
  "Medium|High": "High",
  "Medium|Medium": "Medium",
  "Medium|Low": "Low",
  "Low|High": "Medium",
  "Low|Medium": "Low",
  "Low|Low": "Low",
};

const WEB_API_RULES = new Set(["STRIDE-S-01", "STRIDE-S-03", "STRIDE-S-05", "STRIDE-S-06", "STRIDE-D-01", "STRIDE-E-04", "STRIDE-E-05"]);
const DAEMON_PROCESS_RULES = new Set(["STRIDE-E-01", "STRIDE-R-01", "STRIDE-D-01"]);
const REMOTE_CLUSTER_DATASTORE_RULES = new Set(["STRIDE-D-04", "STRIDE-D-03"]);
const NETWORK_RULES = new Set(["STRIDE-S-02", "STRIDE-T-01", "STRIDE-T-05", "STRIDE-I-01", "STRIDE-I-03", "STRIDE-D-02"]);
const TEST_INDICATORS = new Set(["tests", "__tests__", "test_apps", "type_check", ".devcontainer", "fixtures", "mock", "mocks"]);
const AUTH_KEYWORDS = ["login", "authenticate", "require_login", "load_logged_in_user", "verify_password", "check_password", "jwt", "session_token"];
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

/** Testes, ambientes de desenvolvimento e ferramentas auxiliares. */
function isAuxiliaryOrTest(comp: Rec): boolean {
  const path = str(or(get(comp, "path"), get(comp, "file_path"), "")).toLowerCase();
  const cid = str(or(get(comp, "id"), "")).toLowerCase();
  const name = str(or(get(comp, "name"), "")).toLowerCase();
  // Um id de arquitetura sem caminho (proc_1, proc_auth) fica
  if (!path) return cid.startsWith("test_") || name.startsWith("test ");
  return pathParts(path).some((part) => TEST_INDICATORS.has(part));
}

function flowTouchesAuxiliary(flow: Rec, context: Context): boolean {
  const src = context.elemById.get(get(flow, "source") as string);
  const tgt = context.elemById.get(get(flow, "target") as string);
  return (!!src && isAuxiliaryOrTest(src)) || (!!tgt && isAuxiliaryOrTest(tgt));
}

/** Há uma condição da regra que o elemento declara (com um valor): então avalia-se sempre. */
function hasExplicitProp(conditions: Rec, props: Rec): boolean {
  return Object.keys(conditions).some((k) => k !== "protocol" && k !== "trust_zone" && has(props, k) && !isNone(props[k]));
}

/** As regras que fazem sentido para o papel e a superfície de ataque do elemento. */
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

  // O processo tem uma superfície web / API?
  const id = str(get(elem, "id", "")).toLowerCase();
  const name = str(get(elem, "name", "")).toLowerCase();
  const inbound = context.inbound.get(get(elem, "id")) ?? [];
  const receivesExternalTraffic = inbound.some(
    (f) =>
      str(get(f, "source", "")).startsWith("external_entity") ||
      str(get(f, "label", "")).toLowerCase().includes("http") ||
      str(get(f, "label", "")).toLowerCase().includes("form"),
  );
  const architectural = !has(extra, "files") && !path; // um DFD de arquitetura, sem ficheiros lidos
  const hasApiSurface =
    (typeof routeCount === "number" && routeCount > 0) || receivesExternalTraffic || id.includes("api") || name.includes("api") || name.includes("gateway") || architectural;
  if (WEB_API_RULES.has(rid) && !hasApiSurface) return false;

  const routeMentions = (word: string) => routes.some((r) => str(get(dictOf(r), "path", "")).toLowerCase().includes(word));
  if (rid === "STRIDE-T-07") {
    const isWebhook = id.includes("webhook") || name.includes("webhook") || path.includes("webhook") || routeMentions("webhook") || architectural;
    if (!isWebhook) return false;
  }
  if (rid === "STRIDE-E-06") {
    const isUpload = id.includes("upload") || name.includes("upload") || path.includes("upload") || routeMentions("upload") || architectural;
    if (!isUpload) return false;
  }
  if (rid === "STRIDE-T-06") {
    const tech = str(or(get(elem, "technology"), "")).toLowerCase();
    const tags = list(get(elem, "tags", [])).map((t) => str(t).toLowerCase());
    const via = inbound.flatMap((f) => list(get(dictOf(get(f, "extra", {})), "via", [])).map((v) => str(v).toLowerCase()));
    const usesSerialization =
      ["celery", "redis", "pickle", "yaml", "serialize", "queue", "kafka", "rabbit"].some((k) => tech.includes(k)) ||
      ["queue", "celery", "worker", "serialization"].some((k) => tags.includes(k)) ||
      ["celery", "pickle", "yaml", "serialize"].some((k) => via.some((v) => v.includes(k))) ||
      architectural;
    if (!usesSerialization) return false;
  }

  // Código de biblioteca ou framework (não um processo que corre sozinho)
  const definitions = list(get(extra, "definitions", []));
  const isLibrary =
    (has(extra, "files") || path.startsWith("src/") || path.startsWith("lib/")) &&
    eq(routeCount, 0) &&
    !receivesExternalTraffic &&
    !definitions.some((d) => str(d).toLowerCase().includes("main"));
  if (isLibrary && DAEMON_PROCESS_RULES.has(rid)) return false;

  // Base de dados local (num ficheiro) e não um cluster remoto
  const tech = str(or(get(elem, "technology"), "")).toLowerCase();
  const isEmbeddedDatastore =
    ["sqlite", "file-storage", "local_file", "disk"].some((t) => tech.includes(t)) ||
    [".db", ".sqlite", ".sqlite3"].some((ext) => path.endsWith(ext)) ||
    id.includes("sqlite") ||
    id.includes("file-storage");
  if (isEmbeddedDatastore && REMOTE_CLUSTER_DATASTORE_RULES.has(rid)) return false;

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

  // URLs em comentários e docstrings de uma biblioteca passiva
  const srcExtra = dictOf(get(srcElem, "extra", {}));
  const srcPath = str(or(get(srcElem, "file_path"), get(srcElem, "path"), srcId));
  const srcRouteCount = get(srcElem, "route_count", list(get(srcExtra, "routes", [])).length);
  const srcIsLibrary =
    (has(srcExtra, "files") || srcPath.startsWith("src/") || srcPath.startsWith("lib/")) &&
    eq(srcRouteCount, 0) &&
    !(context.inbound.get(srcId) ?? []).some((f) => String(get(f, "source", "")).startsWith("external_entity:client")) &&
    !list(get(srcExtra, "definitions", [])).some((d) => str(d).toLowerCase().includes("main"));
  if (srcIsLibrary && tgtId.startsWith("external_entity:") && !truthy(protocol)) return false;

  // mTLS: nem o navegador anónimo nem as CDN públicas
  if (rid === "STRIDE-S-02") {
    if (srcId === "external_entity:client" && ["submits form", "http requests"].includes(label)) return false;
    const tgtName = str(or(get(tgtElem, "name"), tgtId)).toLowerCase();
    const tgtTags = list(get(tgtElem, "tags", []));
    const isPublicCdn =
      ["unpkg", "jquery", "cdnjs", "jsdelivr", "googleapis", "gstatic", "cloudflare", "bootstrapcdn", "cdn."].some((cdn) => tgtName.includes(cdn)) ||
      ["loads script", "loads stylesheet", "static_asset", "public_asset"].some((kw) => label.includes(kw)) ||
      ["cdn", "public_asset", "static_resource"].some((t) => tgtTags.includes(t));
    if (isPublicCdn) return false;
  }

  if (hasExplicitProp(conditionsOf(rule), props)) return true;

  const isNetwork =
    !isNone(protocol) ||
    get(flow, "is_network") === true ||
    get(flow, "crosses_trust_boundary") === true ||
    srcId.startsWith("external_entity") ||
    tgtId.startsWith("external_entity") ||
    srcId.startsWith("data_store") ||
    tgtId.startsWith("data_store") ||
    ["http", "form", "publishes", "consumes", "socket", "api", "rpc", "remote"].some((kw) => label.includes(kw)) ||
    (!label && !srcId.startsWith("process:") && !tgtId.startsWith("process:"));
  if (NETWORK_RULES.has(rid) && !isNetwork) return false;

  return true;
}

/** As propriedades de um componente: `extra`, depois `properties`, depois os campos de topo; com a autenticação inferida do código. */
function propertiesOf(component: Rec): Rec {
  const props: Rec = {};
  if (isDict(component.extra)) Object.assign(props, component.extra);
  if (isDict(component.properties)) Object.assign(props, component.properties);
  for (const [k, v] of Object.entries(component)) if (k !== "properties" && k !== "extra" && k !== "provenance") props[k] = v;

  if (isNone(props.provides_authentication)) {
    const defs = list(get(props, "definitions", [])).map((d) => str(d).toLowerCase());
    const files = list(get(props, "files", [])).map((f) => str(f).toLowerCase());
    const routePaths = list(get(props, "routes", [])).filter(isDict).map((r) => str(get(r, "path", "")).toLowerCase());
    const hasAuthLogic =
      defs.some((d) => AUTH_KEYWORDS.some((kw) => d.includes(kw))) ||
      files.some((f) => ["/auth.", "/security.", "auth.py", "security.py"].some((kw) => f.includes(kw))) ||
      routePaths.some((p) => ["/login", "/auth", "/register"].some((kw) => p.includes(kw)));
    if (hasAuthLogic) props.provides_authentication = true;
  }
  return props;
}

/** As condições, num modelo defensivo: um controlo que não se sabe se existe (None) conta como ausente. */
function matches(conditions: Rec, properties: Rec): boolean {
  for (const [key, expected] of Object.entries(conditions)) {
    let actual = get(properties, key);
    if (isNone(actual)) {
      if (expected === false) actual = false;
      else if (expected === true) return false;
      else if (Array.isArray(expected)) return false;
    }
    if (Array.isArray(expected)) {
      if (typeof actual === "string") {
        if (!expected.map((x) => str(x).toUpperCase()).includes(actual.toUpperCase())) return false;
      } else if (Array.isArray(actual)) {
        if (!expected.some((item) => actual.some((a) => eq(a, item)))) return false;
      } else if (!expected.some((item) => eq(actual, item))) {
        return false;
      }
    } else if (!eq(actual, expected)) {
      return false;
    }
  }
  return true;
}

/** A exposição (probabilidade) de um componente, pela topologia do DFD. */
function exposureOf(component: Rec, isFlow: boolean, context: Context): [Grade, string] {
  const hasFlows = [...context.inbound.values(), ...context.outbound.values()].some((flows) => flows.length > 0);
  const isExternalEntity = (nodeId: unknown) => {
    const nid = str(or(nodeId, ""));
    if (nid.startsWith("external_entity")) return true;
    return get(context.elemById.get(nid) ?? {}, "type") === "external_entity";
  };
  const touchesPerimeter = (flow: Rec) =>
    propertiesOf(flow).crosses_trust_boundary === true || isExternalEntity(get(flow, "source")) || isExternalEntity(get(flow, "target"));

  if (isFlow) {
    if (touchesPerimeter(component)) return ["High", "Data flow crosses trust boundary or connects to an external entity"];
    if (hasFlows) {
      const props = propertiesOf(component);
      if (props.is_network === true || truthy(props.protocol)) return ["Medium", "Internal network data flow without direct external boundary crossing"];
      return ["Low", "Internal non-perimeter data flow without external entity exposure"];
    }
    return ["Medium", "Default exposure (no surrounding graph context)"];
  }

  const elemId = str(or(get(component, "id"), ""));
  if (get(component, "type") === "external_entity" || elemId.startsWith("external_entity")) return ["High", "External entity sits on the untrusted perimeter"];

  const around = [...(context.inbound.get(elemId) ?? []), ...(context.outbound.get(elemId) ?? [])];
  if (around.some(touchesPerimeter)) return ["High", "Component directly exchanges data across a trust boundary or with an external entity"];

  const props = propertiesOf(component);
  if (["is_public", "exposes_api", "handles_http", "routes"].some((k) => truthy(get(props, k)))) return ["High", "Component exposes public/HTTP entrypoints"];

  if (hasFlows) return ["Low", "Internal component with no direct external entity or trust boundary exposure"];
  return ["Medium", "Isolated component without flow topology (baseline exposure)"];
}

/** O risco contextual, pela matriz OWASP: [final, base, exposição, justificação]. */
function contextualRisk(rule: StrideRule, component: Rec, isFlow: boolean, context: Context): [Level, Level, Grade, string] {
  const base = (rule.severity ?? "Medium") as Level;
  const [exposure, reason] = exposureOf(component, isFlow, context);
  const final = RISK_MATRIX[`${base}|${exposure}`] ?? base;
  const refs = rule.references ?? [];
  const refLabel = refs.length ? refs.slice(0, 2).join(", ") : rule.id;
  return [final, base, exposure, `Base: ${base} (${refLabel}) | Exposure: ${exposure} (${reason}) -> ${final}`];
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

function toThreat(rule: StrideRule, component: Rec, isFlow: boolean, context: Context): StrideThreat {
  const [severity, baseSeverity, exposure, rationale] = contextualRisk(rule, component, isFlow, context);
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
    base_severity: baseSeverity,
    exposure_level: exposure,
    risk_rationale: rationale,
    target_type: rule.applies_to,
    finding_type: (rule.finding_type ?? "vulnerability") as FindingType,
    confidence: (rule.default_confidence ?? "High") as Grade,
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
 * ligação do seu tipo, com a severidade ajustada à exposição. Função pura: o mesmo DFD dá sempre o mesmo resultado.
 */
export function analyzeStride(graph: DfdGraph, options: StrideOptions = {}): StrideReport {
  const { filterAuxiliary = true, includeRecommendations = true, now = new Date() } = options;
  const [elements, flows] = normalize(graph);
  const context = graphContext(elements, flows);
  const threats: StrideThreat[] = [];

  for (const elem of elements) {
    if (filterAuxiliary && isAuxiliaryOrTest(elem)) continue;
    const props = propertiesOf(elem);
    for (const rule of catalog.rules) {
      if (rule.applies_to !== get(elem, "type")) continue;
      if (!appliesToElement(rule, elem, props, context)) continue;
      if (matches(conditionsOf(rule), props)) threats.push(toThreat(rule, elem, false, context));
    }
  }

  for (const flow of flows) {
    if (filterAuxiliary && flowTouchesAuxiliary(flow, context)) continue;
    if (isDuplicateIngress(flow, context)) continue;
    const props = propertiesOf(flow);
    for (const rule of catalog.rules) {
      if (rule.applies_to !== "data_flow") continue;
      if (!appliesToFlow(rule, flow, props, context)) continue;
      if (matches(conditionsOf(rule), props)) threats.push(toThreat(rule, flow, true, context));
    }
  }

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
    },
    threats: active,
    stride_matrix: matrix,
    parents: Object.fromEntries(nodes.flatMap((n) => (n.parent ? [[n.id, n.parent]] : []))),
  };
}
