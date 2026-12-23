"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type AuthUser= { email: string; name: string | null; username: string | null; role: string | null; githubLogin: string | null; photo: string | null };

type AuthContextValue= {
  user: AuthUser | null;
  authenticated: boolean;
  ready: boolean;
  updateUser: (changes: Partial<AuthUser>) => void;
};

type SessionResponse= { authenticated: boolean; expired: boolean; user?: AuthUser | null };

const AuthContext= createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState]= useState<{ authenticated: boolean; user: AuthUser | null; ready: boolean }>({
    authenticated: false,
    user: null,
    ready: false,
  });

  useEffect(() => {
    let active= true;
    fetch("/api/auth/session")
      .then((response) => response.json() as Promise<SessionResponse>)
      .then((data) => {
        if (!active) return;
        const { pathname }= window.location;
        if (data.expired && ["/repositories", "/account", "/shared"].some((area) => pathname.startsWith(area))) {
          window.location.assign(`/login?error=expired&next=${encodeURIComponent(pathname)}`);
          return;
        }
        setState({ authenticated: data.authenticated, user: data.user ?? null, ready: true });
      })
      .catch(() => {
        if (active) setState((current) => ({ ...current, ready: true }));
      });
    return () => {
      active= false;
    };
  }, []);

  const updateUser= useCallback((changes: Partial<AuthUser>) => {
    setState((current) => (current.user ? { ...current, user: { ...current.user, ...changes } } : current));
  }, []);
  const value= useMemo(() => ({ ...state, updateUser }), [state, updateUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}

export function useAuth() {
  const ctx= useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
