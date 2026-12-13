import type { Metadata } from "next";
import { AuthPage } from "@/components/login/auth-page";
import { LoginCard } from "@/components/login/login-card";

export const metadata: Metadata = { title: "Sign in · RepoPrint" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error }= await searchParams;
  return (
    <AuthPage>
      <LoginCard error={error} />
    </AuthPage>
  );
}
