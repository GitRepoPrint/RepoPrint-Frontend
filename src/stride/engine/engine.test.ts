// O motor STRIDE: o que é confirmado e o que fica por verificar, a severidade da OWASP com
// os valores publicados da CAPEC e do OWASP API Top 10, o catálogo, e o que o DFD diz (e não diz) sobre cada componente.
import { describe, expect, it } from "vitest";
import type { DfdGraph } from "@/lib/dfd/schema";
import { analyzeStride, catalog, owaspSeverity, ratingOf } from "./engine";
import type { StrideOptions } from "./engine";
import type { Grade, RatingSource, StrideThreat } from "./types";

type Rec = Record<string, unknown>;

/** Um DFD dos testes: `nodes/edges`, ou `elements/data_flows` com `type` em vez de `kind`. */
function dfd(d: { repository?: unknown; elements?: Rec[]; data_flows?: Rec[]; nodes?: Rec[]; edges?: Rec[] }): DfdGraph {
  const nodes = d.nodes ?? (d.elements ?? []).map((e) => ({ ...e, kind: e.type }));
  return { repository: d.repository, nodes, edges: d.edges ?? d.data_flows ?? [] } as unknown as DfdGraph;
}

const analyze = (d: Parameters<typeof dfd>[0], options?: StrideOptions) => analyzeStride(dfd(d), options);
const idsOf = (threats: StrideThreat[], componentId: string) => threats.filter((t) => t.component_id === componentId).map((t) => t.threat_id);
const find = (threats: StrideThreat[], componentId: string, threatId: string) => threats.find((t) => t.component_id === componentId && t.threat_id === threatId)!;
const process = (id: string, name: string, properties: Rec = {}) => ({ id, type: "process", name, properties });
const apiNode = { id: "process:app/api", kind: "process", name: "Service", extra: { route_count: 1 } };
const httpFlow = (protocol: string | null, extra: Rec = {}) => ({
  nodes: [
    { id: "external_entity:client", kind: "external_entity", name: "Browser" },
    { id: "process:web", kind: "process", name: "Web", extra: { route_count: 1 } },
  ],
  edges: [{ id: "flow", source: "external_entity:client", target: "process:web", label: "HTTP requests", protocol, ...extra }],
});

describe("severidade: a matriz da OWASP Risk Rating Methodology", () => {
  it("cada célula da matriz, com o Note (Low x Low) como Low", () => {
    const expected: [Grade, Grade, string][] = [
      ["Low", "Low", "Low"], ["Medium", "Low", "Low"], ["High", "Low", "Medium"],
      ["Low", "Medium", "Low"], ["Medium", "Medium", "Medium"], ["High", "Medium", "High"],
      ["Low", "High", "Medium"], ["Medium", "High", "High"], ["High", "High", "Critical"],
    ];
    for (const [likelihood, impact, severity] of expected) expect(owaspSeverity(likelihood, impact), `${likelihood} x ${impact}`).toBe(severity);
  });

  it("CAPEC: a likelihood fica como está e a Typical Severity passa a três níveis", () => {
    const capec = (typical_severity: Extract<RatingSource, { kind: "capec" }>["typical_severity"]): RatingSource => ({
      kind: "capec", id: "CAPEC-1", name: "x", version: "3.9", url: "u", likelihood_of_attack: "Medium", typical_severity,
    });
    expect(ratingOf(capec("Very High"))).toMatchObject({ likelihood: "Medium", impact: "High" });
    expect(ratingOf(capec("High")).impact).toBe("High");
    expect(ratingOf(capec("Medium")).impact).toBe("Medium");
    expect(ratingOf(capec("Low")).impact).toBe("Low");
    expect(ratingOf(capec("Very Low")).impact).toBe("Low");
  });

  it("OWASP API Top 10: a média de Exploitability, Prevalence e Detectability, arredondada ao nível mais próximo", () => {
    const api = (e: string, p: string, d: string, i: string) =>
      ({ kind: "owasp-api-top10", id: "API1:2023", name: "x", version: "2023", url: "u", exploitability: e, prevalence: p, detectability: d, technical_impact: i }) as RatingSource;
    expect(ratingOf(api("Easy", "Widespread", "Easy", "Moderate"))).toMatchObject({ likelihood: "High", impact: "Medium" });
    expect(ratingOf(api("Easy", "Common", "Easy", "Severe"))).toMatchObject({ likelihood: "High", impact: "High" });
    expect(ratingOf(api("Average", "Common", "Easy", "Minor"))).toMatchObject({ likelihood: "Medium", impact: "Low" });
    expect(ratingOf(api("Difficult", "Difficult", "Average", "Minor")).likelihood).toBe("Low");
  });

  it("cada ameaça tem a severidade da sua regra, e a justificação diz a fonte e a matriz", () => {
    const r = analyze({ nodes: [apiNode] });
    const t = find(r.threats, "process:app/api", "STRIDE-S-01");
    expect(t).toMatchObject({ likelihood: "Medium", impact: "High", severity: "High" });
    expect(t.rating_source).toMatchObject({ kind: "capec", id: "CAPEC-36" });
    expect(t.risk_rationale).toContain("CAPEC-36");
    expect(t.risk_rationale).toContain("likelihood Medium x impact High -> High");
    for (const level of ["Critical", "High", "Medium", "Low"] as const) {
      expect(r.summary.by_severity[level]).toBe(r.threats.filter((x) => x.severity === level).length);
    }
  });

  it("a mesma regra tem a mesma severidade em qualquer sítio do DFD", () => {
    const r = analyze({
      nodes: [
        { id: "external_entity:client", kind: "external_entity", name: "Client" },
        { id: "process:edge", kind: "process", name: "Edge", extra: { route_count: 1 } },
        { id: "process:inner", kind: "process", name: "Inner", extra: { route_count: 1 } },
      ],
      edges: [{ id: "e1", source: "external_entity:client", target: "process:edge", label: "HTTP requests" }],
    });
    expect(find(r.threats, "process:edge", "STRIDE-T-02").severity).toBe(find(r.threats, "process:inner", "STRIDE-T-02").severity);
  });
});

