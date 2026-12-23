import { useId } from "react";
import type { ReactNode } from "react";

export function AccountPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="account-panel">
      <h2 className="sr-only">{title}</h2>
      {children}
    </div>
  );
}

export function AccountSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId= useId();
  return (
    <section className="account-section" aria-labelledby={headingId}>
      <h3 id={headingId}>{title}</h3>
      {children}
    </section>
  );
}
