// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { graph, process } from "@/linddun/engine/fixture";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), load: vi.fn() }));
vi.mock("@/lib/auth/auth-provider", () => ({ useOptionalAuth: mocks.auth }));
vi.mock("@/lib/dfd/analysis-graph", async (original) => ({ ...(await original<object>()), loadDfd: mocks.load }));

import { useLinddun } from "@/linddun/use-linddun";
import { useStride } from "@/stride/use-stride";

afterEach(() => {
  mocks.auth.mockReset();
  mocks.load.mockReset();
});

const session = (ready: boolean, authenticated: boolean) => ({ ready, authenticated, user: null });

describe.each([
  ["useStride", useStride],
  ["useLinddun", useLinddun],
])("%s e a sessão", (_, useEngine) => {
  it("espera pela sessão antes de pedir o DFD", () => {
    mocks.auth.mockReturnValue(session(false, false));

    const { result } = renderHook(() => useEngine("octo/repo", { code: true }));

    expect(mocks.load).not.toHaveBeenCalled();
    expect(result.current.status).toBe("loading");
  });

  it("com sessão pede o DFD por ela e analisa", async () => {
    mocks.auth.mockReturnValue(session(true, true));
    mocks.load.mockResolvedValue(graph([process("src/api")], []));

    const { result } = renderHook(() => useEngine("octo/repo", { code: true }));

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(mocks.load).toHaveBeenCalledWith("octo/repo", true, true, undefined);
  });

  it("sem sessão (ou fora do AuthProvider) pede como antes", async () => {
    mocks.auth.mockReturnValue(null);
    mocks.load.mockResolvedValue(graph([process("src/api")], []));

    const { result } = renderHook(() => useEngine("octo/repo", { code: true }));

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(mocks.load).toHaveBeenCalledWith("octo/repo", true, false, undefined);
  });

  it("quando a sessão fica pronta, pede nessa altura", async () => {
    mocks.auth.mockReturnValue(session(false, false));
    mocks.load.mockResolvedValue(graph([process("src/api")], []));
    const { rerender, result } = renderHook(() => useEngine("octo/repo", { code: true }));

    mocks.auth.mockReturnValue(session(true, true));
    rerender();

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(mocks.load.mock.calls).toEqual([["octo/repo", true, true, undefined]]);
  });
});
