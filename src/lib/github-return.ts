import type { NextRequest, NextResponse } from "next/server";
import { COOKIE_OPTIONS } from "@/lib/auth/session";

const RETURN_COOKIE= "rp_github_return";
const COOKIE_PATH= "/api/github";
const FROM_ACCOUNT= "account";

const pagePath= (from: string | null | undefined) => (from === FROM_ACCOUNT ? "/account/github" : "/repositories");

export function returnPathOnStart(request: NextRequest): string {
  return pagePath(request.nextUrl.searchParams.get("from"));
}

export function returnPathOnFinish(request: NextRequest): string {
  return pagePath(request.cookies.get(RETURN_COOKIE)?.value);
}

export function rememberReturn(request: NextRequest, response: NextResponse): NextResponse {
  const from= request.nextUrl.searchParams.get("from");
  if (from === FROM_ACCOUNT) response.cookies.set(RETURN_COOKIE, FROM_ACCOUNT, { ...COOKIE_OPTIONS, path: COOKIE_PATH, maxAge: 600 });
  else response.cookies.delete({ name: RETURN_COOKIE, path: COOKIE_PATH });
  return response;
}

export function forgetReturn(response: NextResponse): NextResponse {
  response.cookies.delete({ name: RETURN_COOKIE, path: COOKIE_PATH });
  return response;
}
