// 一格地面算成兩小張圖：每個頂點多高，和每一點的坡向、顏色。高度叫的就是模擬問的那一支函式（含彈坑），所以畫面和模擬不會有兩份地形。純計算，不碰顯示卡。
import { clamp } from '../num.js';
import { CELLS } from './rings.js';
/** @typedef {import('./rings.js').Tile} Tile */
/** 一邊幾個頂點；坡向與顏色每邊幾點（頂點之間再多一點） */
export const VERTS = CELLS + 1, TEXELS = CELLS * 2 + 1;
const GRID = TEXELS + 2;

/** 地面種類長什麼樣：顏色（場景線性）、多粗糙、多像草木【預設】；沒列的照土 */
const LOOKS = /** @type {Record<string, [number, number, number, number, number]>} */ ({
  seabed: [.30, .27, .19, .3, 0], reef: [.20, .22, .15, .8, 0], sand: [.38, .32, .215, .35, 0], 'coral-sand': [.44, .40, .315, .35, 0], grass: [.066, .080, .030, .7, .6], jungle: [.024, .040, .015, 1, 1], forest: [.024, .040, .015, 1, 1],
  soil: [.14, .092, .055, .75, .05], mud: [.075, .058, .040, .4, 0], rock: [.15, .14, .125, 1, 0], rubble: [.17, .155, .135, 1, 0], road: [.20, .17, .13, .3, 0], concrete: [.30, .29, .27, .1, 0],
});
const lookOf = (/** @type {string} */ id) => LOOKS[id] ?? LOOKS.soil, SCORCH = [.060, .046, .034], EJECTA = [.19, .15, .105];

/** 固定的雜訊 0–1，讓不同地面的交界不是一格一格的 @param {number} x @param {number} z */
function rough(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const h = (/** @type {number} */ p, /** @type {number} */ q) => { let k = Math.imul(p, 374761393) + Math.imul(q, 668265263) | 0; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; };
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
}

/**
 * @param {{ ground: import('../terrain.js').Ground, height: (x: number, z: number) => number, half: number, marks: () => readonly any[] }} o
 * `height`＝含彈坑的地面高，和模擬同一支
 */
export function makeBaker({ ground: g, height, half, marks }) {
  const H = new Float64Array(GRID * GRID), map = g.map, R = g.info.radiusM, table = g.info.ground.map((/** @type {any} */ k) => lookOf(k.id)), out = [lookOf('sand'), lookOf(g.info.outer?.cover ?? 'jungle'), lookOf('seabed'), lookOf('rock')], c = [0, 0, 0, 0, 0];
  const mixin = (/** @type {readonly number[]} */ k, /** @type {number} */ w) => { for (let i = 0; i < 5; i++) c[i] += k[i] * w; };
  const byte = (/** @type {number} */ v) => Math.round(clamp(v, 0, 1) * 255);
  /** 這一點附近 `wide` 公尺平均起來是什麼地面 */
  function tint(/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ h, /** @type {number} */ wide, /** @type {number} */ steep) {
    c.fill(0);
    if (!map || Math.abs(x) > R || Math.abs(z) > R) { if (map || h < 3) mixin(h < 0 ? out[2] : h < 3 ? out[0] : out[1], 1); else mixin(table[0], 1); if (h >= 3 && steep > .75) { const k = Math.min(1, (steep - .75) * 2.5); for (let i = 0; i < 5; i++) c[i] += (out[3][i] - c[i]) * k; } return; }
    const { cells, n, m } = map, at = (/** @type {number} */ i, /** @type {number} */ j) => table[cells[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)]] ?? LOOKS.soil;
    if (wide > m) { const k = Math.min(4, Math.ceil(wide / m)); for (let q = 0; q < k; q++) for (let p = 0; p < k; p++) mixin(at(Math.floor((x + ((p + .5) / k - .5) * wide + R) / m), Math.floor((z + ((q + .5) / k - .5) * wide + R) / m)), 1 / (k * k)); return; }
    // 比一格還細：四格之間漸變。人鋪的路面邊要直，自然的地面邊要歪
    const u0 = (x + R) / m - .5, v0 = (z + R) / m - .5, hard = at(Math.round(u0), Math.round(v0))[3] <= .3, w = hard ? 0 : .9, u = u0 + (rough(x / m / 1.7, z / m / 1.7) - .5) * w, v = v0 + (rough(x / m / 1.7 + 57, z / m / 1.7 - 31) - .5) * w, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    mixin(at(i, j), (1 - a) * (1 - b)); mixin(at(i + 1, j), a * (1 - b)); mixin(at(i, j + 1), (1 - a) * b); mixin(at(i + 1, j + 1), a * b);
  }
  /** @param {Tile} t @param {Float32Array} high 33×33 @param {Uint8Array} skin 65×65×4：坡向兩格、凹處多暗、草木多少 @param {Uint8Array} color 65×65×4：顏色（開根號存，暗的才夠細）、多粗糙 @returns {[number, number]} 這一格最低、最高 */
  return function bake(t, high, skin, color) {
    const s = t.step / 2, near = marks().filter(m => { const r = m.radiusM * 2 + 2 * t.step; return m.at[0] > t.x - r && m.at[0] < t.x + CELLS * t.step + r && m.at[2] > t.z - r && m.at[2] < t.z + CELLS * t.step + r; });
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) H[j * GRID + i] = height(clamp(t.x + (i - 1) * s, -half, half), clamp(t.z + (j - 1) * s, -half, half));
    for (let j = 0; j < VERTS; j++) for (let i = 0; i < VERTS; i++) { const h = H[(2 * j + 1) * GRID + 2 * i + 1]; high[j * VERTS + i] = h; if (h < lo) lo = h; if (h > hi) hi = h; }
    for (let j = 0, o = 0; j < TEXELS; j++) for (let i = 0; i < TEXELS; i++, o += 4) {
      const k = (j + 1) * GRID + i + 1, h = H[k], dx = (H[k + 1] - H[k - 1]) / (2 * s), dz = (H[k + GRID] - H[k - GRID]) / (2 * s), l = Math.hypot(dx, 1, dz), x = t.x + i * s, z = t.z + j * s, hollow = (H[k + 1] + H[k - 1] + H[k + GRID] + H[k - GRID]) / 4 - h;
      tint(x, z, h, s, Math.hypot(dx, dz));
      for (const m of near) {
        // 坑比一點還小的時候，照面積算有多深的顏色，遠處才不會一閃一閃
        const r = Math.max(m.radiusM, s * .8), share = (m.radiusM / r) ** 2, q = Math.hypot(x - m.at[0], z - m.at[2]) / r; if (q > 1.9) continue;
        const ragged = q + (rough(x * .9, z * .9) - .5) * .5, dark = clamp((1.05 - ragged) * 4, 0, 1) * share * .85, thrown = clamp((1.8 - ragged) * 1.6, 0, 1) * share * .6 * (1 - dark);
        for (let n = 0; n < 3; n++) c[n] += (EJECTA[n] - c[n]) * thrown; for (let n = 0; n < 3; n++) c[n] += (SCORCH[n] - c[n]) * dark; c[3] += (.9 - c[3]) * Math.max(dark, thrown); c[4] *= 1 - Math.max(dark, thrown);
      }
      skin[o] = byte(-dx / l * .5 + .5); skin[o + 1] = byte(-dz / l * .5 + .5); skin[o + 2] = byte(.5 - hollow / s * 1.6); skin[o + 3] = byte(c[4]);
      color[o] = byte(Math.sqrt(c[0])); color[o + 1] = byte(Math.sqrt(c[1])); color[o + 2] = byte(Math.sqrt(c[2])); color[o + 3] = byte(c[3]);
    }
    return [lo, hi];
  };
}

