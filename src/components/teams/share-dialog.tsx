"use client";

import { useState } from "react";
import { ActionDialog, RightsCheckbox } from "@/components/teams/action-dialog";
import { NO_ACCESS, PermissionTable, type AccessMap } from "@/components/teams/permission-table";
import { Checkbox } from "@/components/ui/checkbox";
import { shareRepository, type OwnedTeam } from "@/lib/api/teams";

export type Shareable= { id: string; name: string; isPrivate: boolean };

type Props= { repositories: Shareable[]; teams: OwnedTeam[]; cancel?: string; onClose: () => void; onShared: (repository: string, teams: number) => void };

export function memberLabel(name: string | null): string {
  return name ?? "Unnamed member";
}

const listNames= (names: string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names);

export function ShareDialog({ repositories, teams, cancel, onClose, onShared }: Props) {
  const single= teams.length === 1;
  const [repositoryId, setRepositoryId]= useState(repositories[0].id);
  const [chosen, setChosen]= useState<string[]>([]);
  const [done, setDone]= useState<string[]>([]);
  const [access, setAccess]= useState<AccessMap>({});
  const [confirmed, setConfirmed]= useState(false);
  const repository= repositories.find(({ id }) => id === repositoryId) ?? repositories[0];
  const selected= single ? teams : teams.filter(({ id }) => chosen.includes(id));
  const empty= selected.filter(({ members }) => members.length === 0);

  async function share() {
    for (const team of selected.filter(({ id }) => !done.includes(id))) {
      await shareRepository(team.id, {
        repository_id: repository.id,
        confirmed,
        share_history: false,
        permissions: team.members.map(({ id }) => ({ member_id: id, ...(access[id] ?? NO_ACCESS) })),
      });
      setDone((current) => [...current, team.id]);
    }
    onShared(repository.name, selected.length);
  }

  return (
    <ActionDialog
      wide
      title={single ? `Share a repository with ${teams[0].name}` : `Share ${repository.name} with a team`}
      description="Members see the results of the last saved analysis. They cannot scan the repository or open its code."
      confirm="Share repository"
      pending="Sharing"
      cancel={cancel}
      disabled={selected.length === 0 || (repository.isPrivate && !confirmed)}
      onConfirm={share}
      onClose={onClose}
    >
      {single && (
        <label className="team-field">
          Repository
          <select value={repository.id} onChange={(event) => { setRepositoryId(event.target.value); setConfirmed(false); }}>
            {repositories.map(({ id, name, isPrivate }) => <option key={id} value={id}>{name}{isPrivate ? " (private)" : ""}</option>)}
          </select>
        </label>
      )}
      {teams.map((team) => {
        const open= selected.includes(team);
        return (
          <div key={team.id} className="team-choice">
            {!single && (
              <label className="team-check">
                <Checkbox checked={open} disabled={done.includes(team.id)} onCheckedChange={(value) => setChosen((current) => (value === true ? [...current, team.id] : current.filter((id) => id !== team.id)))} />
                <span>{team.name}</span>
              </label>
            )}
            {open && team.members.length > 0 && <PermissionTable subject="member" rows={team.members.map(({ id, name }) => ({ id, label: memberLabel(name) }))} value={access} onChange={setAccess} />}
          </div>
        );
      })}
      {empty.length > 0 && (
        <p className="team-next">
          <strong>Next step:</strong> invite people to {listNames(empty.map(({ name }) => name))}{single ? "" : " in Account, under Teams"}. You choose what each person sees in the invite.
        </p>
      )}
      {repository.isPrivate && <RightsCheckbox checked={confirmed} onChange={setConfirmed} />}
    </ActionDialog>
  );
}
