"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";

const ERRORS: Record<number, string> = {
  401: "Your session expired. Sign in again to delete your account.",
  503: "Your data was removed, but the login account was not. Try again.",
};

export function DeleteAccountModal({ onClose }: { onClose: () => void }) {
  const [submitting, setSubmitting]= useState(false);
  const [error, setError]= useState<string>();

  function close() {
    if (!submitting) onClose();
  }

  async function confirmDeletion() {
    setSubmitting(true);
    setError(undefined);
    try {
      const response= await fetch("/api/backend/me", { method: "DELETE" });
      if (!response.ok) {
        setError(ERRORS[response.status] ?? "The account could not be deleted. Try again.");
        setSubmitting(false);
        return;
      }
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.assign("/");
    } catch {
      setError("The account could not be deleted. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent closeDisabled={submitting}>
        <span className="modal-icon"><Icon name="warning" size={23} /></span>
        <DialogTitle>Delete your account</DialogTitle>
        <DialogDescription>
          This permanently deletes your RepoPrint login, your repositories, analyses and false-positive feedback. Download your data first if you want a copy. This cannot be undone.
        </DialogDescription>
        {error && <p role="alert" className="modal-error">{error}</p>}
        <div className="associate-actions">
          <button type="button" className="button button-outline" onClick={close} disabled={submitting}>Cancel</button>
          <button type="button" className="button button-danger" onClick={confirmDeletion} disabled={submitting}>
            {submitting ? "Deleting account" : "Delete my account"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
