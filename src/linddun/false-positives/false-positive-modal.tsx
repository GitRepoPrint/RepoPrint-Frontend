"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { useEscapeKey } from "@/hooks/use-escape-key";
import { REASON_MAX_LENGTH } from "@/linddun/false-positives/api";

type Props = {
  label: string;
  initialReason: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (reason: string) => void | Promise<void>;
};

const MIN_REASON_LENGTH = 12;

export function FalsePositiveModal({ label, initialReason, saving, error, onClose, onSave }: Props) {
  const [reason, setReason] = useState(initialReason);

  useEscapeKey(() => {
    if (!saving) onClose();
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (saving || trimmed.length < MIN_REASON_LENGTH) return; // o textarea também valida (required/minLength)
    void onSave(trimmed);
  }

  return (
    <div className="modal-backdrop" onClick={saving ? undefined : onClose}>
      <form className="modal-card false-positive-modal" role="dialog" aria-modal="true" aria-labelledby="false-positive-title" onSubmit={handleSubmit} onClick={(event) => event.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} disabled={saving} aria-label="Close"><Icon name="close" size={20} /></button>
        <span className="modal-icon"><Icon name="warning" size={23} /></span>
        <span className="section-kicker">FINDING TRIAGE</span>
        <h2 id="false-positive-title">Mark as False Positive</h2>
        <p className="false-positive-finding-name">{label}</p>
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
    </div>
  );
}
