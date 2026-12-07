// Os testes do motor Python (tests/test_defensive_stride_engine.py no backend), passados para aqui um a um, e os dos campos
// que só o motor TypeScript tem (node_ids, evidence, scope, parents).
import { describe, expect, it } from "vitest";
import type { DfdGraph } from "@/lib/dfd/schema";
import { analyzeStride, catalog } from "./engine";
import type { StrideOptions } from "./engine";
import type { StrideThreat } from "./types";

type Rec = Record<string, unknown>;

/** Um DFD dos testes do Python: `nodes/edges` ou o formato antigo `elements/data_flows` (com `type` em vez de `kind`). */
function dfd(d: { repository?: unknown; elements?: Rec[]; data_flows?: Rec[]; nodes?: Rec[]; edges?: Rec[] }): DfdGraph {
  const nodes = d.nodes ?? (d.elements ?? []).map((e) => ({ ...e, kind: e.type }));
  return { repository: d.repository, nodes, edges: d.edges ?? d.data_flows ?? [] } as unknown as DfdGraph;
}

const analyze = (d: Parameters<typeof dfd>[0], options?: StrideOptions) => analyzeStride(dfd(d), options);
const idsOf = (threats: StrideThreat[], componentId: string) => threats.filter((t) => t.component_id === componentId).map((t) => t.threat_id);
const find = (threats: StrideThreat[], componentId: string, threatId: string) => threats.find((t) => t.component_id === componentId && t.threat_id === threatId)!;
const process = (id: string, name: string, properties: Rec = {}) => ({ id, type: "process", name, properties });
const apiNode = { id: "process:app/api", kind: "process", name: "API Service", extra: { route_count: 1 } };