describe("confirmada ou por verificar", () => {
  it("sem nada declarado, as ameaças do tipo do elemento ficam todas por verificar, com confiança Low", () => {
    const r = analyze({ nodes: [apiNode] });
    expect(r.threats.length).toBeGreaterThan(0);
    for (const t of r.threats) expect(t).toMatchObject({ verification: "unverified", confidence: "Low" });
    expect(r.summary.by_verification).toEqual({ confirmed: 0, unverified: r.threats.length });
  });

  it("um controlo declarado em falta confirma a ameaça, e um controlo declarado presente tira-a", () => {
    const r = analyze({
      elements: [
        process("proc_open", "Orders", { sanitizes_input: false }),
        process("proc_safe", "Invoices", { sanitizes_input: true }),
      ],
    });
    expect(find(r.threats, "proc_open", "STRIDE-T-02")).toMatchObject({ verification: "confirmed", confidence: "High" });
    expect(idsOf(r.threats, "proc_safe")).not.toContain("STRIDE-T-02");
    expect(find(r.threats, "proc_safe", "STRIDE-T-03").verification).toBe("unverified");
  });

  it("um processo com todos os controlos provados não tem ameaças", () => {
    const controls = Object.keys(catalog.dfd_properties).filter((k) => catalog.rules.some((r) => r.applies_to === "process" && k in (r.conditions ?? {})));
    const r = analyze({ elements: [process("proc_secure", "Hardened", Object.fromEntries(controls.map((c) => [c, true])))] });
    expect(r.summary.total_findings).toBe(0);
    expect(r.stride_matrix.proc_secure).toBeUndefined();
  });

  it("só o depósito declarado sem cifra em repouso tem a I-02 confirmada", () => {
    const r = analyze({
      elements: [
        { id: "ds_plain", type: "data_store", name: "Plain DB", encrypted_at_rest: false },
        { id: "ds_vault", type: "data_store", name: "Encrypted DB", encrypted_at_rest: true },
        { id: "ds_unknown", type: "data_store", name: "Some DB" },
      ],
    });
    expect(find(r.threats, "ds_plain", "STRIDE-I-02").verification).toBe("confirmed");
    expect(idsOf(r.threats, "ds_vault")).toEqual([]);
    expect(find(r.threats, "ds_unknown", "STRIDE-I-02").verification).toBe("unverified");
  });

  it("entidades externas: a S-04 confirma-se só quando se declara que não é de confiança", () => {
    const r = analyze({
      elements: [
        { id: "ext_untrusted", type: "external_entity", name: "Anonymous Visitor", is_trusted_party: false },
        { id: "ext_trusted", type: "external_entity", name: "Verified Partner", is_trusted_party: true },
        { id: "ext_unknown", type: "external_entity", name: "Some API" },
      ],
    });
    expect(find(r.threats, "ext_untrusted", "STRIDE-S-04").verification).toBe("confirmed");
    expect(idsOf(r.threats, "ext_trusted")).toEqual([]);
    expect(find(r.threats, "ext_unknown", "STRIDE-S-04").verification).toBe("unverified");
  });

  it("BOLA (E-04) mesmo com RBAC (E-02), e mass assignment (E-05) à parte", () => {
    const r = analyze({
      elements: [
        process("proc_rbac_only", "Orders", { enforces_authorization: true, validates_resource_ownership: false, filters_assignable_properties: false }),
        process("proc_strict", "Invoices", { enforces_authorization: true, validates_resource_ownership: true, filters_assignable_properties: true }),
      ],
    });
    expect(idsOf(r.threats, "proc_rbac_only")).not.toContain("STRIDE-E-02");
    expect(find(r.threats, "proc_rbac_only", "STRIDE-E-04")).toMatchObject({ verification: "confirmed", severity: "High" });
    expect(find(r.threats, "proc_rbac_only", "STRIDE-E-05")).toMatchObject({ verification: "confirmed", severity: "High" });
    for (const id of ["STRIDE-E-02", "STRIDE-E-04", "STRIDE-E-05"]) expect(idsOf(r.threats, "proc_strict")).not.toContain(id);
  });
});

