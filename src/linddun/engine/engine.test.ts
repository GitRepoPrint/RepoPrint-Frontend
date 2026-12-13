import { describe, expect, it } from "vitest";
import flask from "@/lib/dfd/__fixtures__/flask-detail.json";
import voting from "@/lib/dfd/__fixtures__/voting-detail.json";
import votingFiles from "@/lib/dfd/__fixtures__/voting-files.json";
import { combineGraphs } from "@/lib/dfd/combine";
import { buildOverview } from "@/lib/dfd/overview";
import { selectConfigFiles } from "@/lib/dfd/overview/select";
import type { DfdGraph } from "@/lib/dfd/schema";
import type { DfdModel } from "@/lib/api/types";
import { risksByNode } from "@/lib/findings";
import { analyzeLinddun, catalog } from "./engine";
import { attachLinddunFindingsToDfdModel, attachLinddunReviewToDfdModel, findingId, isLinddunReview, linddunReviewFindings, refreshLinddunFindings, repositoryLinddunFindings, threatKey } from "../findings";
import { api, client, edge, graph, process, store, thirdParty, webApp } from "./fixture";
import { DETECTIONS, HINTS } from "./rules";
import { isPersonModel, routeSignals, words } from "./signals";
import { HOTSPOTS, LINDDUN_CATEGORIES } from "./types";

const detected = (g: DfdGraph) => [...new Set(analyzeLinddun(g).threats.map((t) => t.threat_id))].sort();

describe("o catálogo oficial", () => {
  it("tem as 33 cartas, nas 7 categorias, com hotspots oficiais", () => {
    expect(new Set(catalog.cards.map((c) => c.id)).size).toBe(33);
    expect(new Set(catalog.cards.map((c) => c.category))).toEqual(new Set(LINDDUN_CATEGORIES));
    for (const c of catalog.cards) expect(HOTSPOTS).toContain(c.hotspot);
  });

  it("não tem restos da extração do PDF nem campos vazios", () => {
    for (const c of catalog.cards) {
      const texts = [c.title, c.description, c.additional_info, ...c.elicitation_questions, ...c.examples, ...c.consequences];
      expect(c.elicitation_questions.length && c.examples.length && c.consequences.length).toBeTruthy();
      for (const t of texts) expect(t).toMatch(/^[^\u0000-\u001f-ﬀ-ﬆ]{10,}$/);
      for (const q of c.elicitation_questions) expect(q).toMatch(/\?$/);
    }
  });

  it("diz de onde vem e com que licença", () => {
    expect(catalog.license).toContain("CC BY 4.0");
    expect(catalog.source).toContain(catalog.version);
  });

  it("todas as regras são de cartas que existem", () => {
    const ids = new Set(catalog.cards.map((c) => c.id));
    for (const r of [...DETECTIONS, ...HINTS]) expect(ids).toContain(r.card);
  });
});

describe("cada carta acaba de uma só forma", () => {
  it.each([["flask", flask], ["voting", voting]])("%s", (_, g) => {
    const r = analyzeLinddun(g as unknown as DfdGraph);
    const all = [...new Set(r.threats.map((t) => t.threat_id)), ...r.review.map((x) => x.card.id), ...r.not_applicable];
    expect(all.sort()).toEqual(catalog.cards.map((c) => c.id).sort());
    for (const t of r.threats) expect(t.evidence.length).toBeGreaterThan(0);
  });

  it("sem base de dados, as cartas de armazenamento não se aplicam", () => {
    const a = api("GET /");
    const r = analyzeLinddun(graph([client, a], [edge(client, a, "HTTP requests")]));
    expect(r.not_applicable).toEqual(expect.arrayContaining(["L4", "I5", "Nr4", "DD4", "U4", "U5", "D4"]));
  });

  it("uma biblioteca sem fluxos não tem ameaças, e as importações não são fluxos", () => {
    const [a, b] = [process("a"), process("b")];
    const r = analyzeLinddun(graph([a, b], [edge(a, b, "imports")]));
    expect(r.threats).toEqual([]);
    expect(r.not_applicable).toHaveLength(33);
  });

  it("um sistema sem sinais não tem ameaças inventadas", () => {
    expect(detected(webApp("GET /", "GET /health", "POST /add"))).toEqual([]);
  });
});

