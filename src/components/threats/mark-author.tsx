export type MarkOrigin= { marked_by?: "you" | "member" | "former_member" | "hidden"; author?: string | null; can_undo?: boolean };

export function MarkAuthor({ mark }: { mark: MarkOrigin }) {
  if (mark.marked_by === "member") return <span className="threat-report-context"> Marked by {mark.author ?? "a member"}.</span>;
  if (mark.marked_by === "former_member") return <span className="threat-report-context"> Marked by a former member.</span>;
  return null;
}
