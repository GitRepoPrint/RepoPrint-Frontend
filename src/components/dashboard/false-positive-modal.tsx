"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { findingLabel } from "@/lib/findings";
import type { Finding } from "@/lib/api/types";

type Props = {
  finding: Finding;
  initialReason: string;
  onClose: () => void;
  onSave: (reason: string) => void;
};

const MIN_REASON_LENGTH = 12;

export function FalsePositiveModal({ finding, initialReason, onClose, onSave }: Props) {
  const [reason, setReason] = useState(initialReason);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < MIN_REASON_LENGTH) return; // o textarea também valida (required/minLength)
    onSave(trimmed);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="false-positive-modal">
        <form onSubmit={handleSubmit}>
          <span className="modal-icon"><Icon name="warning" size={23} /></span>
          <span className="section-kicker">FINDING TRIAGE</span>
          <DialogTitle>Mark as False Positive</DialogTitle>
          <DialogDescription className="false-positive-finding-name">{findingLabel(finding)}</DialogDescription>
          <label htmlFor="false-positive-reason">TECHNICAL JUSTIFICATION</label>
          <textarea
            id="false-positive-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Explain why this finding is not exploitable or does not apply..."
            minLength={MIN_REASON_LENGTH}
            required
          />
          <div className="associate-actions">
            <button type="button" className="button button-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="button button-primary">Save justification <Icon name="check" size={16} /></button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