describe("repositórios reais", () => {
  it("flask: o login e o registo do tutorial, com o ficheiro e a linha", () => {
    const r = analyzeLinddun(flask as unknown as DfdGraph);
    expect(detected(flask as unknown as DfdGraph)).toEqual(["I1", "I5", "L1", "L4"]);
    // o login e os CDNs ficam como pistas, nas cartas para rever
    expect(r.review.find((x) => x.card.id === "Nr1")?.hints.length).toBeGreaterThan(0);
    expect(r.threats.find((t) => t.threat_id === "I1")?.evidence).toEqual([{ detail: "POST /register", file: "examples/tutorial/flaskr/auth.py", line: 47 }]);
    expect(r.threats.map((t) => t.component_id).join()).not.toContain("templates/blog");
  });

  it("voting: os CDNs que a página contacta são pistas, não ameaças", () => {
    const r = analyzeLinddun(voting as unknown as DfdGraph);
    expect(r.threats).toEqual([]);
    expect(r.review.find((x) => x.card.id === "DD5")?.hints).toHaveLength(3);
    expect(r.review.find((x) => x.card.id === "Nc4")?.hints[0].detail).toContain("http://code.jquery.com");
  });

  it("diz se leu o código ou só a configuração, e aceita os dois DFDs juntos", () => {
    const files = selectConfigFiles(Object.keys(votingFiles)).map((path) => ({ path, text: (votingFiles as Record<string, string>)[path] }));
    const overview = buildOverview({ owner: "o", repo: "r", files, now: "x" });
    expect(analyzeLinddun(overview).scope).toBe("configuration");
    const both = analyzeLinddun(combineGraphs(overview, voting as unknown as DfdGraph));
    expect([both.scope, both.review.find((x) => x.card.id === "DD5")?.hints.length]).toEqual(["code", 3]);
  });

  it("o resultado não depende da ordem do DFD", () => {
    const g = flask as unknown as DfdGraph;
    const keys = (x: DfdGraph) => analyzeLinddun(x).threats.map(threatKey).sort();
    expect(keys({ ...g, nodes: [...g.nodes].reverse(), edges: [...g.edges].reverse() })).toEqual(keys(g));
  });
});

