import { beforeEach, describe, expect, it, vi } from "vitest";
import { graph, process } from "@/linddun/engine/fixture";

const network = vi.hoisted(() => ({ overview: vi.fn(), detail: vi.fn() }));
vi.mock("@/lib/config", () => ({ BACKEND_URL: "http://backend.test" }));
vi.mock("./overview/session-overview", () => ({ SESSION_BACKEND: "/api/backend", overviewFor: network.overview }));
vi.mock("./detail-cache", () => ({ getDetail: network.detail }));

import { loadDfd } from "./analysis-graph";

const overviewGraph = graph([process("config/api")], []);
const detailGraph = { ...graph([process("src/api")], []), level: "detail" as const };

beforeEach(() => {
  network.overview.mockReset().mockResolvedValue({ graph: overviewGraph });
  network.detail.mockReset().mockResolvedValue(detailGraph);
});

describe("loadDfd", () => {
  it("com sessão, o overview e o código vêm pelo proxy (repositórios privados)", async () => {
    const result = await loadDfd("octo/private", true, true);

    expect(network.overview).toHaveBeenCalledWith("octo", "private", true);
    expect(network.detail).toHaveBeenCalledWith("octo", "private", { backendUrl: "/api/backend" });
    expect(result.nodes.map((n) => n.id)).toEqual(expect.arrayContaining(["process:config/api", "process:src/api"]));
  });

  it("sem sessão vai direto ao backend, como antes", async () => {
    await loadDfd("octo/public", true);

    expect(network.overview).toHaveBeenCalledWith("octo", "public", false);
    expect(network.detail).toHaveBeenCalledWith("octo", "public", { backendUrl: "http://backend.test" });
  });

  it("sem o código analisa só a configuração", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    network.detail.mockRejectedValue(new Error("busy"));

    const result = await loadDfd("octo/busy", true, true);

    expect(result.nodes.map((n) => n.id)).toEqual(overviewGraph.nodes.map((n) => n.id));
  });

  it("sem sessão e com sessão são pedidos diferentes", async () => {
    await Promise.all([loadDfd("octo/both", true, false), loadDfd("octo/both", true, true)]);

    expect(network.overview).toHaveBeenCalledTimes(2);
  });
});
