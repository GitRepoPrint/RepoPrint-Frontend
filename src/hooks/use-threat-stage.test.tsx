// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { graph, process } from "@/linddun/engine/fixture";
import type { AnalysisProgress, SavedRepository, StageStatus } from "@/lib/api/types";

const network = vi.hoisted(() => ({ load: vi.fn(), report: vi.fn() }));
vi.mock("@/lib/dfd/analysis-graph", async (original) => ({ ...(await original<object>()), loadCodeDfd: network.load }));
vi.mock("@/lib/api/repositories", async (original) => ({ ...(await original<object>()), reportStrideLinddun: network.report }));

import { useThreatStage } from "./use-threat-stage";

const progress = (stride_linddun: StageStatus): AnalysisProgress => ({
  stages: { git: "completed", dfd: "completed", stride_linddun }, lastAnalysisAt: "2026-12-08T10:00:00Z",
});
const repo = (id: string, dfd: StageStatus = "completed"): SavedRepository => ({
  id, name: `octo/${id}`, isPrivate: false, defaultBranch: "main", addedAt: "2026-12-01T00:00:00Z",
  analysis: { stages: { git: "completed", dfd, stride_linddun: "pending" }, lastAnalysisAt: null },
});

afterEach(() => {
  network.load.mockReset();
  network.report.mockReset();
});

describe("useThreatStage", () => {
  it("corre os motores verdadeiros sobre o DFD e entrega o progresso que o backend devolve", async () => {
    network.load.mockResolvedValue(graph([process("src/api"), process("src/db")], []));
    network.report.mockResolvedValue(progress("completed"));
    const onAnalysis = vi.fn();

    renderHook(() => useThreatStage([repo("a"), repo("b", "running")], onAnalysis));

    await waitFor(() => expect(onAnalysis).toHaveBeenCalledWith("a", progress("completed")));
    expect(network.load.mock.calls).toEqual([["octo/a"]]);
    expect(network.report).toHaveBeenCalledWith("octo/a", "completed");
  });

  it("apanha o repositório quando a lista nova o traz com o DFD pronto", async () => {
    network.load.mockResolvedValue(graph([process("src/api")], []));
    network.report.mockResolvedValue(progress("completed"));
    const onAnalysis = vi.fn();
    const { rerender } = renderHook(({ list }) => useThreatStage(list, onAnalysis), { initialProps: { list: [repo("a", "running")] } });

    rerender({ list: [repo("a")] });

    await waitFor(() => expect(onAnalysis).toHaveBeenCalledWith("a", progress("completed")));
  });

  it("ao sair da página o que ainda corria já não atualiza a linha", async () => {
    let finish: (value: unknown) => void = () => undefined;
    network.load.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    network.report.mockResolvedValue(progress("completed"));
    const onAnalysis = vi.fn();
    const { unmount } = renderHook(() => useThreatStage([repo("a")], onAnalysis));
    await waitFor(() => expect(network.load).toHaveBeenCalled());

    unmount();
    finish(graph([process("src/api")], []));
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(network.report).not.toHaveBeenCalled();
    expect(onAnalysis).not.toHaveBeenCalled();
  });
});
