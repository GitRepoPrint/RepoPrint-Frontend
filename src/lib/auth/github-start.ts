import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { backendFetch } from "@/lib/auth/backend";
import { authConfig } from "@/lib/auth/oidc";
import { activeSession } from "@/lib/auth/session";
import { rememberReturn, returnPathOnStart } from "@/lib/github-return";

export async function startOnGithub(request: NextRequest, path: string, flag: "github" | "github_app"): Promise<NextResponse> {
  const { appUrl }= authConfig();
  const page= returnPathOnStart(request);
  const session= await activeSession();
  if (session.status !== "active") return NextResponse.redirect(new URL(`/login?next=${page}`, appUrl));

  const response= await backendFetch(path, session.accessToken).catch(() => null);
  if (!response?.ok) return NextResponse.redirect(new URL(`${page}?${flag}=unavailable`, appUrl));

  const { url }= (await response.json()) as { url: string };
  return rememberReturn(request, NextResponse.redirect(url));
}
