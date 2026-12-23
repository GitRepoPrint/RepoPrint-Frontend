"use client";

import { useState } from "react";
import { ActionDialog } from "@/components/teams/action-dialog";
import { NO_ACCESS, PermissionTable, type AccessMap } from "@/components/teams/permission-table";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { createInvite, type CreatedInvite, type OwnedTeam } from "@/lib/api/teams";
import { formatSavedAt } from "@/lib/history-format";

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied]= useState<"yes" | "failed">();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }
  return (
    <div className="team-copy">
      <label className="team-field">{label}<input readOnly value={value} onFocus={(event) => event.target.select()} /></label>
      <button type="button" className="button button-outline" onClick={copy}>{copied === "yes" ? "Copied" : `Copy ${label === "PIN" ? "PIN" : "link"}`}</button>
      {copied === "failed" && <p role="alert">The browser blocked copying. Select the text and copy it.</p>}
    </div>
  );
}

export function InviteDialog({ team, onClose, onCreated }: { team: OwnedTeam; onClose: () => void; onCreated: () => void }) {
  const [access, setAccess]= useState<AccessMap>({});
  const [invite, setInvite]= useState<CreatedInvite | null>(null);

  if (invite) {
    return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="team-dialog team-dialog-wide">
          <DialogTitle>Invite ready</DialogTitle>
          <DialogDescription>Send the link and the PIN by different channels, for example the link by email and the PIN by phone. You cannot see them again after closing.</DialogDescription>
          <CopyField label="Invite link" value={`${window.location.origin}/invite#${invite.token}`} />
          <CopyField label="PIN" value={invite.pin} />
          <p>Works for one person until {formatSavedAt(invite.expires_at)}. It stops working after 3 wrong PINs.</p>
          <div className="associate-actions"><button type="button" className="button button-primary" onClick={onClose}>Done</button></div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <ActionDialog
      wide
      title={`Invite someone to ${team.name}`}
      description="Tick what this person can open. What you leave empty appears locked, and you can change it later."
      confirm="Create invite"
      pending="Creating invite"
      onClose={onClose}
      onConfirm={async () => {
        const created= await createInvite(team.id, team.repositories.map(({ id }) => ({ repository_id: id, ...(access[id] ?? NO_ACCESS) })));
        setInvite(created);
        onCreated();
      }}
    >
      <PermissionTable subject="repository" rows={team.repositories.map(({ id, name }) => ({ id, label: name }))} value={access} onChange={setAccess} />
    </ActionDialog>
  );
}
