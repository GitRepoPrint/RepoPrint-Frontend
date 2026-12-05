import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HistoryView } from "@/components/history/history-view";
import { repoFromSlug } from "@/lib/api/repositories";

type PageProps = { params: Promise<{ repoId: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { repoId } = await params;
  const name = repoFromSlug(repoId);
  return { title: name ? `History · ${name} · RepoPrint` : "RepoPrint" };
}

/** O histórico de análises de um repositório. Os dados vêm do navegador, pelo proxy autenticado: nada do histórico passa por aqui. */
export default async function RepositoryHistoryPage({ params }: PageProps) {
  const { repoId } = await params;
  const name = repoFromSlug(repoId);
  if (!name) notFound();
  return <HistoryView repository={name} slug={repoId} />;
}
