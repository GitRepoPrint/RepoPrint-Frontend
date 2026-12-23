import { AccountPanel } from "@/components/account/account-panel";
import { GithubAccess } from "@/components/account/github-access";

export default async function GithubAccessPage({ searchParams }: { searchParams: Promise<{ github?: string; github_app?: string }> }) {
  const { github, github_app }= await searchParams;
  return <AccountPanel title="GitHub access"><GithubAccess githubStatus={github} githubAppStatus={github_app} /></AccountPanel>;
}
