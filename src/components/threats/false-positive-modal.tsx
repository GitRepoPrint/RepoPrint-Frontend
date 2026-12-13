"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
/** O mesmo no backend, para o LINDDUN e para o STRIDE. */
export const REASON_MAX_LENGTH = 2000;

type Props = {
  /** Título do diálogo. */
  title?: string;
  /** A ameaça que se está a marcar. */
  label: string;
  initialReason: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (reason: string) => void | Promise<void>;
};

const MIN_REASON_LENGTH = 12;

export function FalsePositiveModal({ title = "Mark as False Positive", label, initialReason, saving, error, onClose, onSave }: Props) {
  const [reason, setReason] = useState(initialReason);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (saving || trimmed.length < MIN_REASON_LENGTH) return; // o textarea também valida (required/minLength)
    void onSave(trimmed);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="false-positive-modal">
        <form onSubmit={handleSubmit}>
          <span className="modal-icon"><Icon name="warning" size={23} /></span>
          <span className="section-kicker">FINDING TRIAGE</span>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="false-positive-finding-name">{label}</DialogDescription>
          <label htmlFor="false-positive-reason">TECHNICAL JUSTIFICATION</label>
          <textarea
            id="false-positive-reason"
            autoFocus
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Explain why this finding is not exploitable or does not apply..."
            minLength={MIN_REASON_LENGTH}
            maxLength={REASON_MAX_LENGTH}
            required
            disabled={saving}
          />
          {error && <p role="alert" style={{ color: "#be123c", margin: "8px 0 0" }}>{error}</p>}
          <div className="associate-actions">
            <button type="button" className="button button-outline" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={saving}>
              {saving ? "Saving..." : "Save justification"} {!saving && <Icon name="check" size={16} />}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
