type TokenClaims= { preferred_username?: string; auth_time?: number };

export function tokenClaims(accessToken: string): TokenClaims {
  try {
    const value= JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString());
    return value && typeof value === "object" ? (value as TokenClaims) : {};
  } catch {
    return {};
  }
}
