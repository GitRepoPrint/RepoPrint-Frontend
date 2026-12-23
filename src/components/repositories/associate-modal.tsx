"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";

type AssociateModalProps = {
  onClose: () => void;
  /** Devolve true se o repositório foi associado (o modal fecha); false mantém-no aberto. */
  onAssociate: (url: string) => Promise<boolean>;
};

export function AssociateModal({ onClose, onAssociate }: AssociateModalProps) {
  const [url, setUrl] = useState("");
  const [checking, setChecking] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setChecking(true);
    const associated = await onAssociate(url);
    setChecking(false);
    if (associated) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="associate-modal">
        <form onSubmit={handleSubmit}>
          <span className="modal-icon"><Icon name="plus" size={23} /></span>
          <span className="section-kicker">EXPAND YOUR WORKSPACE</span>
          <DialogTitle>Associate a repository.</DialogTitle>
          <DialogDescription>Add a GitHub repository to keep it alongside your other projects. To add a private one, connect GitHub in Account, under GitHub access, first.</DialogDescription>
          <label htmlFor="new-repo-url">REPOSITORY URL</label>
          <div className="associate-input">
            <Icon name="github" size={19} />
            <input id="new-repo-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://github.com/org/repo" />
          </div>
          <div className="associate-actions">
            <button type="button" className="button button-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={checking}>{checking ? "Checking access" : "Associate repository"} <Icon name="arrowRight" size={16} /></button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
