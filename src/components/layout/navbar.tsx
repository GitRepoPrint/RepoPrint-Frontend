"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { ThemeToggle } from "@/components/theme";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { ThemedLogo } from "@/components/ui/themed-logo";
import { UserPhoto } from "@/components/ui/user-photo";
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
  const { authenticated, ready, user }= useAuth();
  const logoutForm = useRef<HTMLFormElement>(null);

  return <header className="topbar app-navbar">
    <div className="nav-inner">
      <div className="nav-left"><Logo href={authenticated ? "/repositories" : "/"} /></div>
      <div className="nav-actions">
        <ThemeToggle />
        {ready && (authenticated ? <div className="profile-menu-wrap">
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger className="profile-trigger" aria-label="User options" title="User options">
              <UserPhoto src={user?.photo} size={36} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => router.push("/account")}>Account</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => logoutForm.current?.requestSubmit()}>Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <form ref={logoutForm} method="post" action="/api/auth/logout" hidden />
        </div> : <button className="button button-outline login-button" type="button" onClick={() => router.push("/login")}>Sign In <Icon name="arrowRight" size={15} /></button>)}
      </div>
    </div>
  </header>;
}
