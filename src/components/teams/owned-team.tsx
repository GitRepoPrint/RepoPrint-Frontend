"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import { ActionDialog, RightsCheckbox } from "@/components/teams/action-dialog";
import { InviteDialog } from "@/components/teams/invite-dialog";
import { NO_ACCESS, PermissionTable, type AccessMap } from "@/components/teams/permission-table";
import { memberLabel, ShareDialog, type Shareable } from "@/components/teams/share-dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/api/errors";
import {
  cancelInvite, changeHistorySharing, changePermissions, deleteTeam, endTransfer, offerTransfer, removeMember, renameTeam, unshareRepository,
  type OwnedTeam, type TeamMember, type TeamRepository,
} from "@/lib/api/teams";
import { formatSavedAt } from "@/lib/history-format";

type Open=
  | { dialog: "invite" | "share" | "delete" | "rename" }
  | { dialog: "access" | "remove-member" | "transfer"; member: TeamMember }
  | { dialog: "unshare" | "share-again"; repository: TeamRepository };

type Props= { team: OwnedTeam; repositories: Shareable[]; onChanged: () => void };
type DialogProps= { team: OwnedTeam; onClose: () => void; onDone: (message: string) => void };

const counted= (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function accessSummary(team: OwnedTeam, memberId: string): string {
  const open= team.repositories.filter(({ permissions }) => permissions.some((grant) => grant.member_id === memberId && (grant.git_stats || grant.threats))).length;
  return `Can open ${open} of ${counted(team.repositories.length, "repository", "repositories")}`;
}

function AccessDialog({ team, member, onClose, onDone }: DialogProps & { member: TeamMember }) {
  const [access, setAccess]= useState<AccessMap>(() => Object.fromEntries(team.repositories.map((repository) => {
    const grant= repository.permissions.find(({ member_id }) => member_id === member.id);
    return [repository.id, grant ? { git_stats: grant.git_stats, threats: grant.threats } : NO_ACCESS];
  })));
  const name= memberLabel(member.name);
  return (
    <ActionDialog
      wide
      title={`What ${name} can see`}
      description="Tick what this person can open. What you leave empty appears locked. Changes apply the next time they open a page."
      confirm="Save access"
      pending="Saving"
      onClose={onClose}
      onConfirm={async () => {
        await changePermissions(team.id, member.id, team.repositories.map(({ id }) => ({ repository_id: id, ...access[id] })));
        onDone(`Access of ${name} saved.`);
      }}
    >
      <PermissionTable subject="repository" rows={team.repositories.map(({ id, name: label }) => ({ id, label }))} value={access} onChange={setAccess} />
    </ActionDialog>
  );
}

function TransferDialog({ team, member, onClose, onDone }: DialogProps & { member: TeamMember }) {
  const [confirmed, setConfirmed]= useState(false);
  const name= memberLabel(member.name);
  const hasPrivate= team.repositories.some(({ is_private }) => is_private);
  return (
    <ActionDialog
      title={`Make ${name} the owner`}
      description={`${name} has to accept. Then ${name} gets a copy of the team's repositories, analyses, history and false positives. You keep your own copy and stay in the team as a member without access to its repositories.`}
      confirm="Offer ownership"
      pending="Sending offer"
      disabled={hasPrivate && !confirmed}
      onClose={onClose}
      onConfirm={async () => {
        await offerTransfer(team.id, member.id, confirmed);
        onDone(`${name} can now accept the team in Account, under Teams.`);
      }}
    >
      {hasPrivate && <RightsCheckbox checked={confirmed} onChange={setConfirmed} label="I am allowed to share the analyses of the private repositories in this team." />}
    </ActionDialog>
  );
}

function RenameDialog({ team, onClose, onDone }: DialogProps) {
  const [name, setName]= useState(team.name);
  return (
    <ActionDialog
      title={`Rename ${team.name}`}
      description="Members see the new name."
      confirm="Save name"
      pending="Saving"
      disabled={!name.trim()}
      onClose={onClose}
      onConfirm={async () => { await renameTeam(team.id, name); onDone("Team renamed."); }}
    >
      <label className="team-field">Team name<input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} /></label>
    </ActionDialog>
  );
}

