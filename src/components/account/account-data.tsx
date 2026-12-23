"use client";

import { useCallback, useState } from "react";
import { AccountSection } from "@/components/account/account-panel";
import { DeleteAccountModal } from "@/components/layout/delete-account-modal";

export function AccountData() {
  const [deleteOpen, setDeleteOpen]= useState(false);
  const closeDelete= useCallback(() => setDeleteOpen(false), []);

  return (
    <>
      <AccountSection title="Your data">
        <p>Download your account, repositories, analyses and activity records as a JSON file. Passwords and GitHub tokens are not included.</p>
        <a className="button button-outline" href="/api/backend/me/export" download>Download my data</a>
      </AccountSection>
      <AccountSection title="Delete account">
        <p>This removes your login, repositories, analyses and history. You cannot undo it.</p>
        <button type="button" className="button button-danger" onClick={() => setDeleteOpen(true)}>Delete account</button>
      </AccountSection>
      {deleteOpen && <DeleteAccountModal onClose={closeDelete} />}
    </>
  );
}
