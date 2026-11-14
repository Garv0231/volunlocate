import { HOURS_RECOVERY_KEY, HOURS_STORAGE_KEY, parseStoredLog } from "@/lib/hours";
import { createLocalStore, type LocalStore, type StorageLike } from "@/lib/local-store";

// The hour log's stored text: the shared local store (in-memory fallback when
// storage is blocked or full, see local-store.ts) plus one rule of its own.
// Before the first write over stored data that can't be fully read, the original
// text is copied to HOURS_RECOVERY_KEY (once), so it's never silently destroyed.

export type { StorageLike };

function keepRecoveryCopy(store: StorageLike) {
  const original = store.getItem(HOURS_STORAGE_KEY);
  if (original && parseStoredLog(original).problem && store.getItem(HOURS_RECOVERY_KEY) === null) {
    store.setItem(HOURS_RECOVERY_KEY, original);
  }
}

export function createHourStore(getStorage: () => StorageLike): LocalStore {
  return createLocalStore(getStorage, HOURS_STORAGE_KEY, { empty: "", beforeWrite: keepRecoveryCopy });
}
