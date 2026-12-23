import type { Metadata } from "next";
import { SharedDashboardPage } from "@/components/shared/shared-pages";
import { requireUuid } from "@/lib/uuid";

export const metadata: Metadata= { title: "Shared repository · RepoPrint" };

export default async function Page({ params }: { params: Promise<{ repositoryId: string }> }) {
  const { repositoryId }= await params;
  return <SharedDashboardPage repositoryId={requireUuid(repositoryId)} />;
}
