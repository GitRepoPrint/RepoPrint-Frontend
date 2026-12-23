"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api/errors";

export const RIGHTS_LABEL= "I am allowed to share this repository's analysis.";

export function RightsCheckbox({ checked, onChange, label= RIGHTS_LABEL }: { checked: boolean; onChange: (checked: boolean) => void; label?: string }) {
  return (
    <label className="team-required" data-checked={checked || undefined}>
      <Checkbox checked={checked} aria-required="true" onCheckedChange={(value) => onChange(value === true)} />
      <span><strong>{label}</strong><small>Required, because the analysis of a private repository can reveal how it works.</small></span>
    </label>
  );
}

type Props= {
  title: string;
  description: ReactNode;
  confirm: string;
  pending: string;
  danger?: boolean;
  wide?: boolean;
  cancel?: string;
  disabled?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  children?: ReactNode;
};

export function ActionDialog({ title, description, confirm, pending, danger, wide, cancel= "Cancel", disabled, onConfirm, onClose, children }: Props) {
  const [submitting, setSubmitting]= useState(false);
  const [error, setError]= useState<string>();

  async function submit() {
    setSubmitting(true);
    setError(undefined);
    try {
      await onConfirm();
    } catch (failure) {
      setError(errorMessage(failure, "RepoPrint could not do this. Please try again."));
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !submitting) onClose(); }}>
      <DialogContent closeDisabled={submitting} className={wide ? "team-dialog team-dialog-wide" : "team-dialog"}>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {children}
        {error && <p role="alert" className="modal-error">{error}</p>}
        <div className="associate-actions">
          <button type="button" className="button button-outline" onClick={onClose} disabled={submitting}>{cancel}</button>
          <button type="button" className={`button ${danger ? "button-danger" : "button-primary"}`} onClick={submit} disabled={submitting || disabled}>{submitting ? pending : confirm}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
