import type { SnapshotSummary } from "@/lib/api/history";

export type HistoryState=
  | { status: "loading" }
  | { status: "ready"; snapshots: SnapshotSummary[] }
  | { status: "failed"; message: string };

export type HistoryAction=
  | { type: "loading" }
  | { type: "loaded"; snapshots: SnapshotSummary[] }
  | { type: "failed"; message: string }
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
    case "removed":
      return state.status === "ready" ? { status: "ready", snapshots: state.snapshots.filter((snapshot) => snapshot.id !== action.id) } : state;
  }
}
