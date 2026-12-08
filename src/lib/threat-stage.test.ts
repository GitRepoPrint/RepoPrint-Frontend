import { afterEach, describe, expect, it, vi } from "vitest";
import { graph, process } from "@/linddun/engine/fixture";
import { runThreatStage } from "./threat-stage";

const dfd = graph([process("src/api"), process("src/db")], []);
const load = vi.fn(async () => dfd);
const ok = () => ({});
const boom = () => {
  throw new Error("boom");
};

afterEach(() => vi.restoreAllMocks());

describe("runThreatStage", () => {
  it("corre os dois motores sobre o DFD do repositório", async () => {
    const stride = vi.fn(ok);
    const linddun = vi.fn(ok);

    expect(await runThreatStage("octo/repo", { load, stride, linddun })).toBe("completed");
    expect(load).toHaveBeenCalledWith("octo/repo");
    expect(stride).toHaveBeenCalledTimes(1);
    expect(linddun).toHaveBeenCalledTimes(1);
  });

  it("com os motores verdadeiros também acaba", async () => {
    expect(await runThreatStage("octo/repo", { load })).toBe("completed");
  });

  it.each([
    ["STRIDE", { stride: boom, linddun: ok }],
    ["LINDDUN", { stride: ok, linddun: boom }],
  ])("uma exceção no %s dá failed", async (_, engines) => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    expect(await runThreatStage("octo/repo", { load, ...engines })).toBe("failed");
  });

  it("sem DFD do código não há resultado (não se avisa)", async () => {
    const stride = vi.fn(ok);
    const missing = vi.fn(async () => {
      throw new Error("needs the app");
    });

    expect(await runThreatStage("octo/repo", { load: missing, stride })).toBeNull();
    expect(stride).not.toHaveBeenCalled();
  });
});
