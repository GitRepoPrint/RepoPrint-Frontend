import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieJar= new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined),
    set: (name: string, value: string) => cookieJar.set(name, value),
    delete: (name: string) => cookieJar.delete(name),
  }),
}));

import { resetAdminToken } from "@/lib/auth/keycloak-admin";
import { SESSION_COOKIE } from "@/lib/auth/oidc";
import { encodeSession } from "@/lib/auth/session";
import { GET, POST } from "./route";

const REALM= "http://kc/realms/repoprint";
const ADMIN= "http://kc/admin/realms/repoprint";
const NEW_PASSWORD= "uma-password-nova";

type World= { password: string | null; tokenValid: boolean; policy: boolean; logout: number };

let world: World;
let calls: string[];

const reply= (status: number, body: unknown= {}) => new Response(status === 204 ? null : JSON.stringify(body), { status });

function keycloak(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url= String(input);
  const method= init?.method ?? "GET";
  calls.push(`${method} ${url.replace(REALM, "").replace(ADMIN, "admin")}`);
  if (url.endsWith("/token")) {
    const form= init?.body as URLSearchParams;
    if (form.get("grant_type") === "client_credentials") return Promise.resolve(reply(200, { access_token: "admin", expires_in: 60 }));
    if (form.get("username") !== "ana" || form.get("password") !== world.password) return Promise.resolve(reply(401));
    return Promise.resolve(reply(200, { access_token: "new-access", refresh_token: "new-refresh", expires_in: 300, refresh_expires_in: 1800 }));
  }
  if (url.endsWith("/userinfo")) return Promise.resolve(world.tokenValid ? reply(200, { sub: "sub-1", preferred_username: "ana" }) : reply(401));
  if (url === `${ADMIN}/users/sub-1/credentials`) return Promise.resolve(reply(200, world.password ? [{ type: "password" }] : []));
  if (url === `${ADMIN}/users/sub-1/reset-password`) {
    if (world.policy) return Promise.resolve(reply(400, { error: "invalidPasswordNotEmailMessage" }));
    world.password= JSON.parse(String(init?.body)).value;
    return Promise.resolve(reply(204));
  }
  if (url === `${ADMIN}/users/sub-1/logout`) return Promise.resolve(reply(world.logout));
  if (url.endsWith("/logout")) return Promise.resolve(reply(204));
  return Promise.resolve(reply(500));
}

function signIn(authTime?: number) {
  const payload= Buffer.from(JSON.stringify({ auth_time: authTime })).toString("base64url");
  const later= Date.now() + 240_000;
  cookieJar.set(SESSION_COOKIE, encodeSession({ accessToken: `h.${payload}.s`, refreshToken: "r", accessExpiresAt: later, refreshExpiresAt: later }));
}

const change= (body: unknown, origin= "http://app") => POST(new NextRequest("http://app/api/auth/password", {
  method: "POST",
  headers: { "Content-Type": "application/json", origin, "x-forwarded-for": crypto.randomUUID() },
  body: JSON.stringify(body),
}));
const secondsAgo= (seconds: number) => Math.floor(Date.now() / 1000) - seconds;
const reset= () => calls.some((call) => call.endsWith("/reset-password"));

beforeEach(() => {
  cookieJar.clear();
  resetAdminToken();
  calls= [];
  world= { password: "uma-password-antiga", tokenValid: true, policy: false, logout: 204 };
  vi.stubEnv("APP_URL", "http://app");
  vi.stubEnv("KEYCLOAK_URL", REALM);
  vi.stubEnv("KEYCLOAK_CLIENT_SECRET", "client-secret");
  vi.stubEnv("KEYCLOAK_ADMIN_CLIENT_SECRET", "admin-secret");
  vi.stubGlobal("fetch", vi.fn(keycloak));
  signIn();
});

describe("POST /api/auth/password", () => {
  it("changes the password, ends every session and keeps this device signed in", async () => {
    const response= await change({ current: "uma-password-antiga", password: NEW_PASSWORD });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ othersSignedOut: true, signedIn: true });
    expect(world.password).toBe(NEW_PASSWORD);
    expect(calls.indexOf("POST admin/users/sub-1/logout")).toBeGreaterThan(calls.indexOf("PUT admin/users/sub-1/reset-password"));
    expect(response.cookies.get(SESSION_COOKIE)?.value).toBeTruthy();
  });

  it.each(["errada-errada", ""])("refuses a wrong current password (%s)", async (current) => {
    const response= await change({ current, password: NEW_PASSWORD });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "wrong_password" });
    expect(reset()).toBe(false);
  });

  it("does not trust a session cookie that Keycloak rejects", async () => {
    world.tokenValid= false;

    expect((await change({ current: "uma-password-antiga", password: NEW_PASSWORD })).status).toBe(401);
    expect(reset()).toBe(false);
  });

  it("lets a GitHub-only account set a password right after signing in", async () => {
    world.password= null;
    signIn(secondsAgo(60));

    expect((await change({ password: NEW_PASSWORD })).status).toBe(200);
    expect(world.password).toBe(NEW_PASSWORD);
  });

  it.each([secondsAgo(301), undefined])("asks a GitHub-only account to sign in again when the login is not recent (%s)", async (authTime) => {
    world.password= null;
    signIn(authTime);

    const response= await change({ password: NEW_PASSWORD });

    expect(await response.json()).toEqual({ error: "login_required" });
    expect(reset()).toBe(false);
  });

  it("reports a password the realm does not accept", async () => {
    world.policy= true;

    const response= await change({ current: "uma-password-antiga", password: NEW_PASSWORD });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "password_policy" });
  });

  it("says so when the other sessions could not be ended", async () => {
    world.logout= 500;

    expect(await (await change({ current: "uma-password-antiga", password: NEW_PASSWORD })).json()).toMatchObject({ othersSignedOut: false });
  });

  it("refuses short passwords and requests from other sites", async () => {
    expect((await change({ current: "uma-password-antiga", password: "curta" })).status).toBe(400);
    expect((await change({ current: "uma-password-antiga", password: NEW_PASSWORD }, "http://evil")).status).toBe(403);
    expect(calls).toEqual([]);
  });

  it("needs a session", async () => {
    cookieJar.clear();

    expect((await change({ current: "x", password: NEW_PASSWORD })).status).toBe(401);
  });
});

describe("GET /api/auth/password", () => {
  it("tells whether there is a password and whether the login is recent", async () => {
    expect(await (await GET()).json()).toEqual({ hasPassword: true, recentLogin: false });
    world.password= null;
    signIn(secondsAgo(10));
    expect(await (await GET()).json()).toEqual({ hasPassword: false, recentLogin: true });
  });
});
