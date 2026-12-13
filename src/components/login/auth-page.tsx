import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { ThemedLogo } from "@/components/ui/themed-logo";

/** O fundo do login e do registo. Estas páginas não têm navbar: o link do canto é a saída para a página inicial. */
export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <main className="login-main">
      <div className="login-glow" />
      <Link href="/" className="login-home"><Icon name="arrow" size={16} /> Home</Link>
      {children}
    </main>
  );
}

/** O logo do cartão, que também leva à página inicial, como o da navbar. */
export function AuthLogo() {
  return (
    <Link href="/" className="login-logo-link" aria-label="RepoPrint home">
      <ThemedLogo className="login-logo" />
    </Link>
  );
}