describe("modelo defensivo", () => {
  it("um processo sem propriedades tem as ameaças de todas as categorias de processo", () => {
    const r = analyze({ repository: "test/empty-process", elements: [{ id: "proc_1", type: "process", name: "Undocumented API" }] });
    expect(r.summary.total_findings).toBeGreaterThan(0);
    for (const c of ["Spoofing", "Tampering", "Repudiation", "Denial of Service", "Elevation of Privilege"] as const) {
      expect(r.summary.by_category[c]).toBeGreaterThanOrEqual(1);
    }
    expect(r.stride_matrix.proc_1).toEqual(expect.arrayContaining(["Spoofing", "Tampering"]));
  });

  it("um processo com todos os controlos provados não tem ameaças", () => {
    const controls = [
      "provides_authentication", "validates_session_tokens", "sanitizes_input", "checks_input_bounds", "generates_audit_logs",
      "has_rate_limiting", "runs_as_least_privilege", "enforces_authorization", "restricts_command_execution",
      "validates_redirect_targets", "masks_error_details", "manages_secrets_securely", "validates_outgoing_urls",
      "validates_resource_ownership", "enforces_strict_cors", "uses_safe_deserializers", "verifies_payload_signature",
      "filters_assignable_properties", "sanitizes_file_paths", "validates_file_types",
    ];
    const r = analyze({ elements: [process("proc_secure", "Hardened Gateway", Object.fromEntries(controls.map((c) => [c, true])))] });
    expect(r.summary.total_findings).toBe(0);
    expect(r.stride_matrix.proc_secure).toBeUndefined();
  });

  it("uma ligação HTTP sem cifra tem as ameaças de rede", () => {
    const r = analyze({
      data_flows: [{ id: "flow_insecure", name: "Plain HTTP Flow", source: "ext_client", target: "web_proc", protocol: "HTTP", is_encrypted: false }],
    });
    expect(r.threats.map((t) => t.threat_id)).toEqual(expect.arrayContaining(["STRIDE-I-01", "STRIDE-I-03", "STRIDE-T-01", "STRIDE-D-02"]));
  });

  it("uma ligação mTLS com tudo provado não tem ameaças", () => {
    const r = analyze({
      data_flows: [{
        id: "flow_secure", name: "Secured HTTPS Flow", source: "api_gateway", target: "auth_service", protocol: "HTTPS",
        is_encrypted: true, authenticates_source: true, defines_timeout: true,
      }],
    });
    const ids = r.threats.map((t) => t.threat_id);
    for (const id of ["STRIDE-I-01", "STRIDE-I-03", "STRIDE-T-01", "STRIDE-S-02", "STRIDE-D-02"]) expect(ids).not.toContain(id);
  });

  it("só o depósito sem cifra em repouso tem Information Disclosure", () => {
    const r = analyze({
      elements: [
        { id: "ds_plain", type: "data_store", name: "Unencrypted DB", encrypted_at_rest: false },
        {
          id: "ds_vault", type: "data_store", name: "Encrypted DB", encrypted_at_rest: true, enforces_access_control: true,
          is_tamper_evident: true, masks_sensitive_data: true, enforces_quota_limits: true, has_backup_and_replication: true,
        },
      ],
    });
    expect(r.stride_matrix.ds_plain).toContain("Information Disclosure");
    expect(r.stride_matrix.ds_vault).toBeUndefined();
  });

  it("um DFD completo: o login em HTTPS cifrado não tem I-01/I-03, a escrita na BD sem cifra tem I-01", () => {
    const r = analyze({
      repository: "deti-org/payment-service",
      elements: [
        { id: "ext_client", type: "external_entity", name: "Customer Client", trust_zone: "internet" },
        { id: "proc_auth", type: "process", name: "Auth Gateway", file_path: "auth/session.ts", trust_zone: "internal_backend" },
        { id: "ds_users", type: "data_store", name: "Users DB", file_path: "storage/users.db", encrypted_at_rest: false, trust_zone: "internal_backend" },
      ],
      data_flows: [
        { id: "flow_login", name: "User Login Request", source: "ext_client", target: "proc_auth", protocol: "HTTPS", is_encrypted: true },
        { id: "flow_db", name: "Store User Profile", source: "proc_auth", target: "ds_users", protocol: "SQL", is_encrypted: false },
      ],
    });
    expect(r.summary.total_findings).toBeGreaterThan(0);
    expect(r.summary.by_severity.Critical).toBeGreaterThanOrEqual(1);
    expect(r.summary.by_severity.High).toBeGreaterThanOrEqual(1);
    expect(idsOf(r.threats, "flow_login")).not.toContain("STRIDE-I-01");
    expect(idsOf(r.threats, "flow_login")).not.toContain("STRIDE-I-03");
    expect(idsOf(r.threats, "flow_db")).toContain("STRIDE-I-01");
  });

  it("lê o formato do DFD (nodes e edges, com as propriedades em extra)", () => {
    const r = analyze({
      repository: { owner: "test", repo: "app" },
      nodes: [{ id: "node_proc", kind: "process", name: "API Handler", path: "src/api.py", extra: { provides_authentication: false } }],
      edges: [{ id: "edge_1", source: "node_proc", target: "db_node", label: "DB Query", protocol: "HTTP", extra: { is_encrypted: false } }],
    });
    expect(r.summary.total_findings).toBeGreaterThan(0);
    expect(r.stride_matrix).toHaveProperty("node_proc");
    expect(r.stride_matrix).toHaveProperty("edge_1");
    expect(r.repository).toBe("test/app");
  });
});

