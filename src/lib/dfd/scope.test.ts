import { afterEach, describe, expect, it, vi } from "vitest";
import votingDetail from "./__fixtures__/voting-detail.json";
import { clearDetailCache, forgetDetail, getDetail, peekDetail } from "./detail-cache";
import { fetchDetailGraph } from "./detail";
import { readOverviewCache, removeOverviewCache, writeOverviewCache } from "./overview/cache";
import { fetchOverviewFiles } from "./overview/fetch";
import { backendSource } from "./overview/backend-source";
import { reasonText, scopeOf, scopeSuffix, submodulesOf } from "./scope";
import type { DfdGraph } from "./schema";
import type { KeyValueStorage } from "@/lib/github/activity-cache";

const BASE= "https://api.repoprint.test";
const graph= votingDetail as unknown as DfdGraph;

function memoryStorage(): KeyValueStorage {
  const data: Record<string, string>= {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k]= v), removeItem: (k) => void delete data[k] };
}

afterEach(clearDetailCache);

describe("scopeOf", () => {
  it("is nothing for the default branch without submodules, so the old behaviour stays", () => {
    expect(scopeOf("main", "main", false)).toBeUndefined();
    expect(scopeSuffix(scopeOf("main", "main", false))).toBe("");
  });

  it("keeps another branch, or the submodule switch, apart", () => {
    expect(scopeOf("dev", "main", false)).toEqual({ ref: "dev", submodules: false });
    expect(scopeOf("main", "main", true)).toEqual({ ref: undefined, submodules: true });
    expect(new Set([scopeSuffix(scopeOf("dev", "main", false)), scopeSuffix(scopeOf("main", "main", true)), scopeSuffix(scopeOf("dev", "main", true)), ""]).size).toBe(4);
  });
});

describe("fetchDetailGraph with a scope", () => {
  const seen= async (options: object) => {
    let url= "";
    await fetchDetailGraph("o", "r", { backendUrl: BASE, ...options, fetcher: async (u) => { url= u; return Response.json(graph); } });
    return new URL(url).searchParams;
  };

  it("sends the branch and the submodule switch", async () => {
    const query= await seen({ ref: "feature/x", submodules: true });
    expect(query.get("ref")).toBe("feature/x");
    expect(query.get("submodules")).toBe("true");
  });

  it("sends neither when they are not set", async () => {
    const query= await seen({});
    expect(query.has("ref")).toBe(false);
    expect(query.has("submodules")).toBe(false);
  });
});

describe("the detail cache by scope", () => {
  it("keeps each branch and each submodule setting on its own", async () => {
    const fetcher= vi.fn(async () => Response.json(graph));
    await getDetail("o", "r", { backendUrl: BASE, fetcher });
    await getDetail("o", "r", { backendUrl: BASE, fetcher, ref: "dev" });
    await getDetail("o", "r", { backendUrl: BASE, fetcher, ref: "dev", submodules: true });
    await getDetail("o", "r", { backendUrl: BASE, fetcher, ref: "dev" });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(peekDetail("o", "r")).not.toBeNull();
    expect(peekDetail("o", "r", Date.now(), { ref: "other" })).toBeNull();
  });

  it("forgets only the scope asked for", async () => {
    const fetcher= async () => Response.json(graph);
    await getDetail("o", "r", { backendUrl: BASE, fetcher });
    await getDetail("o", "r", { backendUrl: BASE, fetcher, ref: "dev" });
    forgetDetail("o", "r", { ref: "dev" });
    expect(peekDetail("o", "r", Date.now(), { ref: "dev" })).toBeNull();
    expect(peekDetail("o", "r")).not.toBeNull();
  });
});

describe("the overview cache by branch", () => {
  it("does not mix branches", () => {
    const storage= memoryStorage();
    writeOverviewCache(storage, "o", "r", graph, 1000, "dev");
    expect(readOverviewCache(storage, "o", "r", 1000)).toBeNull();
    expect(readOverviewCache(storage, "o", "r", 1000, "dev")).not.toBeNull();
    removeOverviewCache(storage, "o", "r", "dev");
    expect(readOverviewCache(storage, "o", "r", 1000, "dev")).toBeNull();
  });
});

describe("reading the configuration of a branch", () => {
  const tree= { tree: [{ path: "docker-compose.yml", type: "blob", size: 90 }] };

  it("asks for the tree and the files of that branch, not HEAD", async () => {
    const urls: string[]= [];
    const fetcher= async (input: string) => {
      urls.push(input);
      return input.startsWith("https://api.github.com/") ? Response.json(tree) : new Response("services:\n  db:\n    image: postgres:16\n");
    };
    await fetchOverviewFiles("o", "r", { fetcher, ref: "feature/x" });
    expect(urls[0]).toContain("/git/trees/feature%2Fx?recursive=1");
    expect(urls[1]).toBe("https://raw.githubusercontent.com/o/r/feature/x/docker-compose.yml");
  });

  it("still reads HEAD without a branch", async () => {
    const urls: string[]= [];
    const fetcher= async (input: string) => {
      urls.push(input);
      return input.startsWith("https://api.github.com/") ? Response.json(tree) : new Response("services: {}\n");
    };
    await fetchOverviewFiles("o", "r", { fetcher });
    expect(urls[0]).toContain("/git/trees/HEAD?recursive=1");
    expect(urls[1]).toContain("/o/r/HEAD/docker-compose.yml");
  });

  it("passes the branch to the backend for private repositories", async () => {
    let url= "";
    const source= backendSource("/api/backend", async (u) => { url= u; return Response.json({ tree: [], files: {} }); });
    await source.read("o", "r", "dev");
    expect(new URL(url, "http://x").searchParams.get("ref")).toBe("dev");
  });
});

describe("submodulesOf", () => {
  const withStats= (stats: unknown) => ({ ...graph, meta: { ...graph.meta, stats } }) as DfdGraph;

  it("reads the list the backend always sends", () => {
    const item= { path: "web", repo: "a/web", sha: "abc", analyzed: false, reason: null, files_parsed: null };
    expect(submodulesOf(withStats({ submodules: [item] }))).toEqual([item]);
  });

  it("is empty without a list, without a graph, or with nonsense", () => {
    expect(submodulesOf(withStats({}))).toEqual([]);
    expect(submodulesOf(null)).toEqual([]);
    expect(submodulesOf(withStats({ submodules: "no" }))).toEqual([]);
  });

  it("explains every reason in English, and anything new as a failure", () => {
    expect(reasonText("app_not_installed")).toContain("install the RepoPrint app");
    expect(reasonText("not_found")).toContain("private");
    expect(reasonText("something_new")).toBe("The analysis failed");
    expect(reasonText(null)).toBe("");
  });
});