describe("o esquema do URL prova se o canal é cifrado", () => {
  it("http não é cifrado: T-01, I-01 e I-03 confirmadas", () => {
    const r = analyze(httpFlow("http"));
    for (const id of ["STRIDE-T-01", "STRIDE-I-01", "STRIDE-I-03"]) expect(find(r.threats, "flow", id).verification, id).toBe("confirmed");
  });

  it("redis, amqp, ws, ftp e telnet também não", () => {
    for (const scheme of ["redis", "amqp", "ws", "ftp", "telnet"]) {
      expect(find(analyze(httpFlow(scheme)).threats, "flow", "STRIDE-I-01").verification, scheme).toBe("confirmed");
    }
  });

  it("https, wss, rediss, amqps e ftps são: sem ameaças de canal", () => {
    for (const scheme of ["https", "wss", "rediss", "amqps", "ftps"]) {
      const ids = idsOf(analyze(httpFlow(scheme)).threats, "flow");
      for (const id of ["STRIDE-T-01", "STRIDE-I-01", "STRIDE-I-03"]) expect(ids, scheme).not.toContain(id);
    }
  });

  it("postgres ou sem protocolo não dizem nada: T-01 e I-01 por verificar, I-03 não se aplica", () => {
    for (const protocol of ["postgres", null]) {
      const r = analyze(httpFlow(protocol));
      expect(find(r.threats, "flow", "STRIDE-T-01").verification, String(protocol)).toBe("unverified");
      expect(find(r.threats, "flow", "STRIDE-I-01").verification, String(protocol)).toBe("unverified");
      expect(idsOf(r.threats, "flow"), String(protocol)).not.toContain("STRIDE-I-03");
    }
  });

  it("um is_encrypted declarado ganha ao esquema", () => {
    expect(idsOf(analyze(httpFlow("http", { is_encrypted: true })).threats, "flow")).not.toContain("STRIDE-T-01");
  });
});

