/** Stockage clé/valeur asynchrone (IndexedDB en production, mémoire en test). */
export interface KV {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  del(key: string): Promise<void>
  keys(prefix: string): Promise<string[]>
}

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) // sort des proxys Vue, clonables par IndexedDB

export function memoryKV(): KV {
  const m = new Map<string, string>()
  return {
    async get<T>(k: string) { const v = m.get(k); return v === undefined ? undefined : (JSON.parse(v) as T) },
    async set(k, v) { m.set(k, JSON.stringify(v)) },
    async del(k) { m.delete(k) },
    async keys(prefix) { return [...m.keys()].filter((k) => k.startsWith(prefix)) },
  }
}

export function idbKV(dbName = 'courses'): KV {
  const STORE = 'kv'
  let dbp: Promise<IDBDatabase> | null = null
  let fallback: KV | null = null // IndexedDB indisponible (navigation privée, etc.) : mémoire pour la session
  const open = () => (dbp ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'))
    const req = indexedDB.open(dbName, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const r = fn(db.transaction(STORE, mode).objectStore(STORE))
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
  }
  const safe = async <T>(f: (kv: KV) => Promise<T>, real: () => Promise<T>): Promise<T> => {
    if (fallback) return f(fallback)
    try { return await real() } catch { fallback = memoryKV(); return f(fallback) }
  }
  return {
    get: <T>(k: string) => safe((kv) => kv.get<T>(k), () => run('readonly', (s) => s.get(k)) as Promise<T | undefined>),
    set: (k, v) => safe((kv) => kv.set(k, v), async () => { await run('readwrite', (s) => s.put(plain(v), k)) }),
    del: (k) => safe((kv) => kv.del(k), async () => { await run('readwrite', (s) => s.delete(k)) }),
    keys: (prefix) => safe((kv) => kv.keys(prefix),
      async () => (await run('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '￿')))) as string[]),
  }
}
