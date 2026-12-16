// Minimal promise wrapper over IndexedDB. Every call degrades to a no-op when storage is unavailable
// (private windows, blocked site data), so the test still works and syncs to the server.

const DB_NAME = "nexus-cbt";
const DB_VERSION = 1;
export type StoreName = "attempts" | "photos";

let opening: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore("attempts", { keyPath: "id" });
        db.createObjectStore("photos", { keyPath: "id" }).createIndex("attemptId", "attemptId");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const req = fn(db.transaction(store, mode).objectStore(store));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

export const idbGet = <T>(store: StoreName, key: string) => run<T>(store, "readonly", (s) => s.get(key) as IDBRequest<T>);
export const idbPut = (store: StoreName, value: unknown) => run(store, "readwrite", (s) => s.put(value));
export const idbDelete = (store: StoreName, key: string) => run(store, "readwrite", (s) => s.delete(key));
export const idbByAttempt = <T>(attemptId: string) => run<T[]>("photos", "readonly", (s) => s.index("attemptId").getAll(attemptId) as IDBRequest<T[]>);
