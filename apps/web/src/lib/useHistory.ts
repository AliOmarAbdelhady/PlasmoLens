import { useSyncExternalStore } from "react";
import { history, type HistoryEntry } from "./history";

export function useHistory(): HistoryEntry[] {
  return useSyncExternalStore(history.subscribe, history.list, () => []);
}
