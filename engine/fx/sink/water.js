// 正在沉的船推動旁邊的海：照錄製的水線（一站一站，左右各一點），推那一塊互動海面。只推水，不改船；每次照「錄製的第幾秒」算，拖回去重放也一樣。
import { surf } from '../../ship/flood/record.js';
const { abs, hypot, max, min } = Math;
/** 每隔幾秒推一次；看多久以前的水線來算快慢；一次推幾段（左右各一下） */ export const EVERY = 0.12, BACK = 0.2, SPANS = 8;
/** 互動海面的一下，寫法見 `sea/steps.js` @typedef {import('../sea/steps.js').Push} Push */

/**
 * 這一刻水線上要推哪幾下，錄製的座標。`phase` 0 或 1：單數段和雙數段輪流
 * @param {any} rec @param {number} r @param {number} k 船多大（和標準的大船比） @param {number} phase
 * @returns {Omit<Push, 't'>[]}
 */
export function edges(rec, r, k, phase = 0) {
  const N = rec.NS, A = new Float32Array(N * 8), B = new Float32Array(N * 8), out = /** @type {Omit<Push, 't'>[]} */ ([]), each = max(2, Math.ceil(N / SPANS)); surf(rec, max(0, r - BACK), A); surf(rec, r, B);
  const wet = (/** @type {Float32Array} */ W, /** @type {number} */ i) => W[i * 8] === W[i * 8] && W[i * 8 + 6] > 0.5;
  for (let g = 0; g * each < N; g++) {
    const a = g * each, b = min(N - 1, a + each), now = /** @type {number[]} */ ([]), was = /** @type {number[]} */ ([]); for (let i = a; i <= b; i++) { if (wet(B, i)) now.push(i); if (wet(A, i)) was.push(i); }
    // 這一段剛剛整個沒入：水從兩邊蓋上來，留一片白
    if (!now.length && was.length) { const i = was[0] * 8, j = was[was.length - 1] * 8; out.push({ x: (A[i] + A[i + 3]) / 2, z: (A[i + 2] + A[i + 5]) / 2, x2: (A[j] + A[j + 3]) / 2, z2: (A[j + 2] + A[j + 5]) / 2, R: 7 * k + 1, lift: -1.6 * k, foam: 1, milk: 1, dur: 0.7 }); continue; }
    if (now.length < 2 || g % 2 !== phase) continue;
    const i = now[0] * 8, j = now[now.length - 1] * 8, both = now.filter(n => was.includes(n)); let rate = 0; for (const n of now) rate += B[n * 8 + 7] / now.length;
    for (const s of [0, 3]) {
      // 往外走多快：正的是船身把水推開，負的是船身退開、水補進來
      let go = 0; for (const n of both) go += (B[n * 8 + s] - A[n * 8 + s]) * (s ? 1 : -1) / min(BACK, max(r, 0.01)) / both.length; go = max(-9, min(9, go)); const busy = min(1, abs(go) / 2.4 + abs(rate) / (18 * k * k + 3)); if (busy < 0.05) continue;
      out.push({ x: B[i + s], z: B[i + s + 2], x2: B[j + s], z2: B[j + s + 2], R: (2 + 2.5 * busy) * k + 0.8, lift: max(-1, min(1, go * 0.16)) * (0.35 + k), foam: 0.42 + 0.55 * busy, milk: 0.3 + 0.6 * busy, dur: EVERY * 2 });
    }
  }
  return out;
}

/** @param {(p: Push) => unknown} push 推一下，回傳有沒有收下 */
export function makeStir(push) {
  /** @type {Map<number, { next: number, phase: number, hold: number }>} */ const seen = new Map();
  return {
    /**
     * @param {{ id: number, rec: any, shape: { size: number, lengthM: number } }} s @param {number} r 錄製的第幾秒 @param {{ elements: ArrayLike<number> }} W 錄製的世界擺在哪 @param {number} t 畫面的時鐘
     */
    run(s, r, W, t) {
      let q = seen.get(s.id); if (!q || t < q.next - 1) seen.set(s.id, q = { next: -Infinity, phase: 0, hold: -Infinity }); if (t < q.next || r >= s.rec.dur) return; q.next = t + EVERY; q.phase ^= 1;
      const m = W.elements, k = max(0.3, min(1.2, s.shape.size)), list = edges(s.rec, r, k, q.phase); if (!list.length) return;
      const put = (/** @type {any} */ p) => { const x = m[0] * p.x + m[8] * p.z + m[12], z = m[2] * p.x + m[10] * p.z + m[14], x2 = p.x2 === undefined ? x : m[0] * p.x2 + m[8] * p.z2 + m[12], z2 = p.x2 === undefined ? z : m[2] * p.x2 + m[10] * p.z2 + m[14]; return push({ ...p, t, x, z, x2, z2 }); };
      // 先把整艘船的那一塊佔住；一格多大由這一下的半徑決定，要大到船頭船尾都在裡面
      const wide = max(2.2, s.shape.lengthM / 40); if (t > q.hold) { let x = 0, z = 0; for (const p of list) { x += p.x / list.length; z += p.z / list.length; } q.hold = t + 6; if (hypot(x, z) > s.shape.lengthM * 0.2) x = z = 0; put({ x, z, R: wide, lift: 0, foam: 0, milk: 0.05, dur: 0.1, hand: true, keepSec: 40 }); }
      for (const p of list) put({ ...p, R: max(p.R, wide * 0.4), join: true });
    },
    /** 船不在了 @param {number} id */ drop(id) { seen.delete(id); }, clear() { seen.clear(); },
  };
}
