import type { Metadata } from "next";
import { AuthPage } from "@/components/login/auth-page";
import { SignUpCard } from "@/components/login/signup-card";

export const metadata: Metadata = { title: "Create account · RepoPrint" };

export default function SignUpPage() {
  return (
    <AuthPage>
      <SignUpCard />
    </AuthPage>
  );
}
