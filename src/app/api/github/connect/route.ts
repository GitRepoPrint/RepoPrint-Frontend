import type { NextRequest } from "next/server";
import { startOnGithub } from "@/lib/auth/github-start";

export const dynamic= "force-dynamic";

export function GET(request: NextRequest) {
  const change= request.nextUrl.searchParams.get("change") === "1";
  return startOnGithub(request, `/github/connect${change ? "?change=true" : ""}`, "github");
}
