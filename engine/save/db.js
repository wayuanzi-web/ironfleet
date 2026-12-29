// 瀏覽器資料庫的一個櫃子：交戰存檔與整場紀錄放這裡。只搬東西，不看內容。
/** @typedef {{ getAll(keys: readonly string[]): Promise<any[]>, write(put: Record<string, any>, drop: readonly string[]): Promise<void> }} Vault */
/** @param {string} name @param {IDBFactory | undefined} factory @returns {Vault} */
export function makeVault(name, factory) {
  /** @type {Promise<IDBDatabase> | null} */ let db = null;
  const open = () => db ||= new Promise((ok, no) => {
    if (!factory) return no(Error('no-db'));
    const q = factory.open(name, 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('slot'); };
    q.onsuccess = () => { const d = q.result; d.onversionchange = () => { d.close(); db = null; }; d.onclose = () => { db = null; }; ok(d); };
    q.onerror = () => { db = null; no(q.error); }; q.onblocked = () => { db = null; no(Error('blocked')); };
  });
  /** @template T @param {IDBTransactionMode} mode @param {(s: IDBObjectStore) => T} f @returns {Promise<T>} */
  const run = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('slot', mode), r = f(t.objectStore('slot')); t.oncomplete = () => ok(r); t.onabort = t.onerror = () => no(t.error || Error('abort')); }); };
  return {
    async getAll(keys) { const q = await run('readonly', s => keys.map(k => s.get(k))); return q.map(r => r.result); },
    // 同一筆交易：全部成功，或全部沒發生
    async write(put, drop) { await run('readwrite', s => { for (const k of drop) s.delete(k); for (const k in put) s.put(put[k], k); }); },
  };
}
/** 沒有資料庫時、測試時用：只在記憶體 @returns {Vault} */
export function memoryVault() { const m = new Map(); return { getAll: async keys => keys.map(k => m.get(k)), write: async (put, drop) => { for (const k of drop) m.delete(k); for (const k in put) m.set(k, structuredClone(put[k])); } }; }
