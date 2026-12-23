import { authConfig } from "./oidc";

type Fetcher= typeof fetch;

export type CreateUserError= "username_taken" | "email_taken" | "password_policy" | "unavailable";
export type CreateUserResult= { ok: true } | { ok: false; error: CreateUserError };

type NewUser= { username: string; email: string; password: string };

const TOKEN_MARGIN_MS= 10_000;

let cached: { token: string; expiresAt: number } | null= null;

export function resetAdminToken() {
  cached= null;
}

async function adminToken(fetcher: Fetcher): Promise<string | null> {
  if (cached && cached.expiresAt - TOKEN_MARGIN_MS > Date.now()) return cached.token;
  const { realmUrl, adminClientId, adminClientSecret }= authConfig();
  try {
    const response= await fetcher(`${realmUrl}/protocol/openid-connect/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: adminClientId,
        client_secret: adminClientSecret,
      }),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data= (await response.json()) as { access_token: string; expires_in: number };
    cached= { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
    return cached.token;
  } catch {
    return null;
  }
}

async function adminRequest(method: string, path: string, body: unknown, fetcher: Fetcher): Promise<Response | null> {
  const { adminUrl }= authConfig();
  const send= (token: string) =>
    fetcher(`${adminUrl}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  try {
    let token= await adminToken(fetcher);
    if (!token) return null;
    const response= await send(token);
    if (response.status !== 401) return response;
    resetAdminToken();
    token= await adminToken(fetcher);
    return token ? await send(token) : null;
  } catch {
    return null;
  }
}

async function mapFailure(response: Response): Promise<CreateUserError> {
  const detail= (await response.json().catch(() => ({}))) as { errorMessage?: string; error?: string };
  const message= (detail.errorMessage ?? "").toLowerCase();
  if (response.status === 409 && message.includes("username")) return "username_taken";
  if (response.status === 409 && message.includes("email")) return "email_taken";
  if (response.status === 400 && detail.error?.startsWith("invalidPassword")) return "password_policy";
  return "unavailable";
}

export async function createUser(user: NewUser, fetcher: Fetcher= fetch): Promise<CreateUserResult> {
  const response= await adminRequest("POST", "/users", {
    username: user.username,
    email: user.email,
    enabled: true,
    credentials: [{ type: "password", value: user.password, temporary: false }],
  }, fetcher);
  if (response?.status === 201) return { ok: true };
  return { ok: false, error: response ? await mapFailure(response) : "unavailable" };
}

const userPath= (sub: string) => `/users/${encodeURIComponent(sub)}`;

export async function hasPassword(sub: string, fetcher: Fetcher= fetch): Promise<boolean | null> {
  const response= await adminRequest("GET", `${userPath(sub)}/credentials`, undefined, fetcher);
  if (!response?.ok) return null;
  const credentials= (await response.json()) as { type: string }[];
  return credentials.some((credential) => credential.type === "password");
}

export type ResetPasswordResult= "changed" | "password_policy" | "unavailable";

export async function resetPassword(sub: string, password: string, fetcher: Fetcher= fetch): Promise<ResetPasswordResult> {
  const body= { type: "password", value: password, temporary: false };
  const response= await adminRequest("PUT", `${userPath(sub)}/reset-password`, body, fetcher);
  if (response?.ok) return "changed";
  return response && (await mapFailure(response)) === "password_policy" ? "password_policy" : "unavailable";
}

export async function endAllSessions(sub: string, fetcher: Fetcher= fetch): Promise<boolean> {
  const response= await adminRequest("POST", `${userPath(sub)}/logout`, undefined, fetcher);
  return Boolean(response?.ok);
}
