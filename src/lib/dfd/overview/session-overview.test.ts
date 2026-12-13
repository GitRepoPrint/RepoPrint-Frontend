import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { OverviewData } from "./get-overview";
import { overviewFor } from "./session-overview";

const data = { graph: { nodes: [] }, partial: false, fetchedAt: "", refreshAvailableAt: "", cached: false } as unknown as OverviewData;
const notFound = () => Promise.reject(new ApiError("Not found", 404));

describe("overviewFor", () => {
  it("um repositório público vem direto do GitHub", async () => {
    const get = vi.fn(async () => data);

    expect(await overviewFor("octo", "repo", true, get)).toBe(data);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith("octo", "repo");
  });

  it("com sessão, um privado (404) pede-se ao backend, sem guardar no localStorage", async () => {
    const get = vi.fn().mockImplementationOnce(notFound).mockResolvedValueOnce(data);

    expect(await overviewFor("octo", "repo", true, get)).toBe(data);
    expect(get).toHaveBeenLastCalledWith("octo", "repo", { backend: expect.objectContaining({ read: expect.any(Function) }), storage: null });
  });

  it("sem sessão, um privado falha", async () => {
    const get = vi.fn(notFound);

    await expect(overviewFor("octo", "repo", false, get)).rejects.toThrow("Not found");
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("outros erros não vão ao backend", async () => {
    const get = vi.fn(() => Promise.reject(new ApiError("Rate limited", 429)));

    await expect(overviewFor("octo", "repo", true, get)).rejects.toThrow("Rate limited");
    expect(get).toHaveBeenCalledTimes(1);
  });
});
