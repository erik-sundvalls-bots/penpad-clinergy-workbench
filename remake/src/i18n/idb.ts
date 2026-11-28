import type { LanguagePack } from "./types.ts";

/** Separate database from the image packs, so neither can disturb the other's schema. */
const DB_NAME = "penpad-remake-lang";
const DB_VERSION = 1;
const STORE = "packs";

export interface StoredLanguage {
  key: string;
  savedAt: number;
  pack: LanguagePack;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexedDB open failed"));
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore, done: (v: T) => void, fail: (e: unknown) => void) => void): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      tx.onerror = () => reject(tx.error ?? new Error("indexedDB transaction failed"));
      fn(tx.objectStore(STORE), resolve, reject);
    });
  } finally {
    db.close();
  }
}

export function userLanguageKey(id: string): string {
  return `user:${id}`;
}

export async function saveUserLanguage(pack: LanguagePack): Promise<string> {
  const key = userLanguageKey(pack.id);
  const rec: StoredLanguage = { key, savedAt: Date.now(), pack };
  await withStore<void>("readwrite", (store, done, fail) => {
    store.put(rec);
    store.transaction.oncomplete = () => done();
    store.transaction.onerror = () => fail(store.transaction.error ?? new Error("indexedDB write failed"));
  });
  return key;
}

export async function listUserLanguages(): Promise<StoredLanguage[]> {
  const rows = await withStore<StoredLanguage[]>("readonly", (store, done, fail) => {
    const req = store.getAll();
    req.onsuccess = () => done(req.result as StoredLanguage[]);
    req.onerror = () => fail(req.error ?? new Error("indexedDB list failed"));
  });
  return rows.sort((a, b) => b.savedAt - a.savedAt);
}

export async function loadUserLanguage(key: string): Promise<StoredLanguage | null> {
  return withStore<StoredLanguage | null>("readonly", (store, done, fail) => {
    const req = store.get(key);
    req.onsuccess = () => done((req.result as StoredLanguage | undefined) ?? null);
    req.onerror = () => fail(req.error ?? new Error("indexedDB read failed"));
  });
}

export async function deleteUserLanguage(key: string): Promise<void> {
  await withStore<void>("readwrite", (store, done, fail) => {
    store.delete(key);
    store.transaction.oncomplete = () => done();
    store.transaction.onerror = () => fail(store.transaction.error ?? new Error("indexedDB delete failed"));
  });
}
