import type { SnapshotParts } from "@/lib/api/history";

const plural= (count: number, one: string, many: string= `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Uma linha por parte da entrada, com o essencial (só números: é o resumo que fica em claro, o conteúdo está cifrado). */
export function describeParts(parts: SnapshotParts): string[] {
  const lines: string[]= [];
  if (parts.dfd) {
    const { nodes, edges, filesParsed, sampled }= parts.dfd;
    lines.push(`${plural(nodes, "component")} · ${plural(edges, "connection")} · ${plural(filesParsed, "file")} read${sampled ? " (sampled)" : ""}`);
  }
  if (parts.git) {
    const { totalCommits, activeContributors, openIssues }= parts.git;
    lines.push(`${plural(totalCommits, "commit")} · ${plural(activeContributors, "contributor")} · ${plural(openIssues, "open issue")}`);
  }
  return lines;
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
