"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { DeleteAccountModal } from "@/components/layout/delete-account-modal";
import { ThemeToggle } from "@/components/theme";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { ThemedLogo } from "@/components/ui/themed-logo";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth/auth-provider";

function Logo({ href }: { href: string }) {
  // priority: o logo está sempre visível no topo, por isso é carregado logo (não "lazy").
  return (
    <Link className="brand" href={href} aria-label="RepoPrint home">
      <ThemedLogo priority />
    </Link>
  );
}

export default function Navbar() {
  const router = useRouter();
  const { authenticated, ready, user } = useAuth();
  const { notify } = useToast();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const logoutForm = useRef<HTMLFormElement>(null);
  const closeDeleteModal = useCallback(() => setDeleteOpen(false), []);
  const githubLogin = user?.githubLogin ?? null;

  async function disconnectGithub() {
    try {
      const response = await fetch("/api/backend/github/connection", { method: "DELETE" });
      if (response.ok) { window.location.reload(); return; }
    } catch {
      /* cai na mensagem abaixo */
    }
    notify("Could not disconnect GitHub. Please try again.");
  }

  return <header className="topbar app-navbar">
    <div className="nav-inner">
      <div className="nav-left"><Logo href={authenticated ? "/repositories" : "/"} /></div>
      <div className="nav-actions">
        <ThemeToggle />
        {ready && (authenticated ? <div className="profile-menu-wrap">
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger className="profile-trigger" aria-label="User options" title="User options">
              <svg className="profile-user-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21a8 8 0 0 1 16 0" />
              </svg>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {githubLogin
                ? <DropdownMenuItem onSelect={disconnectGithub}>Disconnect GitHub ({githubLogin})</DropdownMenuItem>
                : <DropdownMenuItem onSelect={() => window.location.assign("/api/github/connect")}>Connect GitHub</DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => window.location.assign("/api/backend/me/export")}>Download my data</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDeleteOpen(true)}>Delete account</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => logoutForm.current?.requestSubmit()}>Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <form ref={logoutForm} method="post" action="/api/auth/logout" hidden />
        </div> : <button className="button button-outline login-button" type="button" onClick={() => router.push("/login")}>Sign In <Icon name="arrowRight" size={15} /></button>)}
      </div>
    </div>
    {deleteOpen && <DeleteAccountModal onClose={closeDeleteModal} />}
  </header>;
}
