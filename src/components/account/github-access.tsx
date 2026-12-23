"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AccountSection } from "@/components/account/account-panel";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth/auth-provider";
import { githubResultMessage } from "@/lib/github-messages";

export type Installation= {
  installation_id: number;
  account_login: string;
  account_type: string;
  repository_selection: string;
  failing: boolean;
  own_account: boolean;
};

type AppState=
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; configured: boolean; installations: Installation[] };

type Removal= { title: string; description: ReactNode; confirm: string; path: string; done: string; reload?: boolean };

export function manageUrl(item: Installation): string | null {
  if (item.account_type === "Organization") {
    return `https://github.com/organizations/${encodeURIComponent(item.account_login)}/settings/installations/${item.installation_id}`;
  }
  return item.own_account ? `https://github.com/settings/installations/${item.installation_id}` : null;
}

function removalOf(item: Installation): Removal {
  const path= `/api/backend/github/app/installations/${item.installation_id}`;
  if (item.own_account) {
    return {
      title: `Uninstall from ${item.account_login}`,
      description: "This uninstalls the RepoPrint app from your GitHub account. Code analysis of your private repositories stops until you install it again.",
      confirm: "Uninstall app",
      path,
      done: "RepoPrint app uninstalled from GitHub.",
    };
  }
  const url= manageUrl(item);
  return {
    title: `Remove ${item.account_login}`,
    description: (
      <>
        This removes {item.account_login} from your RepoPrint account only. The app stays installed on GitHub, because uninstalling it affects everyone who uses it there.
        {url && <> To uninstall it for everyone, <a href={url} target="_blank" rel="noreferrer">open its settings on GitHub</a>.</>}
      </>
    ),
    confirm: "Remove from RepoPrint",
    path,
    done: `${item.account_login} removed from RepoPrint.`,
  };
}

async function loadApp(): Promise<AppState> {
  try {
    const response= await fetch("/api/backend/github/app/status");
    if (!response.ok) return { status: "failed" };
    return { status: "ready", ...((await response.json()) as { configured: boolean; installations: Installation[] }) };
  } catch {
    return { status: "failed" };
  }
}

function RemovalDialog({ removal, onClose, onRemoved }: { removal: Removal; onClose: () => void; onRemoved: () => void }) {
  const [submitting, setSubmitting]= useState(false);
  const [error, setError]= useState<string>();

  async function confirm() {
    setSubmitting(true);
    setError(undefined);
    const response= await fetch(removal.path, { method: "DELETE" }).catch(() => null);
    if (response?.ok) { onRemoved(); return; }
    setError("GitHub access was not removed. Try again.");
    setSubmitting(false);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent closeDisabled={submitting}>
        <DialogTitle>{removal.title}</DialogTitle>
        <DialogDescription>{removal.description}</DialogDescription>
        {error && <p role="alert" className="modal-error">{error}</p>}
        <div className="associate-actions">
          <button type="button" className="button button-outline" onClick={onClose} disabled={submitting}>Cancel</button>
          <button type="button" className="button button-danger" onClick={confirm} disabled={submitting}>{submitting ? "Removing" : removal.confirm}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function InstallationRow({ item, onRemove }: { item: Installation; onRemove: (removal: Removal) => void }) {
  const url= manageUrl(item);
  return (
    <li className="account-row">
      <div>
        <strong>{item.account_login}</strong>
        <p>{item.account_type === "Organization" ? "Organization" : "Personal account"}, {item.repository_selection === "all" ? "all repositories" : "selected repositories"}</p>
        {item.failing && <p className="account-error">GitHub no longer finds this installation. Install the app again to keep analyzing its code.</p>}
      </div>
      <div className="account-actions">
        {url && <a className="button button-outline" href={url} target="_blank" rel="noreferrer">Change repositories</a>}
        <button type="button" className="button button-outline" onClick={() => onRemove(removalOf(item))}>{item.own_account ? "Uninstall" : "Remove"}</button>
      </div>
    </li>
  );
}

export function GithubAccess({ githubStatus, githubAppStatus }: { githubStatus?: string; githubAppStatus?: string }) {
  const { user, ready }= useAuth();
  const { notify }= useToast();
  const [app, setApp]= useState<AppState>({ status: "loading" });
  const [attempt, setAttempt]= useState(0);
  const [removal, setRemoval]= useState<Removal | null>(null);
  const closeRemoval= useCallback(() => setRemoval(null), []);
  const login= user?.githubLogin ?? null;

  useEffect(() => {
    const message= githubResultMessage(githubStatus, githubAppStatus);
    if (!message) return;
    notify(message);
    window.history.replaceState(null, "", "/account/github");
  }, [githubStatus, githubAppStatus, notify]);

  useEffect(() => {
    let active= true;
    loadApp().then((next) => { if (active) setApp(next); });
    return () => { active= false; };
  }, [attempt]);

  function reloadApp() {
    setApp({ status: "loading" });
    setAttempt((count) => count + 1);
  }

  function removed({ done, reload }: Removal) {
    if (reload) { window.location.reload(); return; }
    setRemoval(null);
    notify(done);
    reloadApp();
  }

  return (
    <>
      <AccountSection title="GitHub account">
        <p>Lets RepoPrint confirm which private repositories you can open and read their Git statistics. How you sign in does not change if you disconnect it.</p>
        {!ready && <p role="status">Loading your GitHub account</p>}
        {ready && !user && <p role="alert" className="account-error">Your GitHub account did not load. Reload the page to try again.</p>}
        {user && !login && <a className="button button-primary" href="/api/github/connect?from=account">Connect GitHub</a>}
        {login && (
          <div className="account-row">
            <strong>{login}</strong>
            <div className="account-actions">
              <a className="button button-outline" href="/api/github/connect?from=account&change=1">Change account</a>
              <button
                type="button"
                className="button button-outline"
                onClick={() => setRemoval({
                  title: `Disconnect ${login}`,
                  description: "RepoPrint loses access to your private repositories and GitHub revokes our token. Your saved analyses stay.",
                  confirm: "Disconnect GitHub",
                  path: "/api/backend/github/connection",
                  done: "GitHub disconnected.",
                  reload: true,
                })}
              >
                Disconnect
              </button>
            </div>
          </div>
        )}
      </AccountSection>

      <AccountSection title="RepoPrint app">
        <p>Lets RepoPrint read the code of the private repositories you choose, to build the data flow diagram and find threats.</p>
        {app.status === "loading" && <p role="status">Loading where the app is installed</p>}
        {app.status === "failed" && (
          <div role="alert">
            <p className="account-error">The list of installations did not load.</p>
            <button type="button" className="button button-outline" onClick={reloadApp}>Try again</button>
          </div>
        )}
        {app.status === "ready" && !app.configured && <p>The RepoPrint app is not set up on this server yet.</p>}
        {app.status === "ready" && app.configured && (
          <>
            {app.installations.length > 0
              ? <ul className="account-rows">{app.installations.map((item) => <InstallationRow key={item.installation_id} item={item} onRemove={setRemoval} />)}</ul>
              : <p>{login ? `The app is not installed on ${login}.` : "No installation is linked to your RepoPrint account yet."}</p>}
            <a className="button button-outline" href="/api/github/app/install?from=account">{app.installations.length > 0 ? "Install on another account" : "Install the RepoPrint app"}</a>
          </>
        )}
      </AccountSection>

      {removal && <RemovalDialog removal={removal} onClose={closeRemoval} onRemoved={() => removed(removal)} />}
    </>
  );
}
