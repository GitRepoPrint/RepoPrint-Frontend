import type { SnapshotSummary } from "@/lib/api/history";

const plural= (count: number, one: string, many: string= `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Uma linha com o essencial de um registo (só números: é o resumo que fica em claro, o conteúdo está cifrado). */
export function describeSummary(snapshot: SnapshotSummary): string {
  if (snapshot.kind === "dfd") {
    const { nodes, edges, filesParsed, sampled }= snapshot.summary;
    return `${plural(nodes, "node")} · ${plural(edges, "edge")} · ${plural(filesParsed, "file")} parsed${sampled ? " (sampled)" : ""}`;
  }
  const { totalCommits, activeContributors, openIssues }= snapshot.summary;
  return `${plural(totalCommits, "commit")} · ${plural(activeContributors, "contributor")} · ${plural(openIssues, "open issue")}`;
}

/** "30 Nov 2026, 12:05 UTC": em UTC, como o resto da aplicação, para não depender do fuso de quem vê. */
export function formatSavedAt(iso: string): string {
  const date= new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const time= new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
  return `${date}, ${time} UTC`;
}

export function formatExpires(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export const shortCommit= (sha: string | null) => (sha ? sha.slice(0, 7) : "—");
