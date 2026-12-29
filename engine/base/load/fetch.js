// 下載一個檔：重試、核對內容雜湊、分先後、同時最多幾個。不知道檔案是什麼。
/** 原因代號：`closed` 是正常收場，不顯示、不記錯 @typedef {'closed' | 'net' | 'hash' | 'parse'} LoadWhy */
export class LoadError extends Error {
  /** @param {LoadWhy} why @param {string} [url] @param {unknown} [cause] */
  constructor(why, url = '', cause) { super(why, { cause }); this.name = 'LoadError'; this.why = why; this.url = url; }
}
export const closed = () => new LoadError('closed');
/** @param {unknown} e */
export const isClosed = e => e instanceof LoadError && e.why === 'closed';

/** 檔名本身就是內容雜湊的：拿出雜湊，沒有就是空字串 @param {string} url */
export const hashIn = url => /(?:^|\/)([0-9a-f]{20})\.\w+(?:[?#]|$)/.exec(url)?.[1] || '';
/** @param {ArrayBuffer} buf */
export async function sha20(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  let s = ''; for (let i = 0; i < 10; i++) s += d[i].toString(16).padStart(2, '0');
  return s;
}

/**
 * @typedef {{ fetch: (url: string, o?: { signal?: AbortSignal, cache?: RequestCache }) => Promise<Response>, retrySec: readonly number[], parallel?: number,
 *   sleep?: (sec: number, signal?: AbortSignal) => Promise<void>, hash?: (b: ArrayBuffer) => Promise<string>, onBytes?: (url: string, bytes: number) => void }} FetchParts
 */
/** @param {number} sec @param {AbortSignal} [signal] @returns {Promise<void>} */
const wait = (sec, signal) => new Promise((ok, no) => {
  if (signal?.aborted) return no(closed());
  const stop = () => { clearTimeout(t); no(closed()); };
  const t = setTimeout(() => { signal?.removeEventListener('abort', stop); ok(); }, sec * 1000);
  signal?.addEventListener('abort', stop, { once: true });
});

/** @param {FetchParts} parts */
export function makeFetcher({ fetch, retrySec, parallel = 6, sleep = wait, hash = sha20, onBytes = () => {} }) {
  /** @type {{ rank: number, n: number, go: () => void }[]} */
  const queue = [];
  let running = 0, n = 0;
  const next = () => { while (running < parallel && queue.length) { queue.sort((a, b) => a.rank - b.rank || a.n - b.n); running++; queue.shift()?.go(); } };
  /** 排隊；數字小的先 @param {number} rank @param {AbortSignal} [signal] @returns {Promise<void>} */
  const seat = (rank, signal) => new Promise((ok, no) => {
    const me = { rank, n: n++, go: () => { signal?.removeEventListener('abort', stop); ok(); } };
    const stop = () => { const i = queue.indexOf(me); if (i >= 0) { queue.splice(i, 1); no(closed()); } };
    signal?.addEventListener('abort', stop, { once: true });
    queue.push(me); next();
  });
  const done = () => { running--; next(); };

  /** @param {string} url @param {AbortSignal | undefined} signal @param {boolean} fresh 繞過快取 */
  async function once(url, signal, fresh) {
    const r = await fetch(url, { ...(signal && { signal }), ...(fresh && { cache: /** @type {RequestCache} */ ('reload') }) });
    if (!r.ok) throw new LoadError('net', url, r.status);
    const buf = await r.arrayBuffer(); onBytes(url, buf.byteLength);
    const want = hashIn(url);
    if (want && await hash(buf) !== want) throw new LoadError('hash', url);
    return buf;
  }
  /**
   * 重試 3 次（隔 1、2、4 秒）；雜湊不對就繞過快取馬上再抓一次。都做完才算失敗。
   * @param {string} url @param {{ signal?: AbortSignal, rank?: number }} [o] @returns {Promise<ArrayBuffer>}
   */
  async function get(url, { signal, rank = 0 } = {}) {
    if (signal?.aborted) throw closed();
    let fresh = false, again = false, tries = 0;
    for (;;) {
      await seat(rank, signal);
      try { return await once(url, signal, fresh); } catch (e) {
        if (signal?.aborted) throw closed();
        const err = e instanceof LoadError ? e : new LoadError('net', url, e);
        // 錯的回應也可能被瀏覽器記住：之後每一次都繞過快取
        fresh = true;
        if (err.why === 'hash' && !again) { again = true; continue; }
        if (tries >= retrySec.length) throw err;
      } finally { done(); }
      await sleep(retrySec[tries++], signal);
    }
  }
  return {
    get,
    /** @param {string} url @param {{ signal?: AbortSignal, rank?: number }} [o] @returns {Promise<import('../../public.d.ts').Json>} */
    async json(url, o) {
      const b = await get(url, o);
      try { return JSON.parse(new TextDecoder().decode(b)); } catch (e) { throw new LoadError('parse', url, e); }
    },
    get running() { return running; }, get waiting() { return queue.length; },
  };
}
