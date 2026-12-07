import { describe, expect, it, vi } from "vitest";
import type { LinddunThreat } from "@/linddun/engine/types";
import { listLinddunFalsePositives, markLinddunFalsePositive, removeLinddunFalsePositive } from "./api";

const threat = { threat_id: "L1", component_id: "a->b:HTTP requests", category: "Linking", title: "t" } as LinddunThreat;
const saved = { id: "abc", threat_id: "L1", component_id: "a->b:HTTP requests", reason: "internal only" };
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(status === 204 ? null : JSON.stringify(body), { status }));
const call = (fetcher: ReturnType<typeof answer>) => fetcher.mock.calls[0] as unknown as [string, RequestInit];

describe("LINDDUN false positives", () => {
  it("marks a threat in a repository, through the session proxy", async () => {
    const fetcher = answer(201, saved);
    expect(await markLinddunFalsePositive({ repository: "octo/repo", threat, reason: "internal only" }, fetcher)).toEqual(saved);
    const [path, init] = call(fetcher);
    expect([path, init.method]).toEqual(["/api/backend/linddun/false-positives", "POST"]);
    expect(JSON.parse(init.body as string)).toEqual({ repository: "octo/repo", threat, reason: "internal only" });
  });

  it("lists the ones of a repository", async () => {
    const fetcher = answer(200, [saved]);
    expect(await listLinddunFalsePositives("octo/repo", fetcher)).toEqual([saved]);
    expect(call(fetcher)[0]).toBe("/api/backend/linddun/false-positives?repository=octo%2Frepo");
  });

  it("removes one", async () => {
    const fetcher = answer(204, null);
    await removeLinddunFalsePositive("abc", fetcher);
    expect([call(fetcher)[0], call(fetcher)[1].method]).toEqual(["/api/backend/linddun/false-positives/abc", "DELETE"]);
  });

  it.each([[401, "session expired"], [422, "Could not save"], [500, "RepoPrint had a problem"]])("explains a %i", async (status, text) => {
    await expect(markLinddunFalsePositive({ repository: "o/r", threat, reason: "x" }, answer(status, {}))).rejects.toThrow(text);
  });

  it("explains a network failure and an unexpected answer", async () => {
    const down = vi.fn(async () => { throw new TypeError("fetch failed"); });
    await expect(listLinddunFalsePositives("o/r", down)).rejects.toThrow("Could not reach");
    await expect(listLinddunFalsePositives("o/r", answer(200, { nope: 1 }))).rejects.toThrow("Could not reach");
  });
});
