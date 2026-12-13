import { afterEach, describe, expect, it, vi } from "vitest";
import { graph, process } from "@/linddun/engine/fixture";
import type { AnalysisProgress, SavedRepository, StageStatus } from "@/lib/api/types";
import { createThreatStageQueue, needsThreatStage, runThreatStage } from "./threat-stage";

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

const repo = (id: string, dfd: StageStatus = "completed", stride_linddun: StageStatus = "pending"): SavedRepository => ({
  id, name: `octo/${id}`, isPrivate: false, defaultBranch: "main", addedAt: "2026-12-01T00:00:00Z",
  analysis: { stages: { git: "completed", dfd, stride_linddun }, lastAnalysisAt: null },
});
const progress = (stride_linddun: StageStatus): AnalysisProgress => ({
  stages: { git: "completed", dfd: "completed", stride_linddun }, lastAnalysisAt: "2026-12-08T10:00:00Z",
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(outcome: "completed" | "failed" | null = "completed") {
  const onAnalysis = vi.fn();
  const run = vi.fn(async () => outcome);
  const report = vi.fn(async (_: string, result: "completed" | "failed") => progress(result));
  const queue = createThreatStageQueue({ onAnalysis, run, report, pause: async () => undefined });
  return { onAnalysis, run, report, queue };
}

describe("needsThreatStage", () => {
  it.each([
    ["completed", "pending", true],
    ["running", "pending", false],
    ["failed", "pending", false],
    ["needs_app", "pending", false],
    ["completed", "completed", false],
    ["completed", "failed", false],
  ] as const)("DFD %s e Stride-Linddun %s: %s", (dfd, stage, expected) => {
    expect(needsThreatStage(repo("a", dfd, stage))).toBe(expected);
  });
});

describe("createThreatStageQueue", () => {
  it("corre só os repositórios com o DFD pronto e a etapa pendente, e atualiza a linha", async () => {
    const { onAnalysis, run, report, queue } = setup();

    queue.offer([repo("a"), repo("b", "running"), repo("c", "completed", "completed")]);
    await settle();

    expect(run.mock.calls).toEqual([["octo/a"]]);
    expect(report).toHaveBeenCalledWith("octo/a", "completed");
    expect(onAnalysis).toHaveBeenCalledWith("a", progress("completed"));
  });

  it("avisa uma falha dos motores", async () => {
    const { onAnalysis, report, queue } = setup("failed");

    queue.offer([repo("a")]);
    await settle();

    expect(report).toHaveBeenCalledWith("octo/a", "failed");
    expect(onAnalysis).toHaveBeenCalledWith("a", progress("failed"));
  });

  it("sem DFD do código não avisa", async () => {
    const { onAnalysis, report, queue } = setup(null);

    queue.offer([repo("a")]);
    await settle();

    expect(report).not.toHaveBeenCalled();
    expect(onAnalysis).not.toHaveBeenCalled();
  });

  it("corre um repositório de cada vez", async () => {
    let finish: (value: "completed") => void = () => undefined;
    const run = vi.fn(() => new Promise<"completed">((resolve) => (finish = resolve)));
    const report = vi.fn(async () => progress("completed"));
    const queue = createThreatStageQueue({ onAnalysis: vi.fn(), run, report, pause: async () => undefined });

    queue.offer([repo("a"), repo("b")]);
    await settle();
    expect(run.mock.calls).toEqual([["octo/a"]]);

    finish("completed");
    await settle();
    expect(run.mock.calls).toEqual([["octo/a"], ["octo/b"]]);
  });

  it("não repete um repositório já tentado nesta visita, mesmo que a lista volte com ele pendente", async () => {
    const { run, queue } = setup(null);

    queue.offer([repo("a")]);
    await settle();
    queue.offer([repo("a"), repo("b")]);
    await settle();

    expect(run.mock.calls).toEqual([["octo/a"], ["octo/b"]]);
  });

  it("apanha um repositório quando o DFD dele fica pronto", async () => {
    const { run, queue } = setup();

    queue.offer([repo("a", "running")]);
    await settle();
    expect(run).not.toHaveBeenCalled();

    queue.offer([repo("a")]);
    await settle();
    expect(run.mock.calls).toEqual([["octo/a"]]);
  });

  it("depois de a página fechar não corre mais nada nem atualiza a linha", async () => {
    let finish: (value: "completed") => void = () => undefined;
    const run = vi.fn(() => new Promise<"completed">((resolve) => (finish = resolve)));
    const report = vi.fn(async () => progress("completed"));
    const onAnalysis = vi.fn();
    const queue = createThreatStageQueue({ onAnalysis, run, report, pause: async () => undefined });

    queue.offer([repo("a"), repo("b")]);
    await settle();
    queue.stop();
    finish("completed");
    await settle();
    queue.offer([repo("c")]);
    await settle();

    expect(run.mock.calls).toEqual([["octo/a"]]);
    expect(report).not.toHaveBeenCalled();
    expect(onAnalysis).not.toHaveBeenCalled();
  });

  it("um aviso que falha deixa a etapa como está e segue para o próximo", async () => {
    const { onAnalysis, run, report, queue } = setup();
    report.mockRejectedValueOnce(new Error("offline"));

    queue.offer([repo("a"), repo("b")]);
    await settle();
    await settle();

    expect(run.mock.calls).toEqual([["octo/a"], ["octo/b"]]);
    expect(onAnalysis.mock.calls).toEqual([["b", progress("completed")]]);
  });
});