describe("deteções", () => {
  it.each([
    ["POST /login", ["L1"]],
    ["POST /auth/sign-in", ["L1"]],
    ["POST /auth", ["L1"]],
    ["POST /users", ["I1", "I5", "L4"]],
    ["GET /users/{id}", ["I4", "L4"]],
    ["GET /orders/:customerId", ["I4", "L4"]],
    ["POST /comments", ["I3"]],
    ["GET /search", ["I2"]],
    ["POST /location", ["L2"]],
    ["GET /username-available", ["D1"]],
    ["GET /items/exists", ["D4"]],
    ["GET /prescriptions", ["D2"]],
    ["POST /messages/mark-read", ["Nr3"]],
    ["POST /contracts/signature", ["Nr2"]],
  ])("%s", (route, cards) => expect(detected(webApp(route))).toEqual(cards));

  it("um serviço de tracking", () => {
    const [a, ga] = [process("web"), thirdParty("www.google-analytics.com")];
    expect(detected(graph([a, ga], [edge(a, ga, "loads script")]))).toEqual(["DD3", "DD5", "L5"]);
  });

  it("um sítio só referido no código não é uma ameaça", () => {
    const [a, docs] = [process("web"), thirdParty("docs.example.com")];
    expect(detected(graph([a, docs], [edge(a, docs, "calls")]))).toEqual([]);
  });

  it("emails, autenticação por biblioteca e registos que só crescem: só o login é ameaça, o resto são pistas", () => {
    const a = process("app");
    const [mail, auth, kafka] = [thirdParty("SMTP", "sendgrid-smtp"), thirdParty("Auth", "auth-oauth-jwt"), store("kafka", ["queue"])];
    const r = analyzeLinddun(graph([client, a, mail, auth, kafka], [edge(client, a, "HTTP requests"), edge(a, mail, "calls"), edge(a, auth, "calls"), edge(a, kafka, "publishes/consumes")]));
    expect([...new Set(r.threats.map((t) => t.threat_id))]).toEqual(["L1"]);
    for (const id of ["D3", "Nr1", "Nr4"]) expect(r.review.find((x) => x.card.id === id)?.hints.length).toBeGreaterThan(0);
  });

  it("sabendo que bases de dados a rota usa, só conta essas", () => {
    const a = api("POST /users");
    const [pg, redis] = [store("postgresql"), store("redis")];
    const r = analyzeLinddun(graph([client, a, pg, redis], [edge(client, a, "HTTP requests"), edge(a, pg, "writes"), edge(a, redis, "reads")], {
      flows: [{ process: a.id, route: "POST /users", resources: [{ id: pg.id }] }],
    }));
    expect(r.threats.filter((t) => t.threat_id === "I5").map((t) => t.component_id)).toEqual([pg.id]);
    // L4 ("Storing/retrieving") fica na ligação à base de dados, que é o hotspot da carta
    expect(r.threats.filter((t) => t.threat_id === "L4").map((t) => t.component_id)).toEqual([`${a.id}->${pg.id}:writes`]);
  });

  it("uma rota que o DFD não liga a nenhuma base de dados usa as do processo, em vez de perder a prova", () => {
    const a = api("POST /users");
    const pg = store("postgresql");
    const r = analyzeLinddun(graph([client, a, pg], [edge(client, a, "HTTP requests"), edge(a, pg, "writes")], {
      flows: [{ process: a.id, route: "GET /other", resources: [{ id: pg.id }] }],
    }));
    expect(r.threats.filter((t) => t.threat_id === "I5").map((t) => t.component_id)).toEqual([pg.id]);
  });

  it("uma rota que o DFD diz que só usa uma fila não põe ameaças na base de dados, mas a prova fica como pista", () => {
    const a = api("POST /users");
    const [pg, queue] = [store("postgresql"), store("rabbitmq", ["queue"])];
    const r = analyzeLinddun(graph([client, a, pg, queue], [edge(client, a, "HTTP requests"), edge(a, pg, "writes"), edge(a, queue, "publishes")], {
      flows: [{ process: a.id, route: "POST /users", resources: [{ id: queue.id }] }],
    }));
    expect(r.threats.filter((t) => ["L4", "I5"].includes(t.threat_id))).toEqual([]);
    expect(r.review.find((x) => x.card.id === "I5")?.hints.map((h) => h.detail)).toEqual(["POST /users"]);
  });

  it("um sinal que não cabe no hotspot da carta fica como pista, e não se perde", () => {
    // a rota usa o PostgreSQL, a que o processo só escreve; há leituras, mas de outra base de dados
    const a = api("GET /items/exists");
    const [pg, redis] = [store("postgresql"), store("redis")];
    const r = analyzeLinddun(graph([client, a, pg, redis], [edge(client, a, "HTTP requests"), edge(a, pg, "writes", { operations: ["write"] }), edge(a, redis, "reads", { operations: ["read"] })], {
      flows: [{ process: a.id, route: "GET /items/exists", resources: [{ id: pg.id }] }],
    }));
    expect(r.threats.filter((t) => t.threat_id === "D4")).toEqual([]);
    expect(r.review.find((x) => x.card.id === "D4")?.hints.map((h) => h.detail)).toEqual(["GET /items/exists"]);
  });

  it("apagar ou exportar a conta é pista para os direitos de acesso e apagamento", () => {
    const r = analyzeLinddun(webApp("DELETE /accounts/{account_id}", "GET /account/export"));
    expect(r.review.find((x) => x.card.id === "U5")?.hints).toHaveLength(1);
    expect(r.review.find((x) => x.card.id === "U4")?.hints).toHaveLength(1);
  });

  it("uma carta para rever sabe de que processo vêm as pistas, e o diagrama mostra-a lá", () => {
    const r = analyzeLinddun(webApp("POST /messages"));
    const i3 = r.review.find((x) => x.card.id === "I3")!;
    expect(i3.node_ids).toEqual([api("POST /messages").id]);
    const model = { nodes: [{ id: api("POST /messages").id, findingIds: [] as string[] }, { id: client.id, findingIds: [] as string[] }] };
    const marked = attachLinddunReviewToDfdModel(model, r);
    expect(marked.nodes[0].findingIds).toContain(`linddun-review-I3|${i3.node_ids[0]}`);
    expect(linddunReviewFindings(r).every(isLinddunReview)).toBe(true);
    // não contam como ameaças
    expect(repositoryLinddunFindings(r).some(isLinddunReview)).toBe(false);
  });

  it("uma ameaça num fluxo do utilizador mostra-se no cliente e no processo", () => {
    const a = api("POST /users");
    const r = analyzeLinddun(webApp("POST /users"));
    const i1 = r.threats.find((t) => t.threat_id === "I1")!;
    expect(i1.node_ids).toEqual([client.id, a.id]);
  });

  it("cada ameaça fica num elemento do hotspot da carta", () => {
    const a = api("GET /items/exists");
    const pg = store("postgresql");
    const r = analyzeLinddun(graph([client, a, pg], [edge(client, a, "HTTP requests"), edge(a, pg, "reads", { operations: ["read"] })]));
    // D4 tem o hotspot "Retrieving": a leitura da base de dados, e não o pedido do utilizador
    expect(r.threats.filter((t) => t.threat_id === "D4").map((t) => t.component_id)).toEqual([`${a.id}->${pg.id}:reads`]);
  });

  it("um pedido por cliente, e não só o do primeiro", () => {
    const a = api("POST /login");
    const mobile = { ...client, id: "external_entity:mobile", name: "Mobile app" };
    const r = analyzeLinddun(graph([client, mobile, a], [edge(client, a, "HTTP requests"), edge(client, a, "submits form"), edge(mobile, a, "HTTP requests")]));
    expect(r.threats.filter((t) => t.threat_id === "L1").map((t) => t.component_id).sort()).toEqual([`${client.id}->${a.id}:HTTP requests`, `${mobile.id}->${a.id}:HTTP requests`]);
  });

  it("um serviço de tracking pelo endereço, mesmo quando o nó tem um nome amigável", () => {
    const [a, ga] = [process("web"), thirdParty("Google Analytics")];
    expect(detected(graph([a, ga], [edge(a, ga, "loads script", { extra: { via: ["https://www.googletagmanager.com/gtag/js"] } })]))).toEqual(["DD3", "DD5", "L5"]);
  });

  it("palavras ambíguas de texto livre são só pista", () => {
    const r = analyzeLinddun(webApp("POST /reviews"));
    expect(r.threats).toEqual([]);
    expect(r.review.find((x) => x.card.id === "I3")?.hints).toEqual([{ detail: "POST /reviews", file: "api/main.py", line: 1 }]);
  });

  it("ter exportação e apagamento de dados é só uma pista: as cartas continuam para rever", () => {
    const r = analyzeLinddun(webApp("GET /me/export", "DELETE /users/{id}"));
    for (const id of ["U4", "U5"]) expect(r.review.find((x) => x.card.id === id)?.hints).toHaveLength(1);
  });
});

