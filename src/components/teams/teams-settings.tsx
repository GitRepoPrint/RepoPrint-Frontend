"use client";

import { useCallback, useEffect, useState } from "react";
import { AccountPanel, AccountSection } from "@/components/account/account-panel";
import { ActionDialog } from "@/components/teams/action-dialog";
import { CreateTeam, TeamCard } from "@/components/teams/owned-team";
import type { Shareable } from "@/components/teams/share-dialog";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/api/errors";
import { listRepositories } from "@/lib/api/repositories";
import { acceptTransfer, createTeam, endTransfer, leaveTeam, listTeams, type Membership, type Teams, type TransferOffer } from "@/lib/api/teams";

type State= { status: "loading" } | { status: "failed"; message: string } | { status: "ready"; teams: Teams; repositories: Shareable[] };
type Open= { dialog: "leave"; team: Membership } | { dialog: "accept" | "decline"; team: TransferOffer };

export function TeamsSettings() {
  const { notify }= useToast();
  const [state, setState]= useState<State>({ status: "loading" });
  const [attempt, setAttempt]= useState(0);
  const [open, setOpen]= useState<Open | null>(null);
  const reload= useCallback(() => setAttempt((count) => count + 1), []);
  const close= () => setOpen(null);
  const done= (message: string) => { setOpen(null); notify(message); reload(); };

  useEffect(() => {
    let active= true;
    Promise.all([listTeams(), listRepositories()]).then(
      ([teams, repositories]) => { if (active) setState({ status: "ready", teams, repositories }); },
      (error) => { if (active) setState({ status: "failed", message: errorMessage(error, "Your teams did not load.") }); },
    );
    return () => { active= false; };
  }, [attempt]);

  if (state.status === "loading") return <AccountPanel title="Teams"><AccountSection title="Your teams"><p role="status">Loading your teams</p></AccountSection></AccountPanel>;
  if (state.status === "failed") {
    return (
      <AccountPanel title="Teams">
        <AccountSection title="Your teams">
          <p role="alert" className="account-error">{state.message}</p>
          <button type="button" className="button button-outline" onClick={reload}>Try again</button>
        </AccountSection>
      </AccountPanel>
    );
  }

  const { owned, memberships, offers }= state.teams;
  return (
    <div className="team-page">
      <AccountPanel title="Teams">
        <AccountSection title="Create a team">
          <p>Share analyses with people who do not need a GitHub account. Create the team, share a repository with it, then invite people and choose what each one sees.</p>
          <CreateTeam onCreate={async (name) => { const team= await createTeam(name); notify(`${team.name} created. Now share a repository with it.`); reload(); }} />
        </AccountSection>
      </AccountPanel>

      {!state.teams.saves_analyses && owned.length > 0 && (
        <p role="alert" className="team-warning"><strong>Members cannot open any analysis yet.</strong> This server is not saving analyses, because its history keys are not set. Ask whoever runs it to set them.</p>
      )}

      {offers.map((offer) => (
        <div key={offer.id} className="account-panel"><AccountSection title={`Ownership of ${offer.name}`}>
          <p>The owner wants you to take over this team. It has {offer.repositories} {offer.repositories === 1 ? "repository" : "repositories"}.</p>
          <div className="account-actions">
            <button type="button" className="button button-primary" onClick={() => setOpen({ dialog: "accept", team: offer })}>Accept ownership</button>
            <button type="button" className="button button-outline" onClick={() => setOpen({ dialog: "decline", team: offer })}>Decline</button>
          </div>
        </AccountSection></div>
      ))}

      {owned.map((team) => <TeamCard key={team.id} team={team} repositories={state.repositories} onChanged={reload} />)}

      {memberships.length > 0 && (
        <div className="account-panel"><AccountSection title="Teams you are in">
          <ul className="account-rows">
            {memberships.map((team) => (
              <li key={team.id} className="account-row">
                <strong>{team.name}</strong>
                <button type="button" className="button button-outline" onClick={() => setOpen({ dialog: "leave", team })}>Leave team</button>
              </li>
            ))}
          </ul>
        </AccountSection></div>
      )}

      {open?.dialog === "leave" && (
        <ActionDialog
          danger
          title={`Leave ${open.team.name}`}
          description="You lose access to the repositories of this team. To come back you need a new invite. The false positives you marked stay, without your name."
          confirm="Leave team"
          pending="Leaving"
          onClose={close}
          onConfirm={async () => { await leaveTeam(open.team.id); done(`You left ${open.team.name}.`); }}
        />
      )}
      {open?.dialog === "accept" && (
        <ActionDialog
          title={`Own ${open.team.name}`}
          description="You get a copy of its repositories, analyses, history and false positives, and you decide what members see. To scan a private repository you need access to it on GitHub."
          confirm="Accept ownership"
          pending="Copying the team"
          onClose={close}
          onConfirm={async () => { await acceptTransfer(open.team.id); done(`You now own ${open.team.name}.`); }}
        />
      )}
      {open?.dialog === "decline" && (
        <ActionDialog
          title={`Decline ${open.team.name}`}
          description="The team keeps its current owner and you stay a member."
          confirm="Decline ownership"
          pending="Declining"
          onClose={close}
          onConfirm={async () => { await endTransfer(open.team.id); done("Ownership declined."); }}
        />
      )}
    </div>
  );
}
