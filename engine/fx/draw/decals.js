// 貼在海面或地面上的一片：浪環、泡沫、焦痕、油、光斑。一樣是「出生寫一次，之後照公式算」。純計算。
/** 種類：泡沫與浪環、焦痕、油膜、光斑（加亮） */
export const MARK = { foam: 0, scorch: 1, oil: 2, light: 3 };
/**
 * `r0`→`r1` 外圈半徑、`inner` 內圈是外圈的幾成（0＝實心）、`wet` 跟著浪起伏、`level` 1–3 擠滿時誰先讓
 * @typedef {{ kind: number, t: number, dur: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, r0: number, r1: number, inner: number, r: number, gr: number, b: number, a: number, in: number, fade: number, wet: number, seed: number, level: number, wx: number, wz: number }} Mark
 */
const REST = { nx: 0, ny: 1, nz: 0, inner: 0, a: 1, in: 0.05, fade: 1, wet: 0, level: 2, wx: 0, wz: 0, seed: 0 };
/** @param {any} o @returns {Mark} */
export const mark = o => ({ ...REST, ...o });
export const ROW = 16;
/** @param {number} most 同時最多幾片 @param {number} [quick] 每一格最多幾片只活一格的 */
export function makeDecals(most, quick = 24) {
  let list = /** @type {Mark[]} */ ([]), once = /** @type {Mark[]} */ ([]), n = 0, lost = 0;
  const rows = new Float32Array((most + quick) * ROW);
  const row = (/** @type {Mark} */ m, /** @type {number} */ age, /** @type {readonly number[]} */ eye) => {
    const u = Math.min(1, age / m.dur), r = m.r0 + (m.r1 - m.r0) * (1 - (1 - u) ** 2), a = m.a * (m.in > 0 ? Math.min(1, u / m.in) : 1) * (1 - u) ** m.fade; if (a < 0.004 || r <= 0) return;
    rows.set([m.x + m.wx * age - eye[0], m.y, m.z + m.wz * age - eye[2], r, m.nx, m.ny, m.nz, m.inner, m.r, m.gr, m.b, a, m.kind, m.seed, m.wet, u], n * ROW); n++;
  };
  return {
    rows, most,
    /** @param {Mark} m */
    add(m) {
      if (list.length >= most) { let k = -1, worst = Infinity; list.forEach((x, i) => { const s = x.level * 1e4 + (x.t + x.dur - m.t); if (x.level <= m.level && s < worst) { worst = s; k = i; } }); lost++; if (k < 0) return false; list.splice(k, 1); }
      list.push(m); return true;
    },
    /** 只演這一格的（光斑） @param {Mark} m */ quick(m) { if (once.length < quick) once.push(m); },
    /** @param {number} t @param {readonly number[]} eye */
    draw(t, eye) { n = 0; list = list.filter(m => t < m.t + m.dur); for (const m of list) if (t >= m.t) row(m, t - m.t, eye); for (const m of once) row({ ...m, in: 0 }, 0, eye); once = []; return n; },
    clear() { list = []; once = []; n = 0; },
    get stat() { return { live: n, lost }; },
  };
}
/** @typedef {ReturnType<typeof makeDecals>} Decals */