export function TeamCard({ team, repositories, onChanged }: Props) {
  const { notify }= useToast();
  const [open, setOpen]= useState<Open | null>(null);
  const titleId= useId();
  const hasRepositories= team.repositories.length > 0;
  const close= () => setOpen(null);
  const done= (message: string) => { setOpen(null); notify(message); onChanged(); };
  const available= repositories.filter(({ id }) => !team.repositories.some((repository) => repository.id === id));
  const offeredTo= team.members.find(({ id }) => id === team.transfer_to);

  async function now(action: Promise<void>, message: string) {
    try {
      await action;
      notify(message);
    } catch (error) {
      notify(errorMessage(error, "RepoPrint could not do this. Please try again."));
    }
    onChanged();
  }

  return (
    <article className="account-panel team-card" aria-labelledby={titleId}>
      <header className="team-card-head">
        <div>
          <h3 id={titleId}>{team.name}</h3>
          <p>{counted(team.repositories.length, "repository", "repositories")}, {counted(team.members.length, "member", "members")}</p>
        </div>
        <div className="account-actions">
          <button type="button" className="button button-outline" onClick={() => setOpen({ dialog: "rename" })}>Rename</button>
          <button type="button" className="button button-outline" onClick={() => setOpen({ dialog: "delete" })}>Delete team</button>
        </div>
      </header>

      {offeredTo && (
        <div className="account-row team-offer">
          <p>You offered this team to {memberLabel(offeredTo.name)}. Nothing changes until they accept.</p>
          <button type="button" className="button button-outline" onClick={() => now(endTransfer(team.id), "Offer cancelled.")}>Cancel offer</button>
        </div>
      )}

      <section className="team-part">
        <div className="team-part-head">
          <h4>Repositories</h4>
          <button type="button" className={`button ${hasRepositories || available.length === 0 ? "button-outline" : "button-primary"}`} onClick={() => setOpen({ dialog: "share" })} disabled={available.length === 0}>Share repository</button>
        </div>
      {team.repositories.length === 0 ? <p>{available.length === 0 ? <>Start here. You have no repository to share yet: <Link href="/repositories">associate one in Repositories</Link> and open it once.</> : "Start here. Share one of your repositories, then invite people to see its analysis."}</p> : (
        <ul className="account-rows">
          {team.repositories.map((repository) => (
            <li key={repository.id} className="account-row">
              <div>
                <strong>{repository.name}</strong>
                <p>{repository.is_private ? "Private" : "Public"}</p>
                {repository.stopped && <p className="account-error">Sharing stopped because GitHub no longer gives you access to this repository.</p>}
              </div>
              <div className="account-actions">
                {repository.stopped
                  ? <button type="button" className="button button-outline" onClick={() => setOpen({ dialog: "share-again", repository })}>Share again</button>
                  : (
                    <label className="team-switch">
                      <Switch checked={repository.share_history} aria-label={`Share earlier analyses of ${repository.name}`} onCheckedChange={(shared) => now(changeHistorySharing(team.id, repository.id, shared), shared ? "Members can open earlier analyses." : "Members see only the last analysis.")} />
                      <span>Share history</span>
                    </label>
                  )}
                <button type="button" className="button button-outline" onClick={() => setOpen({ dialog: "unshare", repository })}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      </section>

      <section className="team-part">
        <div className="team-part-head">
          <h4>Members</h4>
          <button type="button" className={`button ${hasRepositories && team.members.length === 0 ? "button-primary" : "button-outline"}`} onClick={() => setOpen({ dialog: "invite" })} disabled={!hasRepositories}>Invite member</button>
        </div>
      {team.members.length === 0 ? <p>{hasRepositories ? "Nobody is here yet. Create an invite, choose what the person sees, then send them the link and the PIN." : "You can invite people after sharing a repository."}</p> : (
        <ul className="account-rows">
          {team.members.map((member) => (
            <li key={member.id} className="account-row">
              <div><strong>{memberLabel(member.name)}</strong><p>{accessSummary(team, member.id)}</p></div>
              <div className="account-actions">
                <button type="button" className="button button-outline" disabled={team.repositories.length === 0} onClick={() => setOpen({ dialog: "access", member })}>Change access</button>
                <button type="button" className="button button-outline" disabled={Boolean(offeredTo)} onClick={() => setOpen({ dialog: "transfer", member })}>Make owner</button>
                <button type="button" className="button button-outline" onClick={() => setOpen({ dialog: "remove-member", member })}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {team.invites.length > 0 && (
        <>
          <h5>Open invites</h5>
          <ul className="account-rows">
            {team.invites.map((invite) => (
              <li key={invite.id} className="account-row">
                <p>Expires on {formatSavedAt(invite.expires_at)}</p>
                <button type="button" className="button button-outline" onClick={() => now(cancelInvite(team.id, invite.id), "Invite cancelled.")}>Cancel invite</button>
              </li>
            ))}
          </ul>
        </>
      )}
      </section>

      {open?.dialog === "invite" && <InviteDialog team={team} onClose={close} onCreated={onChanged} />}
      {open?.dialog === "share" && available.length > 0 && <ShareDialog repositories={available} teams={[team]} onClose={close} onShared={(name) => done(`${name} shared with ${team.name}.`)} />}
      {open?.dialog === "share-again" && <ShareAgainDialog team={team} repository={open.repository} onClose={close} onDone={done} />}
      {open?.dialog === "rename" && <RenameDialog team={team} onClose={close} onDone={done} />}
      {open?.dialog === "access" && <AccessDialog team={team} member={open.member} onClose={close} onDone={done} />}
      {open?.dialog === "transfer" && <TransferDialog team={team} member={open.member} onClose={close} onDone={done} />}
      {open?.dialog === "remove-member" && (
        <ActionDialog
          danger
          title={`Remove ${memberLabel(open.member.name)}`}
          description="This person loses access to the team's repositories right away. The false positives they marked stay, without their name."
          confirm="Remove member"
          pending="Removing"
          onClose={close}
          onConfirm={async () => { await removeMember(team.id, open.member.id); done("Member removed."); }}
        />
      )}
      {open?.dialog === "unshare" && (
        <ActionDialog
          danger
          title={`Remove ${open.repository.name} from ${team.name}`}
          description="Members stop seeing it. The repository, its analyses and its history stay in your account."
          confirm="Remove repository"
          pending="Removing"
          onClose={close}
          onConfirm={async () => { await unshareRepository(team.id, open.repository.id); done(`${open.repository.name} is no longer shared with ${team.name}.`); }}
        />
      )}
      {open?.dialog === "delete" && (
        <ActionDialog
          danger
          title={`Delete ${team.name}`}
          description="Every member loses access. Your repositories, analyses and history stay in your account. You cannot undo it."
          confirm="Delete team"
          pending="Deleting"
          onClose={close}
          onConfirm={async () => { await deleteTeam(team.id); done(`${team.name} deleted.`); }}
        />
      )}
    </article>
  );
}

function ShareAgainDialog({ team, repository, onClose, onDone }: DialogProps & { repository: TeamRepository }) {
  return (
    <ShareDialog
      repositories={[{ id: repository.id, name: repository.name, isPrivate: repository.is_private }]}
      teams={[team]}
      onClose={onClose}
      onShared={(name) => onDone(`${name} shared with ${team.name} again.`)}
    />
  );
}

export function CreateTeam({ onCreate }: { onCreate: (name: string) => Promise<void> }) {
  const [name, setName]= useState("");
  const [submitting, setSubmitting]= useState(false);
  const [error, setError]= useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) { setError("Enter a name for the team."); return; }
    setSubmitting(true);
    setError(undefined);
    try {
      await onCreate(name);
      setName("");
    } catch (failure) {
      setError(errorMessage(failure, "The team was not created. Please try again."));
    }
    setSubmitting(false);
  }

  return (
    <form className="team-create" onSubmit={submit} noValidate>
      <label className="team-field">Team name<input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? "team-name-error" : undefined} /></label>
      <button type="submit" className="button button-primary" disabled={submitting}>{submitting ? "Creating team" : "Create team"}</button>
      {error && <p id="team-name-error" role="alert" className="account-error">{error}</p>}
    </form>
  );
}
