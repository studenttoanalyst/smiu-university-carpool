import { useSyncExternalStore } from "react";
import type { ReadableStore } from "../state/store";

export function useStore<S>(store: ReadableStore<S>): S {
  return useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getState,
  );
}
