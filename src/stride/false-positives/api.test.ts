import { describe, expect, it, vi } from "vitest";
import type { StrideThreat } from "@/stride/engine/types";
import { listStrideFalsePositives, markStrideFalsePositive, removeStrideFalsePositive } from "./api";

const stored = {
  threat_id: "STRIDE-S-01",
  component_id: "process:api",
  component_name: "API",
  file_path: "api/main.py",
  source: null,
  target: null,
  category: "Spoofing",
  evidence: [{ detail: "POST /login", file: "api/main.py" }],
};
const threat = { ...stored, title: "t", description: "d", mitigation: "m", references: ["CWE-287"], node_ids: ["process:api"] } as unknown as StrideThreat;
const saved = { id: "abc", threat_id: "STRIDE-S-01", component_id: "process:api", reason: "behind the gateway" };
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(status === 204 ? null : JSON.stringify(body), { status }));
const call = (fetcher: ReturnType<typeof answer>) => fetcher.mock.calls[0] as unknown as [string, RequestInit];

describe("STRIDE false positives", () => {
  it("marks a threat in a repository, through the session proxy, sending only what the backend keeps", async () => {
    const fetcher = answer(201, saved);
    expect(await markStrideFalsePositive({ repository: "octo/repo", threat, reason: "behind the gateway" }, fetcher)).toEqual(saved);
    const [path, init] = call(fetcher);
    expect([path, init.method]).toEqual(["/api/backend/stride/false-positives", "POST"]);
    expect(JSON.parse(init.body as string)).toEqual({ repository: "octo/repo", threat: stored, reason: "behind the gateway" });
  });

  it("lists the ones of a repository", async () => {
    const fetcher = answer(200, [saved]);
    expect(await listStrideFalsePositives("octo/repo", fetcher)).toEqual([saved]);
    expect(call(fetcher)[0]).toBe("/api/backend/stride/false-positives?repository=octo%2Frepo");
  });

  it("removes one", async () => {
    const fetcher = answer(204, null);
    await removeStrideFalsePositive("abc", fetcher);
    expect([call(fetcher)[0], call(fetcher)[1].method]).toEqual(["/api/backend/stride/false-positives/abc", "DELETE"]);
  });

  it.each([[401, "session expired"], [422, "Could not save"], [500, "RepoPrint had a problem"]])("explains a %i", async (status, text) => {
    await expect(markStrideFalsePositive({ repository: "o/r", threat, reason: "x" }, answer(status, {}))).rejects.toThrow(text);
  });

  it("explains a network failure and an unexpected answer", async () => {
    const down = vi.fn(async () => { throw new TypeError("fetch failed"); });
    await expect(listStrideFalsePositives("o/r", down)).rejects.toThrow("Could not reach");
    await expect(listStrideFalsePositives("o/r", answer(200, { nope: 1 }))).rejects.toThrow("Could not reach");
  });
});
