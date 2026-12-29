// 每一台自己的受損與火勢：把分區的狀態畫進圖集裡屬於它的那一格，著色器照位置去查。全部的單位共用一張圖，所以多幾台都不多畫一次。
import { DataTexture, LinearFilter, RGFormat, UnsignedByteType } from 'three';
import { TILE } from './glsl.js';
/** 三級受損的門檻，和設計書、展示頁同一組 */
export const LEVELS = [.35, .7, 1];
const HZ = 10, HALF = TILE.h / 2, clamp = (/** @type {number} */ x) => (x < 0 ? 0 : x > 1 ? 1 : x), ease = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** 一個分區離某一點多近（0–1）。`q` 有一軸是 null 就不看那一軸 @param {any} z @param {(number | null)[]} q @param {number[]} soft 每一軸邊緣多寬 */
export function cover(z, q, soft) {
  const at = z.at || [0, 0, 0]; let lo = [-1e9, -1e9, -1e9], hi = [1e9, 1e9, 1e9];
  if (z.shape === 'section') { lo = [-1e9, z.y0, z.z0]; hi = [1e9, z.y1, z.z1]; }
  else if (z.shape === 'box') { lo = at.map((/** @type {number} */ v, /** @type {number} */ i) => v - z.size[i] / 2); hi = at.map((/** @type {number} */ v, /** @type {number} */ i) => v + z.size[i] / 2); }
  else { // 球與膠囊：到中線的距離
    const to = z.to || at, r = z.r || 1; let t = 0, len = 0; for (let i = 0; i < 3; i++) if (q[i] !== null) { t += (/** @type {number} */ (q[i]) - at[i]) * (to[i] - at[i]); len += (to[i] - at[i]) ** 2; }
    t = len ? clamp(t / len) : 0; let d = 0, w = 0; for (let i = 0; i < 3; i++) if (q[i] !== null) { d += (/** @type {number} */ (q[i]) - at[i] - t * (to[i] - at[i])) ** 2; w = Math.max(w, soft[i] * .5); } return 1 - ease(r * .8, r * 1.3 + w, Math.sqrt(d));
  }
  let k = 1; for (let i = 0; i < 3; i++) { const v = q[i]; if (v !== null) k = Math.min(k, 1 - ease(0, soft[i], Math.max(lo[i] - v, v - hi[i]))); } return k;
}
/** 分區現在壞幾成 @param {{ state: string, hpFrac: number }} z */
export const hurtOf = z => (z.state === 'destroyed' ? 1 : clamp(1 - z.hpFrac));

export function makeMarks() {
  const W = TILE.w * TILE.cols, H = TILE.h * TILE.rows, data = new Uint8Array(W * H * 2), tex = new DataTexture(data, W, H, RGFormat, UnsignedByteType); tex.magFilter = tex.minFilter = LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
  /** @type {Map<number, { slot: number, sum: number, at: number, seen: number, mark: [number, number, number, number] }>} */ const all = new Map(); const free = Array.from({ length: TILE.cols * TILE.rows }, (_, i) => TILE.cols * TILE.rows - 1 - i);
  let tick = 0, paints = 0;
  /** @param {number} slot @param {{ z: any, h: number, f: number }[]} list @param {{ lo: number[], hi: number[] }} box */
  function paint(slot, list, box) {
    const x0 = slot % TILE.cols * TILE.w, y0 = Math.floor(slot / TILE.cols) * TILE.h, s = box.hi.map((h, i) => h - box.lo[i]), soft = [s[0] / HALF, s[1] / HALF, Math.max(s[2] / TILE.w * 1.5, s[2] * .02)];
    for (let j = 0; j < TILE.h; j++) for (let i = 0; i < TILE.w; i++) {
      const z = box.lo[2] + i / (TILE.w - 1) * s[2], low = j < HALF, v = low ? box.lo[1] + j / (HALF - 1) * s[1] : box.lo[0] + (j - HALF) / (HALF - 1) * s[0]; let h = 0, f = 0;
      for (const q of list) { const k = cover(q.z, low ? [null, v, z] : [v, null, z], soft); h = Math.max(h, q.h * k); f = Math.max(f, q.f * k); }
      const o = ((y0 + j) * W + x0 + i) * 2; data[o] = Math.round(h * 255); data[o + 1] = Math.round(f * 255);
    }
    tex.needsUpdate = true; paints++;
  }
  return {
    tex, get stat() { return { units: all.size, paints }; },
    begin() { tick++; },
    /**
     * 這一台現在的四個數字：[第幾格（−1 沒有）, 速度, 整台受損, 整台火勢]。分區沒變就不重畫；變了一秒最多重畫十次
     * @param {number} id @param {any} u `UnitView` @param {{ body: any, box: { lo: number[], hi: number[] } } | null} m @param {number} now
     */
    of(id, u, m, now) {
      let s = all.get(id); if (!s) all.set(id, s = { slot: -1, sum: 0, at: -1e9, seen: 0, mark: [-1, 0, 0, 0] }); s.seen = tick; const k = s.mark; k[1] = Math.hypot(u.vel[0], u.vel[1], u.vel[2]);
      let sum = u.life === 'ok' ? 0 : u.life.length; for (const z in u.zones) { const v = u.zones[z]; sum = (sum * 31 + Math.round(hurtOf(v) * 200) * 7 + Math.round(v.fire * 60)) % 1e9; }
      if (sum === s.sum || Math.abs(now - s.at) < 1 / HZ) return k; s.sum = sum; s.at = now;
      const known = m?.body?.zones, list = []; let worst = 0, n = 0, fire = 0;
      for (const id2 in u.zones) { const v = u.zones[id2], h = hurtOf(v), z = known?.find((/** @type {any} */ x) => x.zone === id2); if (z && (h > 0 || v.fire > 0)) list.push({ z, h, f: clamp(v.fire) }); if (!z) { worst += h; fire = Math.max(fire, clamp(v.fire)); } n++; }
      // 沒有位置資料的分區：平均後算在整台上。已經沒救的，整台至少燻黑
      k[2] = Math.max(n && !list.length ? worst / n : 0, u.life === 'dying' || u.life === 'gone' ? .5 : 0); k[3] = list.length ? 0 : fire;
      if (list.length && m) { if (s.slot < 0 && free.length) s.slot = /** @type {number} */ (free.pop()); if (s.slot >= 0) paint(s.slot, list, m.box); else { k[2] = Math.max(k[2], list.reduce((a, q) => a + q.h, 0) / n); } }
      else if (s.slot >= 0) { free.push(s.slot); s.slot = -1; }
      k[0] = s.slot; return k;
    },
    end() { for (const [id, s] of all) if (s.seen !== tick) { if (s.slot >= 0) free.push(s.slot); all.delete(id); } },
    clear() { for (const s of all.values()) if (s.slot >= 0) free.push(s.slot); all.clear(); },
    lost() { tex.needsUpdate = true; }, close() { tex.dispose(); },
  };
}
