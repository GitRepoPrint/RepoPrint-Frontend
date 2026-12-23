import { Icon } from "@/components/ui/icon";
import { formatSavedAt, shortCommit } from "@/lib/history-format";
import type { SavedAnalysis, SharedAccess } from "@/lib/saved-analysis";

export function SharedBanner({ saved, shared }: { saved: SavedAnalysis; shared: SharedAccess }) {
  return (
    <p className="dfd-notice" role="note">
      <Icon name="info" size={16} />
      <span>
        Shared with you by {shared.teams.join(", ")}. {shared.latest ? "Last analysis" : "Earlier analysis"} from <strong>{formatSavedAt(saved.savedAt)}</strong>
        {saved.commitSha && <> (commit <code>{shortCommit(saved.commitSha)}</code>{saved.branch ? `, ${saved.branch}` : ""})</>}.
      </span>
    </p>
  );
}
