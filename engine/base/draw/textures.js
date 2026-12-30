// 貼圖：同一個檔全場只有一份，先用一半尺寸，原尺寸在背景好了才換，一次只換一張。上傳完就丟掉解開的圖，不佔兩份。
import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Source, Texture } from 'three';
import { textureBytes } from '../ledger.js';
/** 清單裡的一格 @typedef {{ file: string, bytes: number, tris?: number, z0?: number | null, z1?: number | null }} FileRow */
/** @typedef {{ half: FileRow | null, full: FileRow | null }} Pair */
/** `refs`＝幾個模型檔要它；`users`＝材質真的用到的那幾份；`open`＝解開的圖還在手上；`spaces`＝傳過哪幾種顏色空間
 * @typedef {{ key: string, pair: Pair, refs: number, source: Source, users: Set<Texture>, tier: 'half' | 'full', busy: Promise<void> | null, unbook: () => void, open: boolean, spaces: Set<string>, sent: WeakSet<Texture>, warming: Promise<void> | null }} Sheet */

/** 解圖在背景執行緒做；舊的瀏覽器退回一般的圖片元素 @param {ArrayBuffer} buf */
async function decode(buf) {
  const blob = new Blob([buf]);
  try { return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch {
    const url = URL.createObjectURL(blob);
    try { const i = new Image(); i.src = url; await i.decode(); return i; } finally { URL.revokeObjectURL(url); }
  }
}
/** 只有 `put` 換內容時才算新的一版。讀檔的人抄一份貼圖，會順手把共用的來源標成「要重傳」；別的檔這時候正好在登記，就會拿已經丟掉的圖再傳一次。所以從外面標的一律不理 */
function ownSource() { const s = new Source(null); Object.defineProperty(s, 'needsUpdate', { set() {} }); return s; }
const shutImage = (/** @type {any} */ img) => img?.close?.();

/** `upload`：排進「每格最多 2 毫秒」那一隊，傳上顯示卡才算好 @param {{ get: (file: string, rank: number, signal?: AbortSignal) => Promise<ArrayBuffer>, ledger: import('../../public.d.ts').MemoryLedger, upload: (t: Texture) => Promise<void> }} parts */
export function makeTextures({ get, ledger, upload }) {
  /** @type {Map<string, Sheet>} */
  const all = new Map();
  // 用來源認，不用貼圖認：讀檔時同一張可能多抄一份，抄出來的來源是同一個
  /** @type {WeakMap<Source, Sheet>} */
  const bySource = new WeakMap();
  /** @param {Sheet} s @param {'half' | 'full'} tier @param {number} rank @param {AbortSignal} [signal] @param {boolean} [inside] 正在 `warm` 裡面叫的 */
  async function put(s, tier, rank, signal, inside) {
    const row = /** @type {FileRow} */ (s.pair[tier]), img = await decode(await get(row.file, rank, signal));
    if (!s.refs || signal?.aborted) return shutImage(img);
    const book = ledger.add('texture', textureBytes(img.width, img.height), row.file), old = s.open ? s.source.data : null;
    // 尺寸變了，顯示卡上那一塊要重開：先放舊的，再換內容
    for (const t of s.users) t.dispose();
    s.unbook(); s.unbook = book; s.source.data = img; s.source.version++; s.tier = tier; s.open = true; s.spaces.clear(); s.sent = new WeakSet();
    shutImage(old);
    for (const t of s.users) t.version++;
    if (!inside) await warm(s);
  }
  /**
   * 每一個用到的都要真的登記到顯示卡那一塊（不傳內容也要登記，不然最早那一個放掉時，整塊會被一起刪掉）。全部傳完，解開的圖就丟掉；之後要重傳從瀏覽器快取重讀
   * @param {Sheet} s
   */
  function warm(s) {
    return s.warming ||= (async () => {
      for (;;) {
        const t = [...s.users].find(u => !s.sent.has(u)); if (!t) break;
        if (!s.open && !s.spaces.has(t.colorSpace)) { await put(s, s.tier, 0, undefined, true); continue; }
        await upload(t); s.sent.add(t); s.spaces.add(t.colorSpace);
      }
      if (s.open && s.users.size) { s.open = false; shutImage(s.source.data); }
    })().finally(() => { s.warming = null; });
  }
  let chain = Promise.resolve();
  const self = {
    all, warm,
    /**
     * 要一張。先給一半尺寸的；沒有一半的就直接給原尺寸
     * @param {Pair} pair @param {Partial<{ wrapS: number, wrapT: number, magFilter: number, minFilter: number }>} look @param {number} rank @param {AbortSignal} [signal]
     */
    async take(pair, look, rank, signal) {
      const row = pair.half || pair.full; if (!row) throw Error('這張貼圖兩種尺寸都沒有');
      const key = `${row.file}|${look.wrapS}|${look.wrapT}|${look.magFilter}|${look.minFilter}`;
      let s = all.get(key);
      if (!s) { all.set(key, s = { key, pair, refs: 0, source: ownSource(), users: new Set(), tier: 'half', busy: null, unbook: () => {}, open: false, spaces: new Set(), sent: new WeakSet(), warming: null }); bySource.set(s.source, s); }
      const me = s; me.refs++; if (!me.pair.full && pair.full) me.pair = pair;
      const t = new Texture();
      t.source = me.source; t.flipY = false; t.wrapS = /** @type {any} */ (look.wrapS ?? RepeatWrapping); t.wrapT = /** @type {any} */ (look.wrapT ?? RepeatWrapping);
      t.magFilter = /** @type {any} */ (look.magFilter ?? LinearFilter); t.minFilter = /** @type {any} */ (look.minFilter ?? LinearMipmapLinearFilter); t.anisotropy = 8; t.name = row.file;
      try { if (!me.source.data) await (me.busy ||= put(me, me.pair.half ? 'half' : 'full', rank).finally(() => { me.busy = null; })); } catch (e) { self.drop(t); throw e; }
      if (signal?.aborted) { self.drop(t); signal.throwIfAborted(); }
      return t;
    },
    /** 材質真的用到的那一份要登記，換圖時才會一起換 @param {Texture} t @returns {Sheet | undefined} */
    use(t) { const s = bySource.get(t.source); if (s && !s.users.has(t)) { s.users.add(t); t.version++; } return s; },
    /** 材質不用了 @param {Texture} t */
    leave(t) { const s = bySource.get(t.source); if (s?.users.delete(t)) t.dispose(); },
    /** 還 `take` 那一次 @param {Texture} t */
    drop(t) {
      const s = bySource.get(t.source); if (!s || --s.refs > 0) return;
      for (const u of s.users) u.dispose(); s.users.clear();
      if (s.open) shutImage(s.source.data); s.open = false; s.source.data = null; s.unbook(); s.unbook = () => {}; all.delete(s.key);
    },
    /** 換成原尺寸，或退回一半；一次一張，排隊做 @param {Sheet} s @param {'half' | 'full'} tier @param {number} rank @param {AbortSignal} [signal] */
    swap(s, tier, rank, signal) {
      if (!s.pair[tier]) return Promise.resolve();
      const go = async () => { if (s.refs && s.tier !== tier) await put(s, tier, rank, signal); };
      const p = chain.then(go, go); chain = p.catch(() => {}); return p;
    },
    /** 圖形環境中斷以後：從瀏覽器快取重讀 @param {Sheet} s */
    restore: s => (s.refs && s.source.data ? put(s, s.tier, -1) : Promise.resolve()),
  };
  return self;
}
