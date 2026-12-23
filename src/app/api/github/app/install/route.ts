import type { NextRequest } from "next/server";
import { startOnGithub } from "@/lib/auth/github-start";

export const dynamic= "force-dynamic";

export function GET(request: NextRequest) {
  return startOnGithub(request, "/github/app/install", "github_app");
}