describe("palavras inteiras", () => {
  it("separa e põe no singular", () => {
    expect(words("userProfiles/user_id-Address")).toEqual(["user", "profile", "user", "id", "address"]);
  });

  it.each(["GET /blog", "POST /catalog", "POST /zip", "GET /namespaces/{id}", "GET /authors", "GET /research", "GET /health", "POST /logout", "POST /users/logout", "GET /recipes/{id}", "POST /design", "GET /postgres", "GET /auth/callback", "POST /auth/refresh", "GET /oauth/callback", "GET /auth/status", "GET /accounts/{account_id}", "POST /accounts"])("%s não diz nada", (route) => {
    const [method, path] = route.split(" ");
    expect(routeSignals(method, path)).toEqual([]);
  });

  it.each(["/users/{user_id}", "/x/:userId", "/x/<int:user_id>", "/x/[userId]", "/x/{user_id:int}", "/x/<username>"])("parâmetro em %s", (path) => {
    expect(routeSignals("GET", path)).toContain("person-id");
  });

  it("modelos de pessoas", () => {
    expect(["class User", "class UserProfile", "class Customer"].every(isPersonModel)).toBe(true);
    expect(["class UserService", "function user", "class TestUser", "class UserProfileView", "class Account"].some(isPersonModel)).toBe(false);
  });
});

