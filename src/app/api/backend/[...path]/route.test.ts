import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const session= vi.hoisted(() => ({ activeSession: vi.fn(), clearSession: vi.fn() }));
const backend= vi.hoisted(() => ({ backendFetch: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);
vi.mock("@/lib/auth/backend", () => backend);

import { DELETE, GET, POST } from "./route";

const call= (handler: typeof GET, request: NextRequest, path: string[]) => handler(request, { params: Promise.resolve({ path }) });
const request= (url: string, init?: ConstructorParameters<typeof NextRequest>[1]) => new NextRequest(`http://app.test${url}`, init);

beforeEach(() => {
  vi.clearAllMocks();
  session.activeSession.mockResolvedValue({ status: "active", accessToken: "token-1" });
  backend.backendFetch.mockResolvedValue(new Response("[]", { status: 200, headers: { "content-type": "application/json" } }));
});

describe("the authenticated backend proxy", () => {
  it("refuses anyone without a session, without calling the backend", async () => {
    session.activeSession.mockResolvedValue({ status: "none" });

    const response= await call(GET, request("/api/backend/repositories"), ["repositories"]);

    expect(response.status).toBe(401);
    expect(backend.backendFetch).not.toHaveBeenCalled();
  });

  it("forwards a GET with its query string and the session's token", async () => {
    await call(GET, request("/api/backend/repositories/r1/history/snapshots?kind=git"), ["repositories", "r1", "history", "snapshots"]);

    const [target, token, init]= backend.backendFetch.mock.calls[0];
    expect(target).toBe("/repositories/r1/history/snapshots?kind=git");
    expect(token).toBe("token-1");
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
  });

  it("forwards a POST with its JSON body and content type", async () => {
    const body= JSON.stringify({ kinds: ["dfd"] });

    await call(POST, request("/api/backend/repositories/r1/history/snapshots", { method: "POST", body, headers: { "content-type": "application/json", cookie: "rp_session=secret" } }), ["repositories", "r1", "history", "snapshots"]);

    const init= backend.backendFetch.mock.calls[0][2];
    expect(init.method).toBe("POST");
    expect(new TextDecoder().decode(init.body)).toBe(body);
    expect(init.headers.get("content-type")).toBe("application/json");
    expect(init.headers.get("cookie")).toBeNull();
  });

  it("encodes each path segment so it cannot change where the request goes", async () => {
    await call(GET, request("/api/backend/x"), ["repositories", "../me", "a b"]);

    expect(backend.backendFetch.mock.calls[0][0]).toBe("/repositories/..%2Fme/a%20b");
  });

  it("passes an empty 204 answer through as it is", async () => {
    backend.backendFetch.mockResolvedValue(new Response(null, { status: 204 }));

    const response= await call(DELETE, request("/api/backend/repositories/r1/history/snapshots/s1", { method: "DELETE" }), ["repositories", "r1", "history", "snapshots", "s1"]);

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
  });

  it("passes the backend's status and body through", async () => {
    backend.backendFetch.mockResolvedValue(new Response(JSON.stringify({ detail: "Limite" }), { status: 409, headers: { "content-type": "application/json" } }));

    const response= await call(POST, request("/api/backend/x", { method: "POST", body: "{}" }), ["x"]);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ detail: "Limite" });
  });

  it("keeps the backend's no-store and retry-after headers, so private content is not cached and the wait is known", async () => {
    backend.backendFetch.mockResolvedValue(new Response("{}", { status: 429, headers: { "content-type": "application/json", "cache-control": "no-store", "retry-after": "12" } }));

    const response= await call(GET, request("/api/backend/x"), ["x"]);

    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("12");
  });

  it("does not invent those headers when the backend does not send them", async () => {
    const response= await call(GET, request("/api/backend/x"), ["x"]);

    expect(response.headers.get("retry-after")).toBeNull();
  });

  it("does not leak the backend's cookies or other headers", async () => {
    backend.backendFetch.mockResolvedValue(new Response("{}", { status: 200, headers: { "content-type": "application/json", "set-cookie": "a=b", "x-internal": "1" } }));

    const response= await call(GET, request("/api/backend/x"), ["x"]);

    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("x-internal")).toBeNull();
  });

  it("ends the session when the backend says the token is no longer valid", async () => {
    backend.backendFetch.mockResolvedValue(new Response("{}", { status: 401 }));

    const response= await call(GET, request("/api/backend/x"), ["x"]);

    expect(response.status).toBe(401);
    expect(session.clearSession).toHaveBeenCalledOnce();
  });

  it("answers 502 when the backend cannot be reached", async () => {
    backend.backendFetch.mockRejectedValue(new TypeError("fetch failed"));

    const response= await call(GET, request("/api/backend/x"), ["x"]);

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ detail: "Backend indisponível" });
  });
});