/** @typedef {{ tile: Tile, layer: number, used: number, dirty: boolean, far: number, lo: number, hi: number }} Slot */
/** 顯示卡上那一疊圖誰放在第幾張；滿了就換掉最久沒用到的（一樣久的，先換相對最遠的），這一格正在用的不換 @param {number} count */
export function makeSlots(count) {
  const all = /** @type {Map<number, Slot>} */ (new Map()); let free = Array.from({ length: count }, (_, i) => count - 1 - i), tick = 0;
  return {
    all, get used() { return all.size; }, next() { tick++; },
    /** 有沒有這一格；`seen`＝鏡頭看得到，正在用。背後的只算上一格用過，缺位子時先讓 */
    ready: (/** @type {number} */ key, seen = true, d = 0) => { const s = all.get(key); if (s) { s.far = d / s.tile.step; s.used = Math.max(s.used, seen ? tick : tick - 1); } return !!s; },
    /** 要一張；沒有能讓的就回 null。看得到的可以換掉背後的 @param {Tile} tile @returns {Slot | null} */
    take(tile, seen = true) {
      if (!free.length) { let old = /** @type {Slot | null} */ (null); for (const s of all.values()) if (s.used < (seen ? tick : tick - 1) && (!old || s.used < old.used || s.used === old.used && s.far > old.far)) old = s; if (!old) return null; all.delete(old.tile.key); free.push(old.layer); }
      const s = { tile, layer: /** @type {number} */ (free.pop()), used: seen ? tick : tick - 1, dirty: false, far: 0, lo: 0, hi: 0 }; all.set(tile.key, s); return s;
    },
    /** 這一塊的地面變了：碰到的每一層都要重算 @param {number} x @param {number} z @param {number} r */
    touch(x, z, r) { for (const s of all.values()) { const t = s.tile, e = 2 * t.step, size = CELLS * t.step; if (x + r + e >= t.x && x - r - e <= t.x + size && z + r + e >= t.z && z - r - e <= t.z + size) s.dirty = true; } },
    /** 要重算而且最近還在用的，細的先 @returns {Slot[]} */
    dirty: () => [...all.values()].filter(s => s.dirty && s.used >= tick - 2).sort((a, b) => a.tile.level - b.tile.level),
    /** 全部不要：圖形環境斷過、收掉 */
    clear() { all.clear(); free = Array.from({ length: count }, (_, i) => count - 1 - i); },
  };
}
