import { ApiError } from "@/lib/api/errors";
import type { RequestTrace } from "@/lib/api/types";
import { formatClock } from "@/lib/format";

const API= "https://api.github.com";
const DAY_MS= 24 * 60 * 60 * 1000;
const LAST_PAGE= /<([^>]+)>;\s*rel="last"/;

export const WINDOW_DAYS= 90;

export type Fetcher= (input: string, init?: RequestInit) => Promise<Response>;

export interface GithubActivity {
  owner: string;
  repo: string;
  defaultBranch: string;
  archived: boolean;
  stars: number;
  forks: number;
  license: string | null;
  createdAt: string;
  openIssuesAndPrs: number;
  commitsLast90d: number;
  lastCommitAt: string | null;
  requests: RequestTrace[];
}

interface RepoInfo {
  default_branch: string;
  archived: boolean;
  stargazers_count: number;
  forks_count: number;
  license: { name: string | null; spdx_id: string | null } | null;
  created_at: string;
  open_issues_count: number;
}

interface CommitItem {
  commit: { committer: { date: string } };
}

type Params= Record<string, string | number>;

const browserFetch: Fetcher= (input, init) => fetch(input, init);

const isoSeconds= (date: Date) => date.toISOString().replace(/\.\d{3}Z$/, "Z");

function rateLimitMessage(response: Response): string {
  const retryAfter= Number(response.headers.get("retry-after"));
  const reset= Number(response.headers.get("x-ratelimit-reset"));
  const when= retryAfter > 0 ? Date.now() + retryAfter * 1000 : reset > 0 ? reset * 1000 : null;
  const suffix= when === null ? "Try again in a few minutes." : `Try again at ${formatClock(new Date(when).toISOString())}.`;
  return `GitHub rate limit reached for your network. ${suffix}`;
}

export function errorFor(response: Response): ApiError {
  if (response.status=== 404) return new ApiError("Repository not found. It may not exist or may be private.", 404);
  if (response.status=== 409) return new ApiError("This repository is empty.", 422);
  const limited= response.headers.get("x-ratelimit-remaining")=== "0" || response.headers.has("retry-after");
  if ((response.status=== 403 || response.status=== 429) && limited) return new ApiError(rateLimitMessage(response), 429);
  return new ApiError("GitHub did not respond. Please try again.", 502);
}

function recorder(fetcher: Fetcher, trace: RequestTrace[]) {
  return async (target: string, params: Params, why: string): Promise<Response> => {
    const url= new URL(`${API}${target}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    const response= await fetcher(url.toString(), { headers: { Accept: "application/vnd.github+json" } });
    trace.push({ method: "GET", path: url.pathname, query: Object.fromEntries(url.searchParams), status: response.status, why });
    if (!response.ok) throw errorFor(response);
    return response;
  };
}

async function countCommits(call: ReturnType<typeof recorder>, base: string, since: string) {
  const response= await call(
    `${base}/commits`,
    { per_page: 1, since },
    "Commits in the last 90 days: the count comes from the Link header, the newest commit date from the first item",
  );
  const items= (await response.json()) as CommitItem[];
  const last= response.headers.get("link")?.match(LAST_PAGE)?.[1];
  return {
    count: last ? Number(new URL(last).searchParams.get("page")) : items.length,
    lastCommitAt: items[0]?.commit.committer.date ?? null,
  };
}

export async function fetchGithubActivity(
  owner: string,
  repo: string,
  options: { fetcher?: Fetcher; now?: Date }= {},
): Promise<GithubActivity> {
  const now= options.now ?? new Date();
  const since= isoSeconds(new Date(now.getTime() - WINDOW_DAYS * DAY_MS));
  const base= `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const requests: RequestTrace[]= [];
  const call= recorder(options.fetcher ?? browserFetch, requests);

  const [infoResponse, commits]= await Promise.all([
    call(base, {}, "Repository details: default branch, archived state, stars, forks, license, creation date, open issues and pull requests"),
    countCommits(call, base, since),
  ]);
  const info= (await infoResponse.json()) as RepoInfo;

  return {
    owner,
    repo,
    defaultBranch: info.default_branch,
    archived: info.archived,
    stars: info.stargazers_count,
    forks: info.forks_count,
    license: info.license ? (info.license.name ?? info.license.spdx_id) : null,
    createdAt: info.created_at,
    openIssuesAndPrs: info.open_issues_count,
    commitsLast90d: commits.count,
    lastCommitAt: commits.lastCommitAt,
    requests,
  };
}
