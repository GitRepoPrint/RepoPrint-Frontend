import type { Metadata } from "next";
import { SharedDashboardPage } from "@/components/shared/shared-pages";
import { requireUuid } from "@/lib/uuid";

export const metadata: Metadata= { title: "Shared analysis · RepoPrint" };

export default async function Page({ params }: { params: Promise<{ repositoryId: string; snapshotId: string }> }) {
  const { repositoryId, snapshotId }= await params;
  return <SharedDashboardPage repositoryId={requireUuid(repositoryId)} snapshotId={requireUuid(snapshotId)} />;
}