describe("na interface", () => {
  const report = analyzeLinddun(webApp("POST /login", "POST /users"));
  const findings = repositoryLinddunFindings(report);
  const node = (id: string) => ({ id, title: id, subtitle: "", kind: "process" as const, x: 0, y: 0, code: "", classification: "", findingIds: [] });
  const model = (...ids: string[]) => ({ nodes: ids.map(node), edges: [], flows: [], width: 1, height: 1 }) as unknown as DfdModel;

  it("os falsos positivos não contam", () => {
    const key = threatKey(report.threats[0]);
    expect(repositoryLinddunFindings(report, new Set([key]))).toHaveLength(findings.length - 1);
  });

  it("cada ameaça fica no seu nó, ou no que o contém, e em mais nenhum", () => {
    const login = report.threats.find((t) => t.threat_id === "L1")!;
    const marked = attachLinddunFindingsToDfdModel(model("process:api", "process:api-docs", "process:web"), report, findings);
    expect(marked.nodes.map((n) => n.findingIds.includes(findingId(login)))).toEqual([true, false, false]);
    expect(attachLinddunFindingsToDfdModel(model("process:web"), report, findings).nodes[0].findingIds).toEqual([]);
  });

  it("um nó fechado dentro de outro com um nome diferente conta para o que o contém", () => {
    const g = webApp("POST /login");
    const inside = analyzeLinddun({ ...g, nodes: [process("service"), ...g.nodes.map((n) => (n.id === "process:api" ? { ...n, parent: "process:service" } : n))] });
    const marked = attachLinddunFindingsToDfdModel(model("process:web", "process:service"), inside, repositoryLinddunFindings(inside));
    expect(marked.nodes.map((n) => n.findingIds.length)).toEqual([0, 1]);
  });

  it("um diagrama guardado fica com as ameaças de agora, e as do STRIDE não mudam", () => {
    const saved = model("process:api");
    saved.nodes[0].findingIds = ["stride-1", "linddun-L9|antiga"];
    const ids = refreshLinddunFindings(saved, report, findings).nodes[0].findingIds;
    expect(ids).toEqual(["stride-1", ...attachLinddunFindingsToDfdModel(model("process:api"), report, findings).nodes[0].findingIds]);
  });

  it("uma ameaça não vai para outro componente com o mesmo nome", () => {
    const m = model("process:api", "process:x/api");
    m.nodes[1].title = "api";
    const risks = risksByNode(attachLinddunFindingsToDfdModel(m, report, findings), findings);
    expect(risks.find((r) => r.node.id === "process:x/api")?.findings).toEqual([]);
  });
});
