// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalysisProgress, SavedRepository, StageStatus } from "@/lib/api/types";

const api = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/lib/api/repositories", () => ({ listRepositories: api.list, forgetLegacyRepositories: () => undefined }));

import { useRepositories } from "./use-repositories";

const progress = (dfd: StageStatus, stride_linddun: StageStatus): AnalysisProgress => ({
  stages: { git: "completed", dfd, stride_linddun }, lastAnalysisAt: "2026-12-08T10:00:00Z",
});
const repo = (id: string, analysis: AnalysisProgress): SavedRepository => ({
  id, name: `octo/${id}`, isPrivate: false, defaultBranch: "main", addedAt: "2026-12-01T00:00:00Z", analysis,
});

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => {
  vi.useRealTimers();
  api.list.mockReset();
});

const rows = (result: { current: ReturnType<typeof useRepositories> }) =>
  result.current.state.status === "ready" ? result.current.state.repositories : [];

describe("useRepositories", () => {
  it("updateAnalysis muda só a linha desse repositório", async () => {
    api.list.mockResolvedValue([repo("a", progress("completed", "pending")), repo("b", progress("completed", "pending"))]);
    const { result } = renderHook(() => useRepositories());
    await waitFor(() => expect(result.current.state.status).toBe("ready"));

    act(() => result.current.updateAnalysis("a", progress("completed", "completed")));

    expect(rows(result).map((r) => r.analysis.stages.stride_linddun)).toEqual(["completed", "pending"]);
  });

  it("uma resposta do polling pedida antes do aviso não apaga o Done que ele trouxe", async () => {
    const stale = deferred<SavedRepository[]>();
    api.list
      .mockResolvedValueOnce([repo("a", progress("running", "pending")), repo("b", progress("completed", "pending"))])
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValue([repo("a", progress("completed", "pending")), repo("b", progress("completed", "completed"))]);
    const { result } = renderHook(() => useRepositories());
    await waitFor(() => expect(result.current.state.status).toBe("ready"));

    await act(async () => void vi.advanceTimersByTime(3000)); // o polling pede (A ainda a correr)
    expect(api.list).toHaveBeenCalledTimes(2);
    act(() => result.current.updateAnalysis("b", progress("completed", "completed"))); // o aviso de B volta primeiro
    await act(async () => stale.resolve([repo("a", progress("completed", "pending")), repo("b", progress("completed", "pending"))]));

    expect(rows(result).find((r) => r.id === "b")?.analysis.stages.stride_linddun).toBe("completed");

    await act(async () => void vi.advanceTimersByTime(3000)); // o pedido seguinte traz o estado certo
    await waitFor(() => expect(rows(result).find((r) => r.id === "a")?.analysis.stages.dfd).toBe("completed"));
    expect(rows(result).find((r) => r.id === "b")?.analysis.stages.stride_linddun).toBe("completed");
  });
});
