"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/lib/auth/auth-provider";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { acceptInvite, previewInvite } from "@/lib/api/teams";
import { formatSavedAt } from "@/lib/history-format";
import { forgetInvite, resumeInviteAfterLogin, takeInviteToken } from "@/lib/pending-invite";

type State=
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "closed"; message: string }
  | { status: "ready"; token: string; team: string; expiresAt: string }
  | { status: "joined"; team: string };

const NO_LINK= "This page needs an invite link. Open the link that the team owner sent you.";

async function open(authenticated: boolean): Promise<State> {
  const token= takeInviteToken();
  if (!token) return { status: "closed", message: NO_LINK };
  if (!authenticated) return { status: "signed-out" };
  try {
    const { team, expires_at: expiresAt }= await previewInvite(token);
    return { status: "ready", token, team, expiresAt };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 409)) forgetInvite();
    return { status: "closed", message: errorMessage(error, "The invite did not open. Please try again.") };
  }
}

export function InviteView() {
  const { ready, authenticated }= useAuth();
  const [state, setState]= useState<State>({ status: "loading" });
  const [pin, setPin]= useState("");
  const [error, setError]= useState<string>();
  const [submitting, setSubmitting]= useState(false);

  useEffect(() => {
    if (!ready) return;
    let active= true;
    open(authenticated).then((next) => { if (active) setState(next); });
    return () => { active= false; };
  }, [ready, authenticated]);

  useEffect(() => {
    const reload= () => window.location.reload();
    window.addEventListener("hashchange", reload);
    return () => window.removeEventListener("hashchange", reload);
  }, []);

  async function join(event: FormEvent) {
    event.preventDefault();
    if (state.status !== "ready") return;
    if (!/^\d{6}$/.test(pin)) { setError("Enter the 6 digits of the PIN."); return; }
    setSubmitting(true);
    setError(undefined);
    try {
      const team= await acceptInvite(state.token, pin);
      forgetInvite();
      setState({ status: "joined", team: team.name });
    } catch (failure) {
      const message= errorMessage(failure, "You did not join the team. Please try again.");
      if (failure instanceof ApiError && (failure.status === 404 || failure.status === 409)) {
        forgetInvite();
        setState({ status: "closed", message });
      } else setError(message);
      setPin("");
    }
    setSubmitting(false);
  }

  return (
    <main className="invite-main" aria-busy={state.status === "loading"}>
      <div className="account-panel">
        <h1 className="account-panel-title">Team invite</h1>
        <div className="account-section">
          {state.status === "loading" && <p role="status">Opening your invite</p>}
          {state.status === "closed" && (
            <>
              <p role="alert">{state.message}</p>
              <Link href={authenticated ? "/repositories" : "/"} className="button button-outline">{authenticated ? "Go to repositories" : "Go to RepoPrint"}</Link>
            </>
          )}
          {state.status === "signed-out" && (
            <>
              <p>Sign in or create an account to join the team. You come back to this invite afterwards. You do not need GitHub.</p>
              <div className="account-actions">
                <Link href="/login?next=/invite" className="button button-primary" onClick={resumeInviteAfterLogin}>Sign in</Link>
                <Link href="/signup?next=/invite" className="button button-outline" onClick={resumeInviteAfterLogin}>Create an account</Link>
              </div>
            </>
          )}
          {state.status === "ready" && (
            <form onSubmit={join} noValidate>
              <h2>Join {state.team}</h2>
              <p>Enter the PIN that the team owner sent you. The invite works until {formatSavedAt(state.expiresAt)}.</p>
              <label className="team-field">
                PIN
                <input value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" aria-invalid={Boolean(error)} aria-describedby={error ? "pin-error" : undefined} />
              </label>
              {error && <p id="pin-error" role="alert" className="account-error">{error}</p>}
              <button type="submit" className="button button-primary" disabled={submitting}>{submitting ? "Joining" : "Join team"}</button>
            </form>
          )}
          {state.status === "joined" && (
            <>
              <h2>You joined {state.team}</h2>
              <p>The repositories shared with you are on your repositories page.</p>
              <Link href="/repositories" className="button button-primary">Go to repositories</Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
