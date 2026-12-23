import type { Metadata } from "next";
import { SharedCanvasPage } from "@/components/shared/shared-pages";
import { requireUuid } from "@/lib/uuid";

export const metadata: Metadata= { title: "Shared Data Flow Diagram · RepoPrint" };

export default async function Page({ params }: { params: Promise<{ repositoryId: string }> }) {
  const { repositoryId }= await params;
  return <SharedCanvasPage repositoryId={requireUuid(repositoryId)} />;
}
