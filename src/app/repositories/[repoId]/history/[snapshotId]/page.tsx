import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SavedDashboardPage } from "@/components/history/saved-pages";
import { repoFromSlug } from "@/lib/api/repositories";

type PageProps = { params: Promise<{ repoId: string; snapshotId: string }> };

// O id de um registo é um UUID: qualquer outra coisa nem chega a ser pedida ao backend
const SNAPSHOT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { repoId } = await params;
  const name = repoFromSlug(repoId);
  return { title: name ? `${name} · Saved analysis · RepoPrint` : "RepoPrint" };
}

/** O dashboard de sempre, mas com uma análise guardada. O conteúdo (cifrado no backend) só é pedido pelo navegador, pelo proxy autenticado. */
export default async function SavedAnalysisPage({ params }: PageProps) {
  const { repoId, snapshotId } = await params;
  const name = repoFromSlug(repoId);
  if (!name || !SNAPSHOT_ID.test(snapshotId)) notFound();
  return <SavedDashboardPage repository={name} slug={repoId} snapshotId={snapshotId} />;
}