describe("regras", () => {
  it("T-05 só quando atravessa uma fronteira de confiança sem cifra", () => {
    const r = analyze({
      data_flows: [
        { id: "flow_tb_insecure", name: "Public API to Internal Worker", crosses_trust_boundary: true, is_encrypted: false },
        { id: "flow_tb_secure", name: "Secured Public to Internal TLS", crosses_trust_boundary: true, is_encrypted: true, authenticates_source: true, defines_timeout: true },
        { id: "flow_internal_insecure", name: "Internal Service-to-Service Flow", crosses_trust_boundary: false, is_encrypted: false },
      ],
    });
    expect(idsOf(r.threats, "flow_tb_insecure")).toEqual(expect.arrayContaining(["STRIDE-T-05", "STRIDE-T-01"]));
    expect(find(r.threats, "flow_tb_insecure", "STRIDE-T-05").severity).toBe("Critical");
    expect(idsOf(r.threats, "flow_tb_secure")).not.toContain("STRIDE-T-05");
    expect(idsOf(r.threats, "flow_tb_secure")).not.toContain("STRIDE-T-01");
    expect(idsOf(r.threats, "flow_internal_insecure")).toContain("STRIDE-T-01");
    expect(idsOf(r.threats, "flow_internal_insecure")).not.toContain("STRIDE-T-05");
  });

  it("entidades externas: S-04 se não é de confiança, R-03 se não se autentica", () => {
    const r = analyze({
      elements: [
        { id: "ext_untrusted_client", type: "external_entity", name: "Anonymous Web Visitor", is_trusted_party: false, provides_authentication: false },
        { id: "ext_trusted_partner", type: "external_entity", name: "Verified Banking Partner API", is_trusted_party: true, provides_authentication: true },
        { id: "ext_semi_trusted", type: "external_entity", name: "Partner without Auth Credentials", is_trusted_party: true, provides_authentication: false },
      ],
    });
    expect(idsOf(r.threats, "ext_untrusted_client")).toEqual(expect.arrayContaining(["STRIDE-S-04", "STRIDE-R-03"]));
    expect(idsOf(r.threats, "ext_trusted_partner")).toEqual([]);
    expect(idsOf(r.threats, "ext_semi_trusted")).not.toContain("STRIDE-S-04");
    expect(idsOf(r.threats, "ext_semi_trusted")).toContain("STRIDE-R-03");
  });

  it("BOLA (E-04) mesmo com RBAC (E-02)", () => {
    const r = analyze({
      elements: [
        process("proc_rbac_only", "Orders API with Role Check but No Ownership Validation", { enforces_authorization: true, validates_resource_ownership: false }),
        process("proc_secure_bola", "Invoices API with Strict Object Ownership", { enforces_authorization: true, validates_resource_ownership: true }),
      ],
    });
    expect(idsOf(r.threats, "proc_rbac_only")).not.toContain("STRIDE-E-02");
    expect(idsOf(r.threats, "proc_rbac_only")).toContain("STRIDE-E-04");
    expect(find(r.threats, "proc_rbac_only", "STRIDE-E-04").severity).toBe("Critical");
    expect(idsOf(r.threats, "proc_secure_bola")).not.toContain("STRIDE-E-02");
    expect(idsOf(r.threats, "proc_secure_bola")).not.toContain("STRIDE-E-04");
  });

  it("SSRF, segredos, stack traces e open redirect", () => {
    const flags = ["validates_outgoing_urls", "masks_error_details", "manages_secrets_securely", "validates_redirect_targets"];
    const r = analyze({
      elements: [
        process("proc_vulnerable_proxy", "Webhook Dispatcher", Object.fromEntries(flags.map((f) => [f, false]))),
        process("proc_hardened_proxy", "Hardened Dispatcher", Object.fromEntries(flags.map((f) => [f, true]))),
      ],
    });
    const rules = ["STRIDE-I-07", "STRIDE-I-05", "STRIDE-I-06", "STRIDE-S-05"];
    expect(idsOf(r.threats, "proc_vulnerable_proxy")).toEqual(expect.arrayContaining(rules));
    for (const id of rules) expect(idsOf(r.threats, "proc_hardened_proxy")).not.toContain(id);
  });

  it("o catálogo é coerente", () => {
    const categories = new Set(["Spoofing", "Tampering", "Repudiation", "Information Disclosure", "Denial of Service", "Elevation of Privilege"]);
    expect(catalog.rules.length).toBeGreaterThanOrEqual(28);
    expect(new Set(catalog.rules.map((r) => r.id)).size).toBe(catalog.rules.length);
    for (const rule of catalog.rules) {
      expect(categories.has(rule.category), rule.id).toBe(true);
      expect(rule.stride_letter, rule.id).toBe(rule.category[0]);
      expect(["Critical", "High", "Medium", "Low"], rule.id).toContain(rule.severity);
      expect(["process", "data_store", "data_flow", "external_entity"], rule.id).toContain(rule.applies_to);
      expect(Object.keys(rule.conditions ?? {}).length, rule.id).toBeGreaterThan(0);
      for (const key of Object.keys(rule.conditions ?? {})) {
        expect(key in catalog.dfd_properties || key === "protocol" || key === "trust_zone", `${rule.id}: ${key}`).toBe(true);
      }
      expect(rule.title && rule.description && rule.mitigation, rule.id).toBeTruthy();
      expect(rule.references?.length, rule.id).toBeGreaterThan(0);
    }
  });

  it("CORS permissivo (S-06)", () => {
    const r = analyze({
      elements: [
        process("proc_wildcard_cors", "API with Wildcard CORS and Credentials", { enforces_strict_cors: false }),
        process("proc_strict_cors", "API with Whitelisted Domain CORS", { enforces_strict_cors: true }),
      ],
    });
    expect(find(r.threats, "proc_wildcard_cors", "STRIDE-S-06").severity).toBe("High");
    expect(idsOf(r.threats, "proc_strict_cors")).not.toContain("STRIDE-S-06");
  });

  it("deserialização insegura (T-06) e webhooks sem assinatura (T-07)", () => {
    const r = analyze({
      elements: [
        process("proc_unsafe_worker", "Background Job Consumer", { uses_safe_deserializers: false, verifies_payload_signature: false }),
        process("proc_secure_worker", "Hardened Webhook Handler", { uses_safe_deserializers: true, verifies_payload_signature: true }),
      ],
    });
    expect(idsOf(r.threats, "proc_unsafe_worker")).toEqual(expect.arrayContaining(["STRIDE-T-06", "STRIDE-T-07"]));
    expect(find(r.threats, "proc_unsafe_worker", "STRIDE-T-06").severity).toBe("Critical");
    expect(idsOf(r.threats, "proc_secure_worker")).not.toContain("STRIDE-T-06");
    expect(idsOf(r.threats, "proc_secure_worker")).not.toContain("STRIDE-T-07");
  });

  it("path traversal (I-08) e upload de ficheiros (E-06)", () => {
    const r = analyze({
      elements: [
        process("proc_file_server", "Dynamic File Downloader & Uploader", { sanitizes_file_paths: false, validates_file_types: false }),
        process("proc_safe_storage", "Hardened S3 Asset Gateway", { sanitizes_file_paths: true, validates_file_types: true }),
      ],
    });
    expect(idsOf(r.threats, "proc_file_server")).toEqual(expect.arrayContaining(["STRIDE-I-08", "STRIDE-E-06"]));
    expect(find(r.threats, "proc_file_server", "STRIDE-E-06").severity).toBe("Critical");
    expect(idsOf(r.threats, "proc_safe_storage")).not.toContain("STRIDE-I-08");
    expect(idsOf(r.threats, "proc_safe_storage")).not.toContain("STRIDE-E-06");
  });

  it("mass assignment (E-05) independente de BOLA e RBAC", () => {
    const r = analyze({
      elements: [
        process("proc_unfiltered_dto", "User Profile Update Endpoint", { enforces_authorization: true, validates_resource_ownership: true, filters_assignable_properties: false }),
        process("proc_filtered_dto", "Strict Pydantic DTO Endpoint", { enforces_authorization: true, validates_resource_ownership: true, filters_assignable_properties: true }),
      ],
    });
    const ids = idsOf(r.threats, "proc_unfiltered_dto");
    expect(ids).not.toContain("STRIDE-E-02");
    expect(ids).not.toContain("STRIDE-E-04");
    expect(find(r.threats, "proc_unfiltered_dto", "STRIDE-E-05").severity).toBe("High");
    expect(idsOf(r.threats, "proc_filtered_dto")).not.toContain("STRIDE-E-05");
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

  it("uma biblioteca interna sem rotas não tem as ameaças de API", () => {
    const r = analyze({
      nodes: [{ id: "process:src/utils", kind: "process", name: "Utils", path: "src/utils.py", extra: { files: ["src/utils.py"], route_count: 0, routes: [] } }],
    });
    const ids = idsOf(r.threats, "process:src/utils");
    for (const id of ["STRIDE-S-01", "STRIDE-S-06", "STRIDE-E-04"]) expect(ids).not.toContain(id);
    expect(ids).toContain("STRIDE-T-02");
  });

  it("a autenticação infere-se das funções e das rotas de login", () => {
    const r = analyze({
      nodes: [{
        id: "process:app/auth", kind: "process", name: "Auth App", path: "app/auth.py",
        extra: { definitions: ["function login", "function register", "function require_login"], routes: [{ method: "POST", path: "/login" }], route_count: 1 },
      }],
    });
    expect(idsOf(r.threats, "process:app/auth")).not.toContain("STRIDE-S-01");
  });

  it("uma biblioteca em src/ não tem as regras de um processo que corre sozinho", () => {
    const r = analyze({
      nodes: [{
        id: "process:src/lib/json_encoder", kind: "process", name: "json_encoder", path: "src/lib/json_encoder.py",
        extra: { files: ["src/lib/json_encoder.py"], definitions: ["class JsonEncoder", "function dump"], routes: [], route_count: 0 },
      }],
    });
    const ids = idsOf(r.threats, "process:src/lib/json_encoder");
    for (const id of ["STRIDE-E-01", "STRIDE-R-01", "STRIDE-D-01"]) expect(ids).not.toContain(id);
  });

  it("um SQLite local não tem as regras de um cluster, mas tem a da cifra em repouso", () => {
    const r = analyze({
      nodes: [{ id: "data_store:sqlite", kind: "data_store", name: "Local SQLite DB", technology: "sqlite", path: "app/db.sqlite3" }],
    });
    const ids = idsOf(r.threats, "data_store:sqlite");
    expect(ids).not.toContain("STRIDE-D-04");
    expect(ids).not.toContain("STRIDE-D-03");
    expect(ids).toContain("STRIDE-I-02");
  });

  it("o navegador anónimo não precisa de mTLS", () => {
    const r = analyze({
      nodes: [
        { id: "external_entity:client", kind: "external_entity", name: "Web Browser" },
        { id: "process:app/web", kind: "process", name: "Web Server", extra: { route_count: 1 } },
      ],
      edges: [{ id: "flow_web", source: "external_entity:client", target: "process:app/web", label: "HTTP requests", protocol: "HTTP", is_encrypted: false }],
    });
    const ids = idsOf(r.threats, "flow_web");
    expect(ids).toEqual(expect.arrayContaining(["STRIDE-I-01", "STRIDE-T-01"]));
    expect(ids).not.toContain("STRIDE-S-02");
  });

  it("o acesso a um SQLite local não é tráfego de rede", () => {
    const r = analyze({
      nodes: [
        { id: "process:app", kind: "process", name: "App Process", extra: { route_count: 1 } },
        { id: "data_store:sqlite", kind: "data_store", name: "SQLite DB", technology: "sqlite" },
      ],
      edges: [{ id: "flow_sqlite", source: "process:app", target: "data_store:sqlite", label: "accesses" }],
    });
    const ids = idsOf(r.threats, "flow_sqlite");
    for (const id of ["STRIDE-T-01", "STRIDE-I-01", "STRIDE-S-02", "STRIDE-D-02"]) expect(ids).not.toContain(id);
  });

  it("uma CDN pública não precisa de mTLS", () => {
    const r = analyze({
      nodes: [
        { id: "process:app", kind: "process", name: "App Process", extra: { route_count: 1 } },
        { id: "external_entity:cdnjs.cloudflare.com", kind: "external_entity", name: "Cloudflare CDN", tags: ["cdn", "public_asset"] },
      ],
      edges: [{ id: "flow_cdn", source: "process:app", target: "external_entity:cdnjs.cloudflare.com", label: "loads script", protocol: "HTTP", is_encrypted: false }],
    });
    const ids = idsOf(r.threats, "flow_cdn");
    expect(ids).toEqual(expect.arrayContaining(["STRIDE-T-01", "STRIDE-I-01"]));
    expect(ids).not.toContain("STRIDE-S-02");
  });

  it("o cliente a entrar numa pasta de templates conta só uma vez", () => {
    const r = analyze({
      nodes: [
        { id: "external_entity:client", kind: "external_entity", name: "Web Client" },
        { id: "process:app", kind: "process", name: "Web App", extra: { route_count: 1 } },
        { id: "process:app/templates/login", kind: "process", name: "Login Template", extra: { route_count: 0 } },
      ],
      edges: [
        { id: "flow_app", source: "external_entity:client", target: "process:app", label: "HTTP requests", protocol: "HTTP", is_encrypted: false },
        { id: "flow_template", source: "external_entity:client", target: "process:app/templates/login", label: "submits form", protocol: "HTTP", is_encrypted: false },
      ],
    });
    expect(idsOf(r.threats, "flow_app")).toEqual(expect.arrayContaining(["STRIDE-T-01", "STRIDE-I-01"]));
    expect(idsOf(r.threats, "flow_template")).toEqual([]);
  });

  it("um URL na documentação de uma biblioteca não é uma ligação", () => {
    const r = analyze({
      nodes: [
        { id: "process:src/core_lib", kind: "process", name: "Core Lib", file_path: "src/core_lib/utils.py", extra: { files: ["src/core_lib/utils.py"], route_count: 0 } },
        { id: "external_entity:docs.example.com", kind: "external_entity", name: "Documentation Site" },
      ],
      edges: [{ id: "flow_doc", source: "process:src/core_lib", target: "external_entity:docs.example.com", label: "calls" }],
    });
    expect(idsOf(r.threats, "flow_doc")).toEqual([]);
  });
});

describe("triagem", () => {
  it("separa vulnerabilidades de recomendações de arquitetura", () => {
    const r = analyze({ nodes: [apiNode] });
    const vulnerabilities = r.threats.filter((t) => t.finding_type === "vulnerability");
    const recommendations = r.threats.filter((t) => t.finding_type === "architectural_hardening");
    expect(r.summary.by_type.vulnerability).toBe(vulnerabilities.length);
    expect(r.summary.by_type.architectural_hardening).toBe(recommendations.length);
    expect(r.summary.total_findings).toBe(vulnerabilities.length + recommendations.length);
    expect(vulnerabilities.map((t) => t.threat_id)).toEqual(expect.arrayContaining(["STRIDE-S-01", "STRIDE-T-02"]));
    expect(recommendations.map((t) => t.threat_id)).toEqual(expect.arrayContaining(["STRIDE-E-02", "STRIDE-R-01"]));
  });

  it("sem recomendações, só as vulnerabilidades", () => {
    const r = analyze({ nodes: [apiNode] }, { includeRecommendations: false });
    expect(r.summary.total_findings).toBe(r.summary.by_type.vulnerability);
    expect(r.threats.every((t) => t.finding_type === "vulnerability")).toBe(true);
  });

  it("cada ameaça tem uma confiança", () => {
    const r = analyze({ nodes: [apiNode] });
    expect(r.summary.by_confidence.High).toBeGreaterThan(0);
    expect(r.summary.by_confidence.Medium).toBeGreaterThan(0);
    for (const t of r.threats) expect(["High", "Medium", "Low"]).toContain(t.confidence);
  });
});

describe("risco contextual", () => {
  it("a exposição alta sobe a severidade no perímetro", () => {
    const external = analyze({
      nodes: [
        { id: "external_entity:client", kind: "external_entity", name: "External Client" },
        { id: "process:backend", kind: "process", name: "Backend Service" },
      ],
      edges: [{ id: "flow_ext", source: "external_entity:client", target: "process:backend", label: "HTTP request", protocol: "HTTP", is_encrypted: false, defines_timeout: false }],
    });
    for (const [component, rule] of [["process:backend", "STRIDE-R-01"], ["process:backend", "STRIDE-I-05"], ["flow_ext", "STRIDE-D-02"]]) {
      expect(find(external.threats, component, rule)).toMatchObject({ base_severity: "Medium", exposure_level: "High", severity: "High" });
      expect(find(external.threats, component, rule).risk_rationale).toBeTruthy();
    }

    const pub = analyze({ elements: [process("proc_public", "Public Worker", { is_public: true, generates_audit_logs: false, masks_error_details: false })] });
    for (const rule of ["STRIDE-R-01", "STRIDE-I-05"]) {
      expect(find(pub.threats, "proc_public", rule)).toMatchObject({ base_severity: "Medium", exposure_level: "High", severity: "High" });
    }

    const boundary = analyze({
      elements: [
        { id: "proc_edge", type: "process", name: "Edge Router" },
        { id: "proc_core", type: "process", name: "Core Processor" },
      ],
      data_flows: [{ id: "flow_boundary", name: "BoundaryRPC", source: "proc_edge", target: "proc_core", protocol: "TCP", crosses_trust_boundary: true, defines_timeout: false }],
    });
    for (const [component, rule] of [["flow_boundary", "STRIDE-D-02"], ["proc_core", "STRIDE-R-01"], ["proc_edge", "STRIDE-I-05"]]) {
      expect(find(boundary.threats, component, rule)).toMatchObject({ base_severity: "Medium", exposure_level: "High", severity: "High" });
    }
  });

  it("a exposição baixa desce a severidade num DFD interno", () => {
    const r = analyze({
      elements: [
        process("proc_worker", "Internal Worker", {
          provides_authentication: false, runs_as_least_privilege: false, enforces_authorization: false, generates_audit_logs: false, masks_error_details: false,
        }),
        process("proc_helper", "Internal Helper", { generates_audit_logs: false }),
      ],
      data_flows: [{
        id: "flow_internal", name: "InternalPipe", source: "proc_worker", target: "proc_helper",
        properties: { is_encrypted: false, defines_timeout: false, crosses_trust_boundary: false },
      }],
    });
    for (const [component, rule, base, final] of [
      ["proc_worker", "STRIDE-S-01", "Critical", "High"],
      ["proc_worker", "STRIDE-E-02", "High", "Medium"],
      ["proc_worker", "STRIDE-R-01", "Medium", "Low"],
      ["proc_worker", "STRIDE-I-05", "Medium", "Low"],
      ["flow_internal", "STRIDE-T-01", "High", "Medium"],
      ["flow_internal", "STRIDE-D-02", "Medium", "Low"],
    ]) {
      expect(find(r.threats, component, rule)).toMatchObject({ exposure_level: "Low", base_severity: base, severity: final });
    }
  });

  it("um componente isolado e uma ligação de rede interna ficam na exposição média", () => {
    const isolated = analyze({
      elements: [process("proc_isolated", "Standalone Service", { provides_authentication: false, enforces_authorization: false, generates_audit_logs: false })],
    });
    expect(isolated.summary.total_findings).toBeGreaterThan(0);
    for (const t of isolated.threats) expect(t).toMatchObject({ exposure_level: "Medium", severity: t.base_severity });

    const network = analyze({
      elements: [
        { id: "proc_a", type: "process", name: "Service A" },
        { id: "proc_b", type: "process", name: "Service B" },
      ],
      data_flows: [{
        id: "flow_net", name: "InternalRPC", source: "proc_a", target: "proc_b", protocol: "TCP",
        is_network: true, crosses_trust_boundary: false, is_encrypted: false, defines_timeout: false,
      }],
    });
    const flow = network.threats.filter((t) => t.component_id === "flow_net");
    expect(flow.map((t) => t.threat_id)).toEqual(expect.arrayContaining(["STRIDE-T-01", "STRIDE-D-02"]));
    for (const t of flow) expect(t).toMatchObject({ exposure_level: "Medium", severity: t.base_severity });
  });

  it("o resumo por severidade conta a severidade final, não a base", () => {
    const r = analyze({
      elements: [
        process("proc_internal_a", "Internal Worker A", { provides_authentication: false, generates_audit_logs: false, masks_error_details: false }),
        process("proc_internal_b", "Internal Worker B", { provides_authentication: false, generates_audit_logs: false }),
      ],
      data_flows: [{ id: "flow_internal", name: "InternalIPC", source: "proc_internal_a", target: "proc_internal_b", properties: { defines_timeout: false } }],
    });
    expect(r.threats.length).toBeGreaterThan(0);
    expect(r.threats.some((t) => t.base_severity === "Critical")).toBe(true);
    expect(r.threats.some((t) => t.severity === "Critical")).toBe(false);
    for (const level of ["Critical", "High", "Medium", "Low"] as const) {
      expect(r.summary.by_severity[level]).toBe(r.threats.filter((t) => t.severity === level).length);
    }
  });

  it("a justificação diz a base, a referência, a exposição e o resultado", () => {
    const r = analyze({
      nodes: [
        { id: "external_entity:client", kind: "external_entity", name: "Client" },
        { id: "process:api", kind: "process", name: "API Gateway" },
      ],
      edges: [{ id: "flow_api", source: "external_entity:client", target: "process:api", label: "HTTP requests", protocol: "HTTP", is_encrypted: false, defines_timeout: false }],
    });
    const threats = r.threats.filter((t) => t.component_id === "process:api" || t.component_id === "flow_api");
    expect(threats.some((t) => t.component_id === "process:api")).toBe(true);
    expect(threats.some((t) => t.component_id === "flow_api")).toBe(true);
    for (const t of threats) {
      expect(t.risk_rationale).toContain(`Base: ${t.base_severity}`);
      expect(t.risk_rationale).toContain(t.references[0] ?? t.threat_id);
      expect(t.risk_rationale).toContain(`Exposure: ${t.exposure_level}`);
      expect(t.risk_rationale).toContain(`-> ${t.severity}`);
    }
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
    expect(r.threats.every((t) => t.component_name === "proc_x")).toBe(true);
  });
});
