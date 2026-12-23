"use client";

import { useCallback, useEffect, useState } from "react";
import { AccountSection } from "@/components/account/account-panel";
import { PasswordForm } from "@/components/account/password-form";
import { useAuth } from "@/lib/auth/auth-provider";

type PasswordState=
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; hasPassword: boolean; recentLogin: boolean };

async function loadPasswordState(): Promise<PasswordState> {
  try {
    const response= await fetch("/api/auth/password");
    if (!response.ok) return { status: "failed" };
    return { status: "ready", ...((await response.json()) as { hasPassword: boolean; recentLogin: boolean }) };
  } catch {
    return { status: "failed" };
  }
}

export function SecuritySettings() {
  const { user, ready }= useAuth();
  const [state, setState]= useState<PasswordState>({ status: "loading" });
  const [attempt, setAttempt]= useState(0);

  useEffect(() => {
    let active= true;
    loadPasswordState().then((next) => { if (active) setState(next); });
    return () => { active= false; };
  }, [attempt]);

  const retry= useCallback(() => {
    setState({ status: "loading" });
    setAttempt((count) => count + 1);
  }, []);

  return (
    <>
      <AccountSection title="Email">
        <p>You sign in and receive messages at this address. It cannot be changed here.</p>
        <p className="account-value">{user?.email ?? (ready ? "Not available" : "Loading your email")}</p>
      </AccountSection>
      <AccountSection title="Password">
        {state.status === "loading" && <p role="status">Checking your sign-in options</p>}
        {state.status === "failed" && (
          <div role="alert">
            <p className="account-error">Your sign-in options did not load.</p>
            <button type="button" className="button button-outline" onClick={retry}>Try again</button>
          </div>
        )}
        {state.status === "ready" && (state.hasPassword || state.recentLogin) && (
          <PasswordForm hasPassword={state.hasPassword} onChanged={() => setState({ ...state, hasPassword: true })} />
        )}
        {state.status === "ready" && !state.hasPassword && !state.recentLogin && (
          <>
            <p>You sign in with GitHub and have no password. To set one, sign in with GitHub again so we know it is you.</p>
            <a className="button button-outline" href="/api/auth/github?again=1&next=/account/security">Sign in with GitHub again</a>
          </>
        )}
      </AccountSection>
    </>
  );
}
