import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SavedCanvasPage } from "@/components/history/saved-pages";
import { repoFromSlug } from "@/lib/api/repositories";

type PageProps = { params: Promise<{ repoId: string; snapshotId: string }> };

const SNAPSHOT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { repoId } = await params;
  const name = repoFromSlug(repoId);
  return { title: name ? `${name} · Saved Data Flow Diagram · RepoPrint` : "RepoPrint" };
}

/** A página do diagrama completo de sempre, mas com uma análise guardada. */
export default async function SavedDiagramPage({ params }: PageProps) {
  const { repoId, snapshotId } = await params;
  const name = repoFromSlug(repoId);
  if (!name || !SNAPSHOT_ID.test(snapshotId)) notFound();
  return <SavedCanvasPage repository={name} slug={repoId} snapshotId={snapshotId} />;
}
