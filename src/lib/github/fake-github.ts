import type { Fetcher } from "./activity";

const DAY= 24 * 60 * 60 * 1000;

export interface FakeSettings {
  commits90d: number;
  lastCommitAt: string | null;
  archived: boolean;
  license: { name: string | null; spdx_id: string } | null;
  empty: boolean;
  missing: boolean;
  limited: boolean;
  renamed: boolean;
}

function commitsResponse(settings: FakeSettings): Response {
  if (settings.empty) return new Response(null, { status: 409 });
  const headers: Record<string, string>= settings.commits90d > 1
    ? { Link: `<https://api.github.com/x?per_page=1&page=${settings.commits90d}>; rel="last"` }
    : {};
  const items= settings.commits90d && settings.lastCommitAt ? [{ commit: { committer: { date: settings.lastCommitAt } } }] : [];
  return Response.json(items, { headers });
}

function respond(url: URL, settings: FakeSettings): Response {
  if (settings.limited) {
    const reset= String(Math.floor(Date.now() / 1000) + 600);
    return new Response(null, { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset } });
  }
  if (settings.missing) return new Response(null, { status: 404 });
  if (url.pathname.endsWith("/commits")) return commitsResponse(settings);
  const info= Response.json({
    default_branch: "main",
    archived: settings.archived,
    stargazers_count: 7,
    forks_count: 2,
    license: settings.license,
    created_at: "2020-05-01T10:00:00Z",
    open_issues_count: 10,
  });
  if (settings.renamed) {
    Object.defineProperty(info, "redirected", { value: true });
    Object.defineProperty(info, "url", { value: "https://api.github.com/repositories/123" });
  }
  return info;
}

export function fakeGithub(overrides: Partial<FakeSettings>= {}) {
  const settings: FakeSettings= {
    commits90d: 40,
    lastCommitAt: new Date(Date.now() - 2 * DAY).toISOString(),
    archived: false,
    license: { name: "MIT License", spdx_id: "MIT" },
    empty: false,
    missing: false,
    limited: false,
    renamed: false,
    ...overrides,
  };
  const calls: { url: URL; headers: Record<string, string> }[]= [];

  const fetcher: Fetcher= async (input, init) => {
    const url= new URL(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    return respond(url, settings);
  };

  return { fetcher, calls, settings };
}
