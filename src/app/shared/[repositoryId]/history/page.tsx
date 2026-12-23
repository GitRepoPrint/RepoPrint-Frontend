import type { Metadata } from "next";
import { SharedHistoryPage } from "@/components/shared/shared-pages";
import { requireUuid } from "@/lib/uuid";

export const metadata: Metadata= { title: "Shared history · RepoPrint" };

export default async function Page({ params }: { params: Promise<{ repositoryId: string }> }) {
  const { repositoryId }= await params;
  return <SharedHistoryPage repositoryId={requireUuid(repositoryId)} />;
}
