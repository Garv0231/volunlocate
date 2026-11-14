// One value kept in browser storage under one key, with a fallback for browsers
// that block or fill up storage. Shared by favorites and the hour log, so both
// behave the same way when saving isn't possible. No React here, so it's tested
// without a browser.

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface LocalStore {
  /** The stored text, or `empty` when nothing is stored or storage can't be read. Never throws. */
  read(): string;
  /** Saves the text. Returns false when it could only be kept in memory. Never throws. */
  write(value: string): boolean;
  /** False while a change exists only in memory, so it will be lost on reload. */
  readonly persisted: boolean;
  /**
   * Whether this browser accepts writes at all, checked once with a throwaway key
   * and updated by every real write. Lets a page warn before anything is lost,
   * rather than after. True when the storage object can't be probed (no removeItem).
   */
  canStore(): boolean;
}

export function createLocalStore(
  getStorage: () => StorageLike,
  key: string,
  options: {
    /** What `read` returns when there's nothing to read. */
    empty: string;
    /** Runs before each write, e.g. to keep a recovery copy. A throw counts as a failed write. */
    beforeWrite?: (storage: StorageLike) => void;
  },
): LocalStore {
  let memoryValue: string | null = null;
  let persisted = true;
  let writable: boolean | null = null;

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
      return storage()?.getItem(key) ?? options.empty;
    } catch {
      return options.empty;
    }
  }

  function write(value: string): boolean {
    const store = storage();
    try {
      if (!store) throw new Error("storage unavailable");
      options.beforeWrite?.(store);
      store.setItem(key, value);
      memoryValue = null;
      persisted = true;
    } catch {
      memoryValue = value;
      persisted = false;
    }
    writable = persisted;
    return persisted;
  }

  function canStore(): boolean {
    if (writable !== null) return writable;
    const store = storage();
    if (!store) return (writable = false);
    if (!store.removeItem) return (writable = true);
    const probe = `${key}:probe`;
    try {
      store.setItem(probe, "1");
      store.removeItem(probe);
      writable = true;
    } catch {
      writable = false;
    }
    return writable;
  }

  return {
    read,
    write,
    get persisted() {
      return persisted && memoryValue === null;
    },
    canStore,
  };
}
