import { HOURS_RECOVERY_KEY, HOURS_STORAGE_KEY, parseStoredLog } from "@/lib/hours";

// Reads and writes the hour log's stored text. Separate from the React hook so the
// fallback and recovery behavior can be tested without a browser.

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * - Reads "" when nothing is stored or storage can't be read.
 * - If a write fails (storage blocked or full), the value is kept in memory for
 *   this page and `persisted` turns false, so the UI can warn before it's lost.
 * - Before the first write over stored data that can't be fully read, the original
 *   text is copied to HOURS_RECOVERY_KEY (once), so it's never silently destroyed.
 */
export function createHourStore(getStorage: () => StorageLike) {
  let memoryValue: string | null = null;
  let persisted = true;

  function storage(): StorageLike | null {
    try {
      return getStorage();
    } catch {
      return null; // e.g. a SecurityError when site data is blocked
    }
  }

  function read(): string {
    if (memoryValue !== null) return memoryValue;
    try {
      return storage()?.getItem(HOURS_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  }

  function keepRecoveryCopy(store: StorageLike) {
    const original = store.getItem(HOURS_STORAGE_KEY);
    if (original && parseStoredLog(original).problem && store.getItem(HOURS_RECOVERY_KEY) === null) {
      store.setItem(HOURS_RECOVERY_KEY, original);
    }
  }

  function write(value: string): boolean {
    const store = storage();
    try {
      if (!store) throw new Error("storage unavailable");
      keepRecoveryCopy(store);
      store.setItem(HOURS_STORAGE_KEY, value);
      memoryValue = null;
      persisted = true;
    } catch {
      memoryValue = value;
      persisted = false;
    }
    return persisted;
  }

  return {
    read,
    write,
    /** False while changes exist only in memory. */
    get persisted() {
      return persisted && memoryValue === null;
    },
  };
}
