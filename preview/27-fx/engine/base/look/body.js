// 一個模型的身體資料（分區、甲板、尺寸）→ 畫面要的幾個數字與小圖。沒有身體資料也畫得出來，只是少了靠位置才知道的細節。
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, NearestFilter, RGFormat, RGBAFormat, UnsignedByteType, Vector2, Vector3, Vector4 } from 'three';
/** 甲板陰影圖：前後幾格、左右幾格 */
export const AO = { w: 768, h: 96 };
/**
 * 一型的外觀設定，全部可以不寫。座標是模型公尺（船頭 −z、水線 0）
 * @typedef {{ grime?: number, seams?: number, deck?: 'wood' | 'steel' | 'linoleum' | 'own', deckTint?: number[], windows?: number[][], windowPitch?: [number, number], ports?: { z: [number, number], y: number, every: number, r: number, at?: number, open?: boolean }[], steelEnds?: [number, number], joint?: number, cable?: number, soot?: { top: number, half: number, z: [number, number] } }} LookNotes
 * `grime`＝鏽與髒污 0–1.5；`seams`＝焊縫；`deck`＝甲板鋪什麼（`own`＝貼圖已經畫好）；`deckTint`＝甲板再乘什麼顏色；`windows`＝[低, 高, 前, 後]；`ports`＝一排舷窗
 */
/** `hull.json` 裡這裡讀的幾格 @typedef {{ size?: { lo: number[], hi: number[] }, zones?: any[], points?: Record<string, any>, layout?: any, outline?: { rows: number[][], levels: number[] }, look?: LookNotes, drops?: Record<string, any> }} Body */

/** 每隔一段的外形：[前後, 甲板高, 甲板半寬, 水線半寬]。不是船就是 null @param {Body | null | undefined} body @returns {number[][] | null} */
export function rowsOf(body) {
  const d = body?.layout?.deck; if (Array.isArray(d) && d.length > 1 && d[0].length >= 4) return d;
  const o = body?.outline; if (!o?.rows?.length || !body?.layout) return null; const w = o.levels.findIndex(y => Math.abs(y) < .01); if (w < 0) return null;
  return o.rows.map(r => [r[0], r[1], Math.max(...r.slice(3)), r[3 + w]]);
}
/** 模型的外框 @param {Body | null | undefined} body @param {number} radius */
export function boxOf(body, radius) { const s = body?.size; return s?.lo && s?.hi ? { lo: s.lo, hi: s.hi } : { lo: [-radius, -radius, -radius], hi: [radius, radius, radius] }; }

/** 一個模型共用的著色器參數：每一層、每一片材質都指到這裡 @param {Body | null} body @param {number} radius */
export function makeSheet(body, radius) {
  const rows = rowsOf(body), L = body?.look || {}, box = boxOf(body, radius), half = rows ? Math.max(...rows.map(r => r[2])) + 1 : 1, z0 = rows ? rows[0][0] : 0, z1 = rows ? rows[rows.length - 1][0] : 1;
  let table = null;
  if (rows) { // 換成等距：查表快，也不必管原來隔多遠
    const n = Math.max(2, Math.min(256, Math.round((z1 - z0) / 4) + 1)), d = new Uint16Array(n * 2); let j = 0;
    for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * i / (n - 1); while (j < rows.length - 2 && rows[j + 1][0] < z) j++; const a = rows[j], b = rows[j + 1], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))), near = t < .5 ? a : b, jump = Math.abs(a[1] - b[1]) > 1; d[i * 2] = DataUtils.toHalfFloat(jump ? near[1] : a[1] + (b[1] - a[1]) * t); d[i * 2 + 1] = DataUtils.toHalfFloat(a[2] + (b[2] - a[2]) * t); }
    table = new DataTexture(d, n, 1, RGFormat, HalfFloatType); table.magFilter = table.minFilter = NearestFilter; table.needsUpdate = true;
  }
  const n = table ? table.image.width : 0, v4 = (/** @type {any[]} */ list, /** @type {number} */ k, /** @type {number[]} */ none) => Array.from({ length: k }, (_, i) => new Vector4(...(list[i] || none)));
  const soot = L.soot, ports = L.ports || [], kind = { wood: 0, steel: 1, linoleum: 2, own: -1 }[L.deck || 'own'] ?? -1, mid = rows ? rows[Math.floor(rows.length / 2)][1] : 0;
  const uniforms = {
    tDk: { value: /** @type {any} */ (table) }, uDk: { value: new Vector3(z0, n > 1 ? (n - 1) / (z1 - z0) : 0, n) }, tAo: { value: /** @type {any} */ (WHITE) }, uAoB: { value: new Vector4(z0, 1 / Math.max(1, z1 - z0), -half, 1 / (2 * half)) },
    uF: { value: new Vector4(L.grime ?? 1, L.seams ?? 1, kind, mid) }, uTint: { value: new Vector3(...(L.deckTint || [1, 1, 1])) }, uWin: { value: v4(L.windows || [], 4, [1e3, 1e3, 0, 0]) }, uWinK: { value: new Vector2(...(L.windowPitch || [.9, .07])) },
    uPort: { value: v4(ports.map(p => [p.z[0], p.z[1], p.y, p.every]), 3, [0, 0, 0, 0]) }, uPortK: { value: v4(ports.map(p => [p.at || 0, p.open ? 1 : 0, p.r, 0]), 3, [0, 0, 0, 0]) },
    uEnds: { value: new Vector4(L.steelEnds?.[0] ?? -1e3, L.steelEnds?.[1] ?? 1e3, L.joint ?? -1e3, L.cable ?? 0) }, uSoot: { value: new Vector4(soot?.top ?? 1e4, soot?.half ?? 0, soot?.z[0] ?? 0, soot?.z[1] ?? 0) },
    uBoxL: { value: new Vector3(...box.lo) }, uBoxS: { value: new Vector3(box.hi[0] - box.lo[0], box.hi[1] - box.lo[1], box.hi[2] - box.lo[2]) }, uScale: { value: Math.max(1, Math.min(7, 60 / Math.max(...box.hi.map((h, i) => h - box.lo[i])))) },
  };
  return { body, box, rows, ship: !!rows, half, uniforms, shaded: false, dispose() { table?.dispose(); if (uniforms.tAo.value !== WHITE) uniforms.tAo.value.dispose(); } };
}
/** @typedef {ReturnType<typeof makeSheet>} Sheet */
const WHITE = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); WHITE.needsUpdate = true;
const pause = () => new Promise(r => setTimeout(r, 0));

