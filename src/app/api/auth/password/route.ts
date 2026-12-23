import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { tokenClaims } from "@/lib/auth/claims";
import { guard, readJson } from "@/lib/auth/guard";
import { endAllSessions, hasPassword, resetPassword } from "@/lib/auth/keycloak-admin";
import { SESSION_COOKIE, accountIdentity, endSession, passwordGrant } from "@/lib/auth/oidc";
import { activeSession, encodeSession, sessionCookieOptions } from "@/lib/auth/session";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/validation";

export const dynamic= "force-dynamic";

const RECENT_LOGIN_SECONDS= 300;
const MAX_PASSWORD_LENGTH= 1024;
const FAILURE_STATUS= { expired: 401, invalid: 400, wrong_password: 403, login_required: 403, password_policy: 400, unavailable: 503 } as const;

function fail(error: keyof typeof FAILURE_STATUS) {
  return NextResponse.json({ error }, { status: FAILURE_STATUS[error] });
}

function loggedInRecently(accessToken: string): boolean {
  const { auth_time: authTime }= tokenClaims(accessToken);
  return typeof authTime === "number" && Date.now() / 1000 - authTime < RECENT_LOGIN_SECONDS;
}

type Failure= { ok: false; error: keyof typeof FAILURE_STATUS };
type Account= { ok: true; sub: string; username: string; hasPassword: boolean; recentLogin: boolean };

async function currentAccount(): Promise<Account | Failure> {
  const session= await activeSession();
  if (session.status !== "active") return { ok: false, error: "expired" };
  const identity= await accountIdentity(session.accessToken);
  if (!identity.ok) return { ok: false, error: identity.error === "invalid" ? "expired" : "unavailable" };
  const existing= await hasPassword(identity.account.sub);
  if (existing === null) return { ok: false, error: "unavailable" };
  return { ok: true, ...identity.account, hasPassword: existing, recentLogin: loggedInRecently(session.accessToken) };
}

export async function GET() {
  const account= await currentAccount();
  if (!account.ok) return fail(account.error);
  return NextResponse.json({ hasPassword: account.hasPassword, recentLogin: account.recentLogin });
}

export async function POST(request: NextRequest) {
  const blocked= guard(request, "password", 10, 600_000);
  if (blocked) return blocked;

  const body= await readJson(request);
  const current= typeof body?.current === "string" ? body.current : "";
  const password= typeof body?.password === "string" ? body.password : "";
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH || current.length > MAX_PASSWORD_LENGTH) return fail("invalid");

  const account= await currentAccount();
  if (!account.ok) return fail(account.error);

  if (account.hasPassword) {
    if (!current) return fail("wrong_password");
    const check= await passwordGrant(account.username, current);
    if (!check.ok) return fail(check.error === "invalid" ? "wrong_password" : "unavailable");
    await endSession(check.tokens.refreshToken);
  } else if (!account.recentLogin) {
    return fail("login_required");
  }

  const reset= await resetPassword(account.sub, password);
  if (reset !== "changed") return fail(reset);

  const othersSignedOut= await endAllSessions(account.sub);
  const renewed= await passwordGrant(account.username, password);
  const response= NextResponse.json({ othersSignedOut, signedIn: renewed.ok });
  if (renewed.ok) response.cookies.set(SESSION_COOKIE, encodeSession(renewed.tokens), sessionCookieOptions(renewed.tokens));
  else response.cookies.delete(SESSION_COOKIE);
  return response;
}
