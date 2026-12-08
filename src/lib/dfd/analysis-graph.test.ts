import { describe, expect, it } from "vitest";
import { graph, process } from "@/linddun/engine/fixture";
import { analyzable } from "./analysis-graph";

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