describe("o que o DFD não diz não se supõe", () => {
  it("uma rota /login não prova que o processo exige autenticação", () => {
    const r = analyze({
      nodes: [{
        id: "process:app/auth", kind: "process", name: "Auth App", path: "app/auth.py",
        extra: { definitions: ["function login", "function require_login"], routes: [{ method: "POST", path: "/login" }], route_count: 1 },
      }],
    });
    expect(find(r.threats, "process:app/auth", "STRIDE-S-01").verification).toBe("unverified");
  });

  it("o nome não faz de um processo uma API: sem rotas nem tráfego de fora, não há regras de API", () => {
    const r = analyze({ nodes: [{ id: "process:api-gateway", kind: "process", name: "API Gateway", path: "gateway" }] });
    const ids = idsOf(r.threats, "process:api-gateway");
    for (const id of ["STRIDE-S-01", "STRIDE-S-03", "STRIDE-D-01", "STRIDE-E-04", "STRIDE-E-05"]) expect(ids).not.toContain(id);
    // Sem entrada de fora também não há por onde a injeção chegar (ver o teste das regras de injeção); o que não depende disso fica
    expect(ids).toContain("STRIDE-I-05");
  });

  const INJECTION_RULES = ["STRIDE-T-02", "STRIDE-I-07", "STRIDE-I-08", "STRIDE-E-03"];

  it("as regras de injeção precisam de uma entrada: um processo que não recebe pedidos não as tem", () => {
    const quiet = analyze({ nodes: [{ id: "process:worker", kind: "process", name: "Worker", path: "worker", extra: { files: ["worker/run.py"] } }] });
    for (const id of INJECTION_RULES) expect(idsOf(quiet.threats, "process:worker")).not.toContain(id);
  });

  it("com rotas, ou com tráfego a entrar de fora, as regras de injeção valem", () => {
    const withRoutes = analyze({ nodes: [{ id: "process:app", kind: "process", name: "App", path: "app", extra: { route_count: 3 } }] });
    expect(idsOf(withRoutes.threats, "process:app")).toEqual(expect.arrayContaining(INJECTION_RULES));
    expect(idsOf(analyze(httpFlow(null)).threats, "process:web")).toEqual(expect.arrayContaining(INJECTION_RULES));
  });

  it("o que o próprio processo declara avalia-se mesmo sem entrada: um controlo em falta confirma a regra", () => {
    const r = analyze({ nodes: [{ id: "process:job", kind: "process", name: "Job", extra: { sanitizes_input: false } }] });
    expect(find(r.threats, "process:job", "STRIDE-T-02").verification).toBe("confirmed");
  });

  it("o buffer overflow (T-03) só vale em linguagens de memória manual quando o DFD diz as linguagens", () => {
    const node = (id: string, languages: Rec | undefined) => ({ id, kind: "process", name: id, extra: { route_count: 1, ...(languages ? { languages } : {}) } });
    const r = analyze({ nodes: [node("process:py", { python: 4 }), node("process:c", { c: 2, python: 1 }), node("process:cpp", { cpp: 3 }), node("process:unknown", undefined)] });
    expect(idsOf(r.threats, "process:py")).not.toContain("STRIDE-T-03");
    expect(idsOf(r.threats, "process:c")).toContain("STRIDE-T-03"); // basta uma linguagem de memória manual
    expect(idsOf(r.threats, "process:cpp")).toContain("STRIDE-T-03");
    expect(idsOf(r.threats, "process:unknown")).toContain("STRIDE-T-03"); // sem linguagens, não se supõe: fica como estava
  });

  it("o tráfego HTTP de uma entidade externa conta como superfície de API", () => {
    const ids = idsOf(analyze(httpFlow(null)).threats, "process:web");
    expect(ids).toEqual(expect.arrayContaining(["STRIDE-S-01", "STRIDE-D-01"]));
  });

  it("um DFD sem ficheiros não tem webhook, upload nem serialização sem uma pista", () => {
    const r = analyze({ elements: [{ id: "proc_x", type: "process", name: "Service" }] });
    const ids = idsOf(r.threats, "proc_x");
    for (const id of ["STRIDE-T-07", "STRIDE-E-06", "STRIDE-T-06"]) expect(ids).not.toContain(id);
  });

  it("o webhook, o upload e a serialização vêm do nome, das rotas ou da tecnologia", () => {
    const r = analyze({
      nodes: [
        { id: "process:hooks", kind: "process", name: "Webhook Receiver" },
        { id: "process:files", kind: "process", name: "Files", extra: { routes: [{ method: "POST", path: "/upload" }], route_count: 1 } },
        { id: "process:worker", kind: "process", name: "Worker", technology: "celery" },
      ],
    });
    expect(idsOf(r.threats, "process:hooks")).toContain("STRIDE-T-07");
    expect(idsOf(r.threats, "process:files")).toContain("STRIDE-E-06");
    expect(idsOf(r.threats, "process:worker")).toContain("STRIDE-T-06");
  });

  it("um caminho em src/ não faz de um serviço com rotas uma biblioteca", () => {
    const r = analyze({ nodes: [{ id: "process:src/app", kind: "process", name: "App", path: "src/app.py", extra: { files: ["src/app.py"], route_count: 2 } }] });
    expect(idsOf(r.threats, "process:src/app")).toContain("STRIDE-D-01");
  });
});

