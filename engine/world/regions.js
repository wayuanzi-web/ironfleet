// 近處的細節一塊一塊載入、一塊一塊放掉。只管「先載哪一塊、該放哪一塊」，怎麼載由 `open` 決定；數字讀上限檔的 `view.sceneRings.nearLoad`。
/** 一塊載好的東西 @typedef {{ bytes: number, free: () => void }} Piece */
/** @typedef {{ i: number, j: number, stop: AbortController, piece: Piece | null }} Region */

/** 一次最多同時抓幾塊 */
const BUSY = 2;

/**
 * @param {{ near: { tileM: number, aheadSec: number, releaseM: number }, reachM: number, list: readonly (readonly [number, number])[], open: (i: number, j: number, signal: AbortSignal) => Promise<Piece>, note?: (what: string, detail: unknown) => void }} o
 * `list`＝有細節的是哪幾塊（往東第 i、往南第 j，(0, 0) 的西北角在場景中心）；`reachM`＝離這麼近的都要
 */
export function makeRegions({ near, reachM, list, open, note = () => {} }) {
  const S = near.tileM, all = /** @type {Map<string, Region>} */ (new Map()), broken = new Set(); let busy = 0, shut = false, x = 0, z = 0;
  /** 離那一塊多遠；在裡面是 0 */
  const far = (/** @type {number} */ px, /** @type {number} */ pz, /** @type {number} */ i, /** @type {number} */ j) => Math.hypot(Math.max(i * S - px, 0, px - (i + 1) * S), Math.max(j * S - pz, 0, pz - (j + 1) * S));
  /** 要哪幾塊，先後排好：腳下的 → 往前飛會到的 → 其餘由近到遠 @param {number} vx @param {number} vz */
  function wanted(vx, vz) {
    const out = [], speed = Math.hypot(vx, vz), steps = Math.ceil(speed * near.aheadSec / (S / 2));
    for (const [i, j] of list) {
      const d = far(x, z, i, j); let when = d === 0 ? 0 : Infinity; for (let k = 1; k <= steps && when === Infinity; k++) { const t = near.aheadSec * k / steps; if (far(x + vx * t, z + vz * t, i, j) < S * .25) when = t; }
      if (d <= reachM || when < Infinity) out.push({ i, j, d, when, key: `${i}|${j}` });
    }
    return out.sort((a, b) => a.when - b.when || a.d - b.d);
  }
  const drop = (/** @type {string} */ k, /** @type {Region} */ r) => { all.delete(k); r.stop.abort(); const n = r.piece?.bytes ?? 0; r.piece?.free(); r.piece = null; return n; };
  return {
    /** 每一格叫一次：玩家在哪、往哪飛多快（公尺／秒） @param {{ x: number, z: number, vx?: number, vz?: number }} p */
    frame(p) {
      if (shut) return; x = p.x; z = p.z; if (busy >= BUSY) return;
      for (const w of wanted(p.vx ?? 0, p.vz ?? 0)) {
        if (busy >= BUSY) return; if (all.has(w.key) || broken.has(w.key)) continue;
        const r = /** @type {Region} */ ({ i: w.i, j: w.j, stop: new AbortController(), piece: null }); all.set(w.key, r); busy++;
        // 等的時候可能已經收掉或放掉：晚到的直接還回去。抓壞的記著，這一場不再試，平常那一份地面照樣看得到
        open(w.i, w.j, r.stop.signal).then(v => { if (all.get(w.key) === r) r.piece = v; else v.free(); }, e => { if (all.get(w.key) === r) { all.delete(w.key); broken.add(w.key); note('region', e); } }).finally(() => { busy--; });
      }
    },
    /** 記憶體不夠才叫：離開 `releaseM` 以外的，遠的先放，放夠就停。回傳放了多少 @param {number} need */
    shed(need) { let n = 0; for (const [k, r] of [...all].map(([k, r]) => /** @type {const} */ ([k, r, far(x, z, r.i, r.j)])).filter(v => v[2] > near.releaseM).sort((a, b) => b[2] - a[2])) { if (n >= need) break; n += drop(k, r); } return n; },
    get stat() { let bytes = 0, ready = 0; for (const r of all.values()) if (r.piece) { ready++; bytes += r.piece.bytes; } return { ready, busy, bytes }; },
    close() { shut = true; for (const [k, r] of [...all]) drop(k, r); },
  };
}
