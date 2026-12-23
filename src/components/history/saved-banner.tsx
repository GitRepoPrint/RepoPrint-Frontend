import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { formatExpires, formatSavedAt, shortCommit } from "@/lib/history-format";
import type { SavedAnalysis } from "@/lib/saved-analysis";

/** Avisa que o que se vê é uma cópia guardada, de quando, e que não muda. Usa o mesmo aviso que as outras páginas (.dfd-notice). */
export function SavedBanner({ saved }: { saved: SavedAnalysis }) {
  return (
    <p className="dfd-notice" role="note">
      <Icon name="lock" size={16} />
      <span>
        This is a saved copy from <strong>{formatSavedAt(saved.savedAt)}</strong> (commit <code>{shortCommit(saved.commitSha)}</code>
        {saved.branch ? `, ${saved.branch}` : ""}). It shows the repository as it was and does not change. It is deleted on {formatExpires(saved.expiresAt)}.{" "}
        {saved.historyHref && <Link href={saved.historyHref}>Back to the history</Link>}
      </span>
    </p>
  );
}