describe("o catálogo", () => {
  const capec = /^CAPEC-\d+$/;
  const api = /^API\d+:2023$/;

  it("cada regra é coerente e tem uma fonte publicada para a likelihood e o impacto", () => {
    expect(catalog.rules.length).toBe(21);
    expect(new Set(catalog.rules.map((r) => r.id)).size).toBe(catalog.rules.length);
    for (const rule of catalog.rules) {
      const source = rule.rating_source;
      expect(rule.stride_letter, rule.id).toBe(rule.category[0]);
      expect(["process", "data_store", "data_flow", "external_entity"], rule.id).toContain(rule.applies_to);
      expect(rule.title && rule.description && rule.mitigation, rule.id).toBeTruthy();
      expect(source.kind === "capec" ? capec.test(source.id) && source.version === "3.9" : api.test(source.id) && source.version === "2023", rule.id).toBe(true);
      expect(source.url, rule.id).toMatch(/^https:\/\/(capec\.mitre\.org|owasp\.org)\//);
      const { likelihood, impact } = ratingOf(source);
      expect(["High", "Medium", "Low"], rule.id).toContain(likelihood);
      expect(["High", "Medium", "Low"], rule.id).toContain(impact);
      // a fonte e pelo menos um CWE estão nas referências
      expect(rule.references?.[0], rule.id).toBe(source.kind === "capec" ? source.id : `OWASP ${source.id}`);
      expect(rule.references?.some((ref) => /^CWE-\d+$/.test(ref)), rule.id).toBe(true);
    }
  });

  it("as condições usam só propriedades do catálogo, e o catálogo não tem propriedades que ninguém usa", () => {
    const used = new Set(catalog.rules.flatMap((r) => Object.keys(r.conditions ?? {})));
    for (const rule of catalog.rules) {
      expect(Object.keys(rule.conditions ?? {}).length, rule.id).toBeGreaterThan(0);
      for (const key of Object.keys(rule.conditions ?? {})) expect(key in catalog.dfd_properties || key === "protocol", `${rule.id}: ${key}`).toBe(true);
    }
    for (const key of Object.keys(catalog.dfd_properties)) expect(used.has(key), key).toBe(true);
  });

  it("as regras retiradas não voltam sem fonte", () => {
    const ids = catalog.rules.map((r) => r.id);
    for (const id of ["STRIDE-S-05", "STRIDE-S-06", "STRIDE-R-01", "STRIDE-R-03", "STRIDE-I-04", "STRIDE-D-02", "STRIDE-T-05"]) expect(ids).not.toContain(id);
  });
});

describe("contexto do DFD", () => {
  it("um import entre módulos do mesmo processo não é uma ligação de rede", () => {
    const r = analyze({
      nodes: [
        { id: "process:mod_a", kind: "process", name: "Module A", path: "src/mod_a.py" },
        { id: "process:mod_b", kind: "process", name: "Module B", path: "src/mod_b.py" },
      ],
      edges: [{ id: "edge_import", source: "process:mod_a", target: "process:mod_b", label: "imports" }],
    });
    expect(idsOf(r.threats, "edge_import")).toEqual([]);
  });

  it("os testes ficam de fora", () => {
    const r = analyze({
      nodes: [
        { id: "process:tests/test_api", kind: "process", name: "Test Suite", path: "tests/test_api.py" },
        { id: "process:src/api", kind: "process", name: "Prod API", path: "src/api.py", extra: { route_count: 2 } },
      ],
    });
    expect(r.stride_matrix).not.toHaveProperty("process:tests/test_api");
    expect(r.stride_matrix).toHaveProperty("process:src/api");
  });

  it("um processo que só tem configuração (nginx, supervisor, Dockerfile) não corre código e não tem ameaças", () => {
    const r = analyze({
      nodes: [
        { id: "process:deployment/supervisor", kind: "process", name: "supervisor", path: "deployment/supervisor", extra: { languages: { nginx: 2 } } },
        { id: "process:.", kind: "process", name: "app", path: ".", extra: { languages: { bash: 1, python: 3 }, route_count: 1 } },
      ],
    });
    expect(r.stride_matrix).not.toHaveProperty("process:deployment/supervisor");
    expect(r.stride_matrix).toHaveProperty("process:."); // um processo com configuração e código fica
  });

  it("as migrações ficam de fora, e as ligações delas também", () => {
    const r = analyze({
      nodes: [
        { id: "process:migrations/versions", kind: "process", name: "versions", path: "migrations/versions", extra: { languages: { python: 9 } } },
        { id: "process:app", kind: "process", name: "App", path: "app", extra: { route_count: 2 } },
        { id: "data_store:sql-database", kind: "data_store", name: "SQL database" },
      ],
      edges: [
        { id: "m", source: "process:migrations/versions", target: "data_store:sql-database", label: "reads/writes" },
        { id: "a", source: "process:app", target: "data_store:sql-database", label: "reads/writes" },
      ],
    });
    expect(r.stride_matrix).not.toHaveProperty("process:migrations/versions");
    expect(r.threats.some((t) => t.component_id === "m")).toBe(false);
    expect(r.threats.some((t) => t.component_id === "a")).toBe(true);
  });

  it("com filterAuxiliary desligado, a configuração e as migrações voltam a analisar-se", () => {
    const nodes = [{ id: "process:migrations", kind: "process", name: "migrations", path: "migrations", extra: { languages: { python: 1 } } }];
    expect(analyze({ nodes }).stride_matrix).not.toHaveProperty("process:migrations");
    expect(analyze({ nodes }, { filterAuxiliary: false }).stride_matrix).toHaveProperty("process:migrations");
  });

  it("o acesso a um SQLite local não é tráfego de rede, mas o SQLite tem a da cifra em repouso", () => {
    const r = analyze({
      nodes: [
        { id: "process:app", kind: "process", name: "App Process", extra: { route_count: 1 } },
        { id: "data_store:sqlite", kind: "data_store", name: "SQLite DB", technology: "sqlite" },
      ],
      edges: [{ id: "flow_sqlite", source: "process:app", target: "data_store:sqlite", label: "accesses" }],
    });
    expect(idsOf(r.threats, "flow_sqlite")).toEqual([]);
    expect(idsOf(r.threats, "data_store:sqlite")).toContain("STRIDE-I-02");
  });

  it("o cliente a entrar numa pasta de templates conta só uma vez", () => {
    const r = analyze({
      nodes: [
        { id: "external_entity:client", kind: "external_entity", name: "Web Client" },
        { id: "process:app", kind: "process", name: "Web App", extra: { route_count: 1 } },
        { id: "process:app/templates/login", kind: "process", name: "Login Template", extra: { route_count: 0 } },
      ],
      edges: [
        { id: "flow_app", source: "external_entity:client", target: "process:app", label: "HTTP requests", protocol: "http" },
        { id: "flow_template", source: "external_entity:client", target: "process:app/templates/login", label: "submits form", protocol: "http" },
      ],
    });
    expect(idsOf(r.threats, "flow_app")).toEqual(expect.arrayContaining(["STRIDE-T-01", "STRIDE-I-01"]));
    expect(idsOf(r.threats, "flow_template")).toEqual([]);
  });

  it("um URL nos comentários do código lido, sem protocolo, não é uma ligação", () => {
    const r = analyze({
      nodes: [
        { id: "process:core_lib", kind: "process", name: "Core Lib", file_path: "core_lib/utils.py", extra: { files: ["core_lib/utils.py"], route_count: 0 } },
        { id: "external_entity:docs.example.com", kind: "external_entity", name: "Documentation Site" },
      ],
      edges: [{ id: "flow_doc", source: "process:core_lib", target: "external_entity:docs.example.com", label: "calls" }],
    });
    expect(idsOf(r.threats, "flow_doc")).toEqual([]);
  });

  it("lê o formato do DFD (nodes e edges, com as propriedades em extra)", () => {
    const r = analyze({
      repository: { owner: "test", repo: "app" },
      nodes: [{ id: "node_proc", kind: "process", name: "API Handler", path: "src/api.py", extra: { provides_authentication: false } }],
      edges: [{ id: "edge_1", source: "node_proc", target: "db_node", label: "DB Query", protocol: "HTTP" }],
    });
    expect(find(r.threats, "node_proc", "STRIDE-S-01").verification).toBe("confirmed");
    expect(find(r.threats, "edge_1", "STRIDE-I-01").verification).toBe("confirmed");
    expect(r.repository).toBe("test/app");
  });
});

describe("triagem", () => {
  it("separa vulnerabilidades de recomendações de arquitetura", () => {
    const r = analyze({ nodes: [apiNode] });
    const vulnerabilities = r.threats.filter((t) => t.finding_type === "vulnerability");
    const recommendations = r.threats.filter((t) => t.finding_type === "architectural_hardening");
    expect(r.summary.by_type).toEqual({ vulnerability: vulnerabilities.length, architectural_hardening: recommendations.length });
    expect(r.summary.total_findings).toBe(vulnerabilities.length + recommendations.length);
    expect(vulnerabilities.map((t) => t.threat_id)).toEqual(expect.arrayContaining(["STRIDE-S-01", "STRIDE-T-02"]));
    expect(recommendations.map((t) => t.threat_id)).toEqual(expect.arrayContaining(["STRIDE-E-02"]));
  });

  it("sem recomendações, só as vulnerabilidades", () => {
    const r = analyze({ nodes: [apiNode] }, { includeRecommendations: false });
    expect(r.summary.total_findings).toBe(r.summary.by_type.vulnerability);
    expect(r.threats.every((t) => t.finding_type === "vulnerability")).toBe(true);
  });
});

describe("o que só o motor TypeScript dá", () => {
  const provenance = (source: string, ...evidence: Rec[]) => ({ source, confidence: "high", evidence });
  const graph = dfd({
    repository: { owner: "o", repo: "r" },
    nodes: [
      { id: "external_entity:client", kind: "external_entity", name: "User", provenance: provenance("config", { note: "web client" }) },
      {
        id: "process:api", kind: "process", name: "api", path: "api", parent: "process:app",
        provenance: provenance("code", { file: "api/main.py", line: 3, note: "FastAPI app" }, { file: "api/main.py", line: 3, note: "FastAPI app" }),
        extra: { files: ["api/main.py"], routes: [{ method: "get", path: "/items", file: "api/main.py", line: 10 }, { method: "POST", path: "/upload", file: "api/main.py", line: 20 }], route_count: 2 },
      },
      { id: "data_store:postgresql", kind: "data_store", name: "postgresql", technology: "postgresql", provenance: provenance("code", { file: "api/db.py" }) },
    ],
    edges: [
      { id: "e1", source: "external_entity:client", target: "process:api", label: "HTTP requests", provenance: provenance("config", { note: "port 80" }) },
      { id: "e2", source: "process:api", target: "data_store:postgresql", label: "reads/writes", provenance: provenance("code", { file: "api/db.py", line: 5 }) },
    ],
  });
  const report = analyzeStride(graph, { now: new Date("2026-12-07T10:00:00Z") });

  it("diz quando e com que catálogo se analisou, e de onde veio o DFD", () => {
    expect(report).toMatchObject({ repository: "o/r", analyzed_at: "2026-12-07T10:00:00.000Z", catalog_version: catalog.version, scope: "code" });
    const configOnly = analyzeStride({ ...graph, nodes: graph.nodes.map((n) => ({ ...n, provenance: { ...n.provenance, source: "config" as const } })) });
    expect(configOnly.scope).toBe("configuration");
  });

  it("guarda o que contém cada nó", () => {
    expect(report.parents).toEqual({ "process:api": "process:app" });
  });

  it("mostra a ameaça de um elemento nele, e a de uma ligação nas duas pontas", () => {
    expect(report.threats.filter((t) => t.component_id === "process:api").every((t) => t.node_ids.join() === "process:api")).toBe(true);
    expect(find(report.threats, "e2", "STRIDE-T-01").node_ids).toEqual(["process:api", "data_store:postgresql"]);
  });

  it("as provas vêm da proveniência, sem repetições", () => {
    expect(find(report.threats, "e2", "STRIDE-T-01").evidence).toEqual([{ detail: "api/db.py", file: "api/db.py", line: 5 }]);
    expect(find(report.threats, "process:api", "STRIDE-T-02").evidence).toEqual([{ detail: "FastAPI app", file: "api/main.py", line: 3 }]);
  });

  it("nas regras de API juntam-se as rotas, e nas de upload só as de upload", () => {
    expect(find(report.threats, "process:api", "STRIDE-S-01").evidence).toEqual([
      { detail: "FastAPI app", file: "api/main.py", line: 3 },
      { detail: "GET /items", file: "api/main.py", line: 10 },
      { detail: "POST /upload", file: "api/main.py", line: 20 },
    ]);
    expect(find(report.threats, "process:api", "STRIDE-E-06").evidence.slice(1)).toEqual([{ detail: "POST /upload", file: "api/main.py", line: 20 }]);
  });

  it("dá sempre um nome ao componente", () => {
    const r = analyzeStride(dfd({ nodes: [{ id: "proc_x", kind: "process", name: null }] }));
    expect(r.threats.length).toBeGreaterThan(0);
    expect(r.threats.every((t) => t.component_name === "proc_x")).toBe(true);
  });
});

describe("a mesma pasta numa caixa de fora e numa parte dentro dela", () => {
  const app = { id: "process:application", kind: "process", name: "shop", path: ".", extra: {} };
  const root = { id: "process:.", kind: "process", name: "(root)", path: ".", parent: "process:application", extra: { route_count: 1 } };
  const client = { id: "external_entity:client", kind: "external_entity", name: "Client" };
  const http = (target: string) => ({ id: `client->${target}`, source: client.id, target, label: "HTTP requests", protocol: "http" });
  const of = (threats: StrideThreat[], id: string) => threats.filter((t) => t.component_id === id);

  it("cada regra conta uma vez, na parte de dentro", () => {
    const alone = analyze({ nodes: [{ ...root, parent: null }] }).threats;
    const { threats, summary } = analyze({ nodes: [{ ...app, extra: root.extra }, root] });
    expect(of(threats, app.id)).toEqual([]);
    expect(of(threats, root.id).map((t) => t.threat_id)).toEqual(alone.map((t) => t.threat_id));
    expect(summary.total_findings).toBe(threats.length);
  });

  it("a ligação do cliente às duas também conta uma vez", () => {
    const { threats } = analyze({ nodes: [client, app, root], edges: [http(app.id), http(root.id)] });
    const flows = threats.filter((t) => t.target_type === "data_flow");
    expect(flows.length).toBeGreaterThan(0);
    expect(new Set(flows.map((t) => t.target))).toEqual(new Set([root.id]));
    expect(new Set(flows.map((t) => t.threat_id)).size).toBe(flows.length);
  });

  it("uma ameaça que só a de fora tem não se perde", () => {
    const { threats } = analyze({ nodes: [client, app, root], edges: [http(app.id)] });
    expect(threats.filter((t) => t.target_type === "data_flow").map((t) => t.target)).toContain(app.id);
  });

  it("um componente com uma confirmada só na de fora fica com a confirmada", () => {
    const open = { ...app, extra: { route_count: 1, provides_authentication: false } };
    const found = analyze({ nodes: [open, root] }).threats.filter((t) => t.threat_id === "STRIDE-S-01");
    expect(found.map((t) => [t.component_id, t.verification])).toEqual([[app.id, "confirmed"]]);
  });

  it("pastas diferentes continuam a contar cada uma", () => {
    const sub = { ...root, id: "process:api", name: "api", path: "api" };
    const { threats } = analyze({ nodes: [{ ...app, extra: root.extra }, sub] });
    expect(of(threats, app.id).length).toBeGreaterThan(0);
    expect(of(threats, sub.id).length).toBeGreaterThan(0);
  });
});
