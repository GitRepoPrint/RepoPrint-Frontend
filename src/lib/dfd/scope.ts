import type { DfdGraph } from "./schema";

export interface DfdScope {
  ref?: string | null;
  submodules?: boolean;
}

export function scopeSuffix(scope?: DfdScope): string {
  if (!scope?.ref && !scope?.submodules) return "";
  return `@${scope.ref ?? ""}${scope.submodules ? "+submodules" : ""}`;
}

export function scopeOf(branch: string, defaultBranch: string, submodules: boolean): DfdScope | undefined {
  const ref= branch && branch !== defaultBranch ? branch : undefined;
  return ref || submodules ? { ref, submodules } : undefined;
}

export interface SubmoduleInfo {
  path: string;
  repo: string | null;
  sha: string;
  analyzed: boolean;
  reason: string | null;
  files_parsed: number | null;
}

export function submodulesOf(graph: DfdGraph | null | undefined): SubmoduleInfo[] {
  const stats= graph?.meta.stats as { submodules?: unknown } | undefined;
  return Array.isArray(stats?.submodules) ? (stats.submodules as SubmoduleInfo[]) : [];
}

const REASONS: Record<string, string> = {
  not_in_gitmodules: "Not listed in .gitmodules",
  unsupported_host: "Only GitHub submodules are read",
  over_limit: "Over the limit of 8 submodules",
  not_found: "Not found, or private and not accessible",
  app_not_installed: "Private: install the RepoPrint app on it",
  rate_limited: "GitHub rate limit reached",
  failed: "The analysis failed",
};

export const reasonText = (reason: string | null): string => (reason ? (REASONS[reason] ?? REASONS.failed) : "");
