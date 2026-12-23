"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth/auth-provider";

const AREAS= [
  { href: "/account/security", label: "Security" },
  { href: "/account/github", label: "GitHub access" },
  { href: "/account/teams", label: "Teams" },
  { href: "/account/settings", label: "Settings" },
];

export function AccountShell({ children }: { children: ReactNode }) {
  const pathname= usePathname();
  const { user }= useAuth();
  const owner= user?.name ?? user?.username;

  return (
    <main className="account-main">
      <h1>{owner ? `${owner}\u2019s account` : "Your account"}</h1>
      <div className="account-layout">
        <nav className="account-nav" aria-label="Account areas">
          {AREAS.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        {children}
      </div>
    </main>
  );
}
