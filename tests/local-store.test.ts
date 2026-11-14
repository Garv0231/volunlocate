import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { FAVORITES_STORAGE_KEY, parseFavorites, toggleFavorite } from "@/lib/favorites";
import { createHourStore } from "@/lib/hour-storage";
import { HOURS_STORAGE_KEY } from "@/lib/hours";
import { createLocalStore, type StorageLike } from "@/lib/local-store";

// The store behind favorites and the hour log: what happens when the browser
// won't save, and that existing saved data is read and written exactly as before.

function fakeStorage(initial: Record<string, string> = {}, { failWrites = false, failReads = false } = {}) {
  const data = new Map(Object.entries(initial));
  const writes: string[] = [];
  const storage: StorageLike & { data: Map<string, string>; writes: string[]; failWrites: boolean } = {
    data,
    writes,
    failWrites,
    getItem: (k) => {
      if (failReads) throw new Error("SecurityError");
      return data.get(k) ?? null;
    },
    setItem: (k, v) => {
      writes.push(k);
      if (storage.failWrites) throw new Error("QuotaExceededError");
      data.set(k, v);
    },
    removeItem: (k) => void data.delete(k),
  };
  return storage;
}

const favorites = (storage: () => StorageLike) => createLocalStore(storage, FAVORITES_STORAGE_KEY, { empty: "[]" });

describe("local store", () => {
  test("reads what's stored, and the empty value when nothing is", () => {
    assert.equal(favorites(() => fakeStorage()).read(), "[]");
    const stored = '["trees-atlanta-x","meals-by-grace-pantry"]';
    assert.equal(favorites(() => fakeStorage({ [FAVORITES_STORAGE_KEY]: stored })).read(), stored);
  });

  test("a successful write is stored under the same key and reported as kept", () => {
    const storage = fakeStorage();
    const store = favorites(() => storage);
    assert.equal(store.write('["a"]'), true);
    assert.equal(storage.data.get(FAVORITES_STORAGE_KEY), '["a"]');
    assert.equal(store.persisted, true);
    assert.equal(store.canStore(), true);
  });

  test("a failed write keeps the change for this page and says it isn't saved", () => {
    const storage = fakeStorage({}, { failWrites: true });
    const store = favorites(() => storage);
    assert.equal(store.write('["a"]'), false);
    assert.equal(store.read(), '["a"]', "the page keeps working for this visit");
    assert.equal(store.persisted, false);
    assert.equal(store.canStore(), false);
    assert.equal(storage.data.size, 0, "nothing reached storage");
  });

  test("saving works again once storage does, and the warning clears", () => {
    const storage = fakeStorage({}, { failWrites: true });
    const store = favorites(() => storage);
    store.write('["a"]');
    storage.failWrites = false;
    assert.equal(store.write('["a","b"]'), true);
    assert.equal(store.persisted, true);
    assert.equal(store.canStore(), true);
    assert.equal(storage.data.get(FAVORITES_STORAGE_KEY), '["a","b"]');
  });

  test("blocked storage (even reading it throws) never throws and is reported", () => {
    const blocked = favorites(() => {
      throw new Error("SecurityError");
    });
    assert.equal(blocked.read(), "[]");
    assert.equal(blocked.canStore(), false);
    assert.equal(blocked.write('["a"]'), false);
    const unreadable = favorites(() => fakeStorage({}, { failReads: true }));
    assert.equal(unreadable.read(), "[]");
  });

  test("canStore warns before anything is saved, checks once, and leaves nothing behind", () => {
    const blocked = fakeStorage({ [FAVORITES_STORAGE_KEY]: '["kept"]' }, { failWrites: true });
    const store = favorites(() => blocked);
    assert.equal(store.canStore(), false, "known before the first save");
    assert.equal(store.persisted, true, "nothing has been lost yet");
    assert.equal(store.read(), '["kept"]', "what was stored earlier is still shown");

    const working = fakeStorage({ [FAVORITES_STORAGE_KEY]: '["kept"]' });
    const ok = favorites(() => working);
    assert.equal(ok.canStore(), true);
    assert.equal(ok.canStore(), true);
    assert.deepEqual(working.writes, [`${FAVORITES_STORAGE_KEY}:probe`], "one probe write, then cached");
    assert.deepEqual([...working.data.keys()], [FAVORITES_STORAGE_KEY], "the probe key is removed");
    assert.equal(working.data.get(FAVORITES_STORAGE_KEY), '["kept"]', "the probe never touches saved data");
  });

  test("a storage object that can't remove keys isn't probed (and isn't littered)", () => {
    const data = new Map<string, string>();
    const store = favorites(() => ({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }));
    assert.equal(store.canStore(), true);
    assert.equal(data.size, 0);
  });
});

describe("existing saved data survives", () => {
  test("favorites saved by the previous version read, toggle and store the same way", () => {
    // What use-favorites.ts wrote before this store existed.
    const storage = fakeStorage({ [FAVORITES_STORAGE_KEY]: '["sweep-the-hooch-2027","focus-volunteer"]' });
    const store = favorites(() => storage);
    const ids = parseFavorites(store.read());
    assert.deepEqual(ids, ["sweep-the-hooch-2027", "focus-volunteer"]);
    store.write(JSON.stringify(toggleFavorite(ids, "meals-by-grace-pantry")));
    assert.equal(storage.data.get(FAVORITES_STORAGE_KEY), '["sweep-the-hooch-2027","focus-volunteer","meals-by-grace-pantry"]');
  });

  test("malformed favorites are read as an empty list, not thrown away until something is saved", () => {
    const storage = fakeStorage({ [FAVORITES_STORAGE_KEY]: "{not json" });
    const store = favorites(() => storage);
    assert.deepEqual(parseFavorites(store.read()), []);
    assert.equal(storage.data.get(FAVORITES_STORAGE_KEY), "{not json");
  });

  test("the hour log uses the same store and key as before, and can warn before a save", () => {
    const text = '{"version":1,"entries":[],"goal":null}';
    const storage = fakeStorage({ [HOURS_STORAGE_KEY]: text });
    const store = createHourStore(() => storage);
    assert.equal(store.read(), text);
    assert.equal(store.canStore(), true);
    assert.deepEqual([...storage.data.keys()], [HOURS_STORAGE_KEY]);
    const blocked = createHourStore(() => fakeStorage({ [HOURS_STORAGE_KEY]: text }, { failWrites: true }));
    assert.equal(blocked.canStore(), false);
    assert.equal(blocked.read(), text);
  });

  test("favorites and hours never share or overwrite each other's key", () => {
    const storage = fakeStorage();
    favorites(() => storage).write('["a"]');
    createHourStore(() => storage).write('{"version":1,"entries":[],"goal":null}');
    assert.deepEqual([...storage.data.keys()].sort(), [FAVORITES_STORAGE_KEY, HOURS_STORAGE_KEY].sort());
    assert.equal(storage.data.get(FAVORITES_STORAGE_KEY), '["a"]');
  });
});
