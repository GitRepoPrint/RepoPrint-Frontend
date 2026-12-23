const TOKEN_KEY= "repoprint-invite";
const LOGIN_KEY= "repoprint-invite-login";

export const inviteTokenOf= (hash: string) => (/^#[\w-]{20,100}$/.test(hash) ? hash.slice(1) : null);

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function takeInviteToken(): string | null {
  const fromLink= inviteTokenOf(window.location.hash);
  if (fromLink) {
    storage()?.setItem(TOKEN_KEY, fromLink);
    window.history.replaceState(null, "", "/invite");
  }
  storage()?.removeItem(LOGIN_KEY);
  return fromLink ?? storage()?.getItem(TOKEN_KEY) ?? null;
}

export function forgetInvite(): void {
  storage()?.removeItem(TOKEN_KEY);
}

export function resumeInviteAfterLogin(): void {
  storage()?.setItem(LOGIN_KEY, "1");
}

export function inviteWaitsForLogin(): boolean {
  return storage()?.getItem(LOGIN_KEY) === "1" && storage()?.getItem(TOKEN_KEY) !== null;
}