/**
 * 甲板接觸陰影：從正上方看下來，量每一格的東西比甲板高多少，再算旁邊有多擠。R＝貼著的暗、G＝寬的暗。
 * 邊算邊讓，每次最多幾毫秒，不卡畫面。網格傳上顯示卡以後手上就沒有了，所以要在那之前做
 * @param {import('../draw/gltf.js').Level} level @param {Sheet} sheet @param {(k: number) => boolean} [take] 哪幾片算
 */
export async function shadeDeck(level, sheet, take = () => true) {
  const rows = sheet.rows; if (!rows || sheet.shaded) return; sheet.shaded = true;
  const { w: W, h: H } = AO, z0 = rows[0][0], len = rows[rows.length - 1][0] - z0, half = sheet.half, G = new Float32Array(W * H).fill(-9), DY = new Float32Array(W); let t0 = performance.now(), j = 0;
  const breathe = async () => { if (performance.now() - t0 > 6) { await pause(); t0 = performance.now(); } };
  for (let i = 0; i < W; i++) { const z = z0 + (i + .5) / W * len; while (j < rows.length - 2 && rows[j + 1][0] < z) j++; const a = rows[j], b = rows[j + 1], t = (z - a[0]) / (b[0] - a[0]); DY[i] = Math.abs(a[1] - b[1]) > 1 ? (t < .55 ? a : b)[1] : a[1] + (b[1] - a[1]) * t; }
  const v = new Vector3(), X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
  for (const [k, p] of level.pieces.entries()) {
    const P = p.geometry.attributes.position, I = p.geometry.index, n = I ? I.count : P.count; if (!take(k) || !(P.array || P.data?.array) || (I && !I.array)) continue;
    for (const spot of p.spots || [null]) {
      const m = p.local.clone(); if (spot) m.premultiply(spot.mat); for (let q = p.mover; q >= 0; q = level.movers[q].up) m.premultiply(level.movers[q].rest);
      const xyz = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(xyz, i * 3); await breathe();
      for (let t = 0; t < n; t += 3) {
        for (let c = 0; c < 3; c++) { const i = (I ? I.getX(t + c) : t + c) * 3; X[c] = (xyz[i] + half) / (2 * half) * H - .5; Z[c] = (xyz[i + 2] - z0) / len * W - .5; Y[c] = xyz[i + 1]; }
        const ar = (X[1] - X[0]) * (Z[2] - Z[0]) - (X[2] - X[0]) * (Z[1] - Z[0]); if (Math.abs(ar) < .02) continue;
        const xa = Math.max(0, Math.ceil(Math.min(...X) - .5)), xb = Math.min(H - 1, Math.floor(Math.max(...X) + .5)), za = Math.max(0, Math.ceil(Math.min(...Z) - .5)), zb = Math.min(W - 1, Math.floor(Math.max(...Z) + .5));
        for (let x = xa; x <= xb; x++) for (let z = za; z <= zb; z++) { const a = ((X[1] - x) * (Z[2] - z) - (X[2] - x) * (Z[1] - z)) / ar, b = ((X[2] - x) * (Z[0] - z) - (X[0] - x) * (Z[2] - z)) / ar, c = 1 - a - b; if (a < -.02 || b < -.02 || c < -.02) continue; const h = a * Y[0] + b * Y[1] + c * Y[2] - DY[z]; if (h > .12 && h < 4 && h > G[x * W + z]) G[x * W + z] = h; }
        if (!(t % 3000)) await breathe();
      }
    }
  }
  const d = new Uint8Array(W * H * 4), DIR = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]], cz = len / W, cx = 2 * half / H;
  for (let x = 0; x < H; x++) { for (let z = 0; z < W; z++) {
    let o = 0, w = 0; const h0 = Math.max(0, G[x * W + z]);
    for (const [a, b] of DIR) { let m = 0, mw = 0; for (const s of [1, 2, 4, 7, 12]) { const q = s * .156, i = x + Math.round(a * q / cx), k = z + Math.round(b * q / cz); if (i < 0 || k < 0 || i >= H || k >= W) break; const h = G[i * W + k]; if (h > 0) { m = Math.max(m, h / Math.hypot(h, q) * Math.max(0, 1 - q / 2.2)); mw = Math.max(mw, Math.max(0, h - h0) / Math.hypot(Math.max(.01, h - h0), q)); } } o += m; w += mw; }
    const i = (x * W + z) * 4; d[i] = 255 * Math.max(.3, 1 - o / 8 * 1.6); d[i + 1] = 255 * Math.max(.55, 1 - w / 8 * .55); d[i + 3] = 255;
  } if (!(x % 4)) await breathe(); }
  const t = new DataTexture(d, W, H, RGBAFormat, UnsignedByteType); t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true; sheet.uniforms.tAo.value = t;
}
