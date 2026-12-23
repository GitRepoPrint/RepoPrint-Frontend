"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { StatusPanel } from "@/components/repositories/status-panel";

export default function RepositoryNotFound() {
  const slug= usePathname().split("/")[2];
  return (
    <StatusPanel
      title="Repository not found"
      message="This repository does not exist, or it is private and your GitHub account is not connected or has no access to it. Connect GitHub in Account, under GitHub access, then open the repository again."
    >
      <Link href="/repositories" className="button button-primary">Back to repositories</Link>
      <Link href={`/repositories/${slug}/history`} className="button button-outline">Open saved analyses</Link>
    </StatusPanel>
  );
}
