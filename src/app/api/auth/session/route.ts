import { NextResponse } from "next/server";
import { backendFetch } from "@/lib/auth/backend";
import { tokenClaims } from "@/lib/auth/claims";
import { activeSession, clearSession } from "@/lib/auth/session";
import { photoUrl } from "@/lib/profile";

export const dynamic= "force-dynamic";

type Profile= { email: string; name: string | null; role: string | null; avatar_version: string | null };
type GithubStatus= { connected: boolean; login: string | null };

export async function GET() {
  const session= await activeSession();
  if (session.status !== "active") return NextResponse.json({ authenticated: false, expired: session.status === "expired" });

  const [response, github]= await Promise.all([
    backendFetch("/me", session.accessToken).catch(() => null),
    backendFetch("/github/status", session.accessToken).catch(() => null),
  ]);
  if (response?.status === 401) {
    await clearSession();
    return NextResponse.json({ authenticated: false, expired: true });
  }
  const profile= response?.ok ? ((await response.json()) as Profile) : null;
  const status= github?.ok ? ((await github.json()) as GithubStatus) : null;
  const user= profile ? {
    email: profile.email,
    name: profile.name,
    role: profile.role,
    username: tokenClaims(session.accessToken).preferred_username ?? null,
    githubLogin: status?.login ?? null,
    photo: photoUrl(profile.avatar_version),
  } : null;
  return NextResponse.json({ authenticated: true, expired: false, user });
}
