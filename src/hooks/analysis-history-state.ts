import type { ReservedKind, SnapshotKind, SnapshotSummary } from "@/lib/api/history";

export type HistoryState=
  | { status: "loading" }
  | { status: "ready"; snapshots: SnapshotSummary[] }
  | { status: "failed"; message: string };

export type HistoryAction=
  | { type: "loading" }
  | { type: "loaded"; snapshots: SnapshotSummary[] }
  | { type: "failed"; message: string }
  | { type: "saved"; snapshots: SnapshotSummary[] }
  | { type: "removed"; id: string };

export const INITIAL_HISTORY: HistoryState= { status: "loading" };

const newestFirst= (snapshots: SnapshotSummary[]) => [...snapshots].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

export function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case "loading":
      return INITIAL_HISTORY;
    case "loaded":
      return { status: "ready", snapshots: newestFirst(action.snapshots) };
    case "failed":
      return { status: "failed", message: action.message };
    case "saved": {
      if (state.status !== "ready") return state;
      const fresh= new Set(action.snapshots.map((snapshot) => snapshot.id));
      return { status: "ready", snapshots: newestFirst([...action.snapshots, ...state.snapshots.filter((snapshot) => !fresh.has(snapshot.id))]) };
    }
    case "removed":
      return state.status === "ready" ? { status: "ready", snapshots: state.snapshots.filter((snapshot) => snapshot.id !== action.id) } : state;
  }
}

/** O filtro por tipo faz-se aqui, sem pedir outra vez: um repositório guarda no máximo umas dezenas de registos. */
export function filterSnapshots(snapshots: SnapshotSummary[], kind: SnapshotKind | ReservedKind | "all"): SnapshotSummary[] {
  return kind === "all" ? snapshots : snapshots.filter((snapshot) => snapshot.kind === kind);
}
