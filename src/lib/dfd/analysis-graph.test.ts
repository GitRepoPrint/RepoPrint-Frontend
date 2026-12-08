import { describe, expect, it, vi } from "vitest";
import { graph, process } from "@/linddun/engine/fixture";
import { analyzable, loadCodeDfd } from "./analysis-graph";
import { combineGraphs } from "./combine";
import type { OverviewData } from "./overview/get-overview";

const app = process("app"); // sem nenhum componente a sério, o filtro não tira nada
const keeps = (path: string) => analyzable(graph([app, process(path)], [])).nodes.some((n) => n.path === path);

describe("o que se analisa", () => {
  it.each([
    "nurse-api/src/main/java/io/clouditor/examples/patient_community/rest",
    "src/main/kotlin/com/acme/demo/api",
    "src/main",
    "src/app/users",
  ])("%s é o sistema, e fica com o caminho original", (path) => expect(keeps(path)).toBe(true));

  it.each([
    "nurse-api/src/test/java/io/clouditor/patient_community",
    "examples/tutorial/flaskr",
    "examples/demo/src/main/java/com/acme/api",
    "docs/src",
    "app/examples",
  ])("%s não é", (path) => expect(keeps(path)).toBe(false));
});

describe("loadCodeDfd", () => {
  const overviewGraph = graph([process("config/api")], []);
  const detailGraph = { ...graph([process("src/api")], []), level: "detail" as const };
  const overview = vi.fn(async (): Promise<OverviewData> => ({ graph: overviewGraph, partial: false, fetchedAt: "", refreshAvailableAt: "", cached: true }));

  it("junta o DFD da configuração com o do código, pedido ao endereço dado", async () => {
    const detail = vi.fn(async () => detailGraph);

    const result = await loadCodeDfd("octo/repo", "/api/backend", { overview, detail });

    expect(overview).toHaveBeenCalledWith("octo", "repo");
    expect(detail).toHaveBeenCalledWith("octo", "repo", { backendUrl: "/api/backend" });
    const expected = combineGraphs(overviewGraph, detailGraph);
    expect(result.nodes.map((n) => n.id)).toEqual(expected.nodes.map((n) => n.id));
    expect(result.nodes.map((n) => n.id)).toEqual(expect.arrayContaining(["process:config/api", "process:src/api"]));
  });

  it("sem o DFD do código, falha em vez de analisar só a configuração", async () => {
    const detail = vi.fn(async () => {
      throw new Error("needs the app");
    });

    await expect(loadCodeDfd("octo/repo", "/api/backend", { overview, detail })).rejects.toThrow("needs the app");
  });
});
