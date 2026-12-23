import type { Metadata } from "next";
import { SharedCanvasPage } from "@/components/shared/shared-pages";
import { requireUuid } from "@/lib/uuid";

export const metadata: Metadata= { title: "Shared Data Flow Diagram · RepoPrint" };

export default async function Page({ params }: { params: Promise<{ repositoryId: string; snapshotId: string }> }) {
  const { repositoryId, snapshotId }= await params;
  return <SharedCanvasPage repositoryId={requireUuid(repositoryId)} snapshotId={requireUuid(snapshotId)} />;
}
