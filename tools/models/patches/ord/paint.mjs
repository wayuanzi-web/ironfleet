// 彈藥的整張漆色：每一種彈一格（彈體攤平：左右是彈軸、上下是繞一圈），翼、掛架、素色各一格。全部用算的，沒有圖檔也不用字型。
// 灰色照共用漆色表（FS 36375、36320）；色環的位置、標字的內容與位置是推估，字只寫型號與通用的操作說明。
import sharp from 'sharp';
import { clamp, ease, mix } from '../plane/kit.mjs';
import { WEAPONS } from './form.mjs';

const W = 4096; const H = 2048; const PAD = 6;
const INK = { ghost: [155, 163, 170], dark: [139, 150, 159], white: [214, 216, 212], coat: [116, 120, 119], black: [38, 40, 43], yellow: [206, 160, 44], brown: [104, 70, 46], text: [52, 56, 61], metal: [122, 126, 129], lens: [44, 40, 58], red: [150, 34, 30] };
// 每公尺幾個像素：飛彈細、炸彈粗一點
const PX = { aim9x: 640, aim120c: 560, agm65: 520, agm84: 440, bomb: 380, gbu32: 380, gbu31: 330, gbu38: 420, agm154: 420 };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, s) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [u, v] = [ease(x - i), ease(y - j)]; return mix(mix(hash(i, j, s), hash(i + 1, j, s), u), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v); };
const fbm = (x, y, s) => 0.5 * noise(x, y, s) + 0.3 * noise(x * 2.1, y * 2.1, s + 1) + 0.2 * noise(x * 4.3, y * 4.3, s + 2);

// ---------- 排版：由高到低一排一排放 ----------
function layout() {
  const list = []; for (const [id, w] of Object.entries(WEAPONS)) { if (w.share) continue; const k = PX[id]; const round = id === 'agm154' ? 1.26 : 2 * Math.PI * w.R; list.push({ name: id, k, a: w.L, b: round }); for (const [f, [a, b]] of Object.entries(w.fins)) list.push({ name: `${id}.${f}`, k, a, b }); }
  for (const [name, a, b, k] of [['grey', 0.3, 0.3, 200], ['dark', 0.3, 0.3, 200], ['lens', 0.2, 0.2, 200], ['rack', 2.6, 0.5, 260]]) list.push({ name, k, a, b });
  for (const c of list) { c.w = Math.ceil(c.a * c.k); c.h = Math.ceil(c.b * c.k); } list.sort((p, q) => q.h - p.h || q.w - p.w); const rows = []; let y = 0;
  for (const c of list) { let r = rows.find((q) => q.x + c.w + PAD * 2 <= W && q.h >= c.h + PAD * 2); if (!r) { r = { x: 0, y, h: c.h + PAD * 2 }; rows.push(r); y += r.h; } c.x = r.x + PAD; c.y = r.y + PAD; r.x += c.w + PAD * 2; } if (y > H) throw new Error(`彈藥的貼圖放不下：要 ${y} 高`); return new Map(list.map((c) => [c.name, c]));
}
export const CELLS = layout();
const uv = (c, x, y) => [(c.x + clamp(x, 0.5, c.w - 0.5)) / W, (c.y + clamp(y, 0.5, c.h - 0.5)) / H];
// 某一種彈的貼圖座標
export function coords(id) {
  const own = WEAPONS[id]?.share || id; const cell = (n) => { const c = CELLS.get(n); if (!c) throw new Error(`貼圖沒有 ${n} 這一格`); return c; };
  return { body: (s, f) => { const c = cell(own); return uv(c, s * c.k, f * c.h); }, at: (name, s0, r0) => { const c = cell(`${own}.${name}`); return (s, r) => uv(c, (s - s0) * c.k, (r - r0) * c.k); }, plain: (name) => { const c = cell(name); return name === 'rack' ? (s, f) => uv(c, (s + 1.2) * c.k, (((f % 1) + 1) % 1) * c.h) : (s, f) => uv(c, c.w * (0.3 + 0.4 * (((s * 3) % 1) + 1) % 1 * 0.9), c.h * (0.3 + 0.4 * clamp(f))); } };
}

// ---------- 筆 ----------
// 字：每個字是幾條折線，格子 4 × 6（x 往右、y 往下），用離線多遠畫，放大也是平滑的
const LINE = { A: '06 02 20 42 46,04 44', B: '06 00 30 41 42 33 03,33 44 45 36 06', C: '41 30 10 01 05 16 36 45', D: '06 00 30 41 45 36 06', E: '40 00 06 46,03 33', F: '40 00 06,03 33', G: '41 30 10 01 05 16 36 45 43 23', H: '00 06,40 46,03 43', I: '20 26', J: '40 45 36 16 05', K: '00 06,40 03 46', L: '00 06 46', M: '06 00 23 40 46', N: '06 00 46 40', O: '10 30 41 45 36 16 05 01 10', P: '06 00 30 41 42 33 03', Q: '10 30 41 45 36 16 05 01 10,24 46', R: '06 00 30 41 42 33 03,23 46', S: '41 30 10 01 02 13 33 44 45 36 16 05', T: '00 40,20 26', U: '00 05 16 36 45 40', V: '00 26 40', W: '00 16 23 36 40', X: '00 46,40 06', Y: '00 23 40,23 26', Z: '00 40 06 46', 0: '10 30 41 45 36 16 05 01 10', 1: '11 20 26', 2: '01 10 30 41 42 06 46', 3: '01 10 30 41 42 33 23,33 44 45 36 16 05', 4: '36 30 04 44', 5: '40 00 03 32 43 45 36 16 05', 6: '41 30 10 01 05 16 36 45 44 33 13 04', 7: '00 40 16', 8: '10 30 41 42 33 13 02 01 10,13 04 05 16 36 45 44 33', 9: '42 33 13 02 01 10 30 41 45 36 16 05', '-': '03 43', ' ': '' };
const SEG = Object.fromEntries(Object.entries(LINE).map(([ch, l]) => [ch, l.split(',').filter(Boolean).flatMap((q) => { const p = q.split(' ').map((v) => [Number(v[0]), Number(v[1])]); return p.slice(1).map((b, i) => [...p[i], ...b]); })]));
const far = (x, y, [ax, ay, bx, by]) => { const [dx, dy] = [bx - ax, by - ay]; const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };
class Pen {
  constructor() { this.C = new Float32Array(W * H * 3).fill(120); }
  // 一格裡每個像素：fn(s 公尺, b 公尺, i)；edge 是往外多畫幾個像素，縮小貼圖時才不會漏色
  each(c, fn, box = null, edge = 0) { const [a0, b0, a1, b1] = box || [0, 0, c.a, c.b]; const X0 = Math.max(-edge, Math.floor(a0 * c.k)); const X1 = Math.min(c.w + edge, Math.ceil(a1 * c.k)); const Y0 = Math.max(-edge, Math.floor(b0 * c.k)); const Y1 = Math.min(c.h + edge, Math.ceil(b1 * c.k)); for (let y = Y0; y < Y1 + (box ? 0 : edge); y++) for (let x = X0; x < X1 + (box ? 0 : edge); x++) fn((x + 0.5) / c.k, (y + 0.5) / c.k, (c.y + y) * W + c.x + x); }
  ink(i, col, k) { const q = clamp(k); if (q > 0) for (let j = 0; j < 3; j++) this.C[i * 3 + j] += (col[j] - this.C[i * 3 + j]) * q; }
  dim(i, k) { for (let j = 0; j < 3; j++) this.C[i * 3 + j] *= k; }
  band(c, s0, s1, col, k = 0.94) { this.each(c, (s, b, i) => this.ink(i, col, k * (0.86 + 0.14 * noise(s * 160, b * 160, 5)) * clamp((s - s0) * c.k + 0.5) * clamp((s1 - s) * c.k + 0.5)), [s0 - 0.004, 0, s1 + 0.004, c.b]); }
  // 一圈接縫：暗線，後面一點亮邊與灰塵；bolts 是一圈幾顆螺絲
  seam(c, s0, { bolts = 0, w = 0.0022, dark = 0.55 } = {}) { this.each(c, (s, b, i) => { const e = Math.abs(s - s0); this.dim(i, 1 - dark * clamp((w - e) * c.k + 0.5) - 0.1 * clamp(1 - e / 0.02)); }, [s0 - 0.02, 0, s0 + 0.02, c.b]); for (let n = 0; n < bolts; n++) this.bolt(c, s0 + 0.013, ((n + 0.5) / bolts) * c.b); }
  long(c, s0, s1, b0, { w = 0.0016, dark = 0.45 } = {}) { this.each(c, (s, b, i) => this.dim(i, 1 - dark * clamp((w - Math.abs(b - b0)) * c.k + 0.5)), [s0, b0 - 0.006, s1, b0 + 0.006]); }
  bolt(c, s0, b0, r = 0.0042) { this.each(c, (s, b, i) => { const e = Math.hypot(s - s0, b - b0); this.dim(i, 1 - 0.42 * clamp((r - e) * c.k + 0.5) + 0.22 * clamp((r * 0.5 - e) * c.k + 0.5)); }, [s0 - r * 2, b0 - r * 2, s0 + r * 2, b0 + r * 2]); }
  hatch(c, s0, b0, s1, b1) { for (const b of [b0, b1]) this.long(c, s0, s1, b); for (const q of [s0, s1]) this.each(c, (s, b, i) => this.dim(i, 1 - 0.45 * clamp((0.0016 - Math.abs(s - q)) * c.k + 0.5)), [q - 0.005, b0, q + 0.005, b1]); const m = 0.011; for (const [s, b] of [[s0 + m, b0 + m], [s1 - m, b0 + m], [s0 + m, b1 - m], [s1 - m, b1 - m], [(s0 + s1) / 2, b0 + m], [(s0 + s1) / 2, b1 - m]]) this.bolt(c, s, b, 0.0034); }
  // 字：s0、deg 是中心；deg 是繞一圈的幾度（90 右側、270 左側），兩側都從旁邊看是正的；h 是字高（公尺）
  text(c, str, s0, deg, h, col = INK.text, k = 0.92) {
    const way = deg > 0 && deg < 180 ? 1 : -1; const d = h / 6; const wide = (str.length * 5.6 - 1.6) * d; const b0 = (deg / 360) * c.b; const fat = 0.52; const m = c.name === 'agm154' ? 0.56 : 1; // 方的彈體側面攤開來比實際窄，字先壓扁
    [...str].forEach((ch, n) => { if (!SEG[ch]) throw new Error(`沒有「${ch}」這個字`); const x0 = -wide / 2 + n * 5.6 * d; const A = [s0 - way * (x0 - d), s0 - way * (x0 + 5 * d)]; this.each(c, (s, b, i) => { const [x, y] = [(-way * (s - s0) - x0) / d, (way * (b - b0)) / d / m + 3]; let e = 9; for (const g of SEG[ch]) e = Math.min(e, far(x, y, g)); if (e < 1.5) this.ink(i, col, k * clamp((fat - e) * d * c.k + 0.5) * (0.84 + 0.16 * noise(s * 300, b * 300, 9))); }, [Math.min(...A), b0 - 4 * d, Math.max(...A), b0 + 4 * d]); });
  }
  both(c, str, s0, h, col, off = 0) { for (const d of [90, 270]) this.text(c, str, s0, d + (d < 180 ? off : -off), h, col); }
}
// 底色：深淺不勻、往後拖的髒痕；rough 是炸彈的防火塗層（皺皮）
function coat(p, c, col, seed, { rough = 0 } = {}) { p.each(c, (s, b, i) => { const t = 1 + (fbm(s * 5, b * 9, seed) - 0.5) * 0.13 + (fbm(s * 46, b * 46, seed + 3) - 0.5) * (0.05 + rough * 0.24); const streak = clamp((fbm(s * 2.2, b * 60, seed + 5) - 0.56) * 2.4) * 0.16; for (let j = 0; j < 3; j++) p.C[i * 3 + j] = col[j] * t * (1 - streak); }, null, PAD - 1); }
// 擦痕：露出底下的亮金屬
const chips = (p, c, s0, s1, k, seed, col = INK.metal) => p.each(c, (s, b, i) => { const v = fbm(s * 70, b * 70, seed); p.ink(i, col, clamp((v - 0.78 + k * 0.05) * 14) * 0.65); }, [s0, 0, s1, c.b]);
const shade = (p, c, s0, s1, a, b1) => p.each(c, (s, b, i) => p.dim(i, 1 - mix(a, b1, clamp((s - s0) / (s1 - s0))) * (0.75 + 0.5 * fbm(s * 8, b * 14, 33))), [s0, 0, s1, c.b]);

function bodies(p) {
  let c = CELLS.get('aim9x'); coat(p, c, INK.dark, 11); p.each(c, (s, b, i) => p.ink(i, INK.metal, 0.75), [0, 0, 0.075, c.b]); for (const [s, n] of [[0.078, 0], [0.34, 8], [0.6, 8], [0.86, 6], [2.62, 8], [2.94, 0]]) p.seam(c, s, { bolts: n }); p.band(c, 0.92, 0.95, INK.yellow); p.band(c, 1.1, 1.13, INK.brown); p.both(c, 'AIM-9X', 1.36, 0.03, INK.text, -30); p.both(c, 'GUIDANCE', 0.48, 0.011); p.both(c, 'WARHEAD', 1.0, 0.01, INK.text, 26); p.both(c, 'ROCKET MOTOR', 1.9, 0.014, INK.text, 24); shade(p, c, 2.9, 3.02, 0, 0.5); for (const b of [45, 225]) p.hatch(c, 0.42, (b / 360) * c.b - 0.022, 0.54, (b / 360) * c.b + 0.022);
  c = CELLS.get('aim120c'); coat(p, c, INK.ghost, 21); p.each(c, (s, b, i) => p.ink(i, INK.white, 0.92 * clamp((0.56 - s) * c.k)), [0, 0, 0.562, c.b]); p.each(c, (s, b, i) => p.ink(i, INK.metal, 0.9), [0, 0, 0.045, c.b]); for (const [s, n] of [[0.047, 0], [0.56, 10], [0.96, 10], [1.24, 10], [1.68, 12], [3.2, 12], [3.58, 0]]) p.seam(c, s, { bolts: n }); p.band(c, 1.3, 1.335, INK.yellow); p.band(c, 1.78, 1.815, INK.brown); p.both(c, 'AIM-120C', 1.5, 0.036); p.both(c, 'GUIDANCE SECTION', 1.1, 0.013, INK.text, 24); p.both(c, 'ROCKET MOTOR', 2.4, 0.018, INK.text, 20); p.both(c, 'NO STEP', 2.9, 0.014); for (const d of [40, 220]) p.hatch(c, 0.66, (d / 360) * c.b - 0.04, 0.88, (d / 360) * c.b + 0.04); shade(p, c, 3.5, 3.66, 0, 0.45);
  c = CELLS.get('agm65'); coat(p, c, INK.ghost, 31); for (const [s, n] of [[0.135, 0], [0.43, 12], [0.9, 14], [1.42, 14], [2.27, 14], [2.39, 0]]) p.seam(c, s, { bolts: n }); p.band(c, 0.5, 0.54, INK.yellow); p.band(c, 1.5, 1.54, INK.brown); p.both(c, 'AGM-65F', 0.72, 0.048); p.both(c, 'GUIDANCE', 0.31, 0.018); p.both(c, 'WARHEAD', 1.16, 0.022); p.both(c, 'ROCKET MOTOR', 1.85, 0.022); for (const d of [140, 220, 320]) p.hatch(c, 0.6, (d / 360) * c.b - 0.055, 0.82, (d / 360) * c.b + 0.055); shade(p, c, 2.2, 2.49, 0, 0.35);
  c = CELLS.get('agm84'); coat(p, c, INK.white, 41); p.each(c, (s, b, i) => p.ink(i, INK.ghost, 0.85 * clamp((s - 0.56) * c.k)), [0.55, 0, c.a, c.b]); p.each(c, (s, b, i) => p.ink(i, INK.metal, 0.85), [0, 0, 0.026, c.b]); for (const [s, n] of [[0.03, 0], [0.56, 14], [0.98, 16], [1.72, 16], [2.98, 16], [3.2, 0], [3.68, 14]]) p.seam(c, s, { bolts: n }); p.band(c, 1.05, 1.1, INK.yellow); p.band(c, 2.76, 2.79, INK.brown); p.both(c, 'AGM-84D', 1.42, 0.07); p.both(c, 'GUIDANCE SECTION', 0.77, 0.022); p.both(c, 'NO STEP', 2.88, 0.02); p.both(c, 'LIFT HERE', 1.62, 0.014, INK.text, -40); for (const d of [60, 150, 300]) p.hatch(c, 0.64, (d / 360) * c.b - 0.07, 0.9, (d / 360) * c.b + 0.07); for (const d of [90, 270]) p.hatch(c, 3.02, (d / 360) * c.b - 0.08, 3.18, (d / 360) * c.b + 0.08);
  p.each(c, (s, b, i) => { const e = Math.max(Math.abs(s - 2.1) / 0.14, Math.abs(b - c.b / 2) / 0.07); p.ink(i, INK.black, 0.85 * clamp((1 - e) * 6)); }, [1.95, c.b / 2 - 0.08, 2.25, c.b / 2 + 0.08]); shade(p, c, 3.5, 3.85, 0, 0.4);
  // 炸彈：灰色防火皺皮、彈頭兩道黃環
  const bombs = [['bomb', 'MK 83', 1.86, 1], ['gbu32', 'GBU-32', 1.86, 1], ['gbu31', 'GBU-31', 2.5, 1.3], ['gbu38', 'GBU-38', 1.52, 0.78]];
  for (const [id, name, B, k] of bombs) { c = CELLS.get(id); const kit = id !== 'bomb'; coat(p, c, INK.coat, 51 + B * 10, { rough: 1 }); p.each(c, (s, b, i) => p.ink(i, INK.metal, 0.8), [0, 0, B * 0.034, c.b]); p.band(c, B * 0.2, B * 0.2 + 0.05 * k, INK.yellow, 0.88); p.band(c, B * 0.2 + 0.085 * k, B * 0.2 + 0.135 * k, INK.yellow, 0.88); p.seam(c, B * 0.036); p.seam(c, B + 0.002, { w: 0.004 }); chips(p, c, 0, B, 1, 61);
    if (kit) { p.each(c, (s, b, i) => { const t = 1 + (fbm(s * 6, b * 12, 71) - 0.5) * 0.12; p.ink(i, INK.ghost.map((v) => v * t), clamp((s - B) * c.k)); }, [B, 0, c.a, c.b]); p.seam(c, B + 0.09, { bolts: 12 }); p.seam(c, c.a - (c.a - B) * 0.47, { bolts: 8 }); for (const d of [0, 90, 180, 270]) p.long(c, B + 0.1, c.a - 0.06, (((d + 22) % 360) / 360) * c.b); p.both(c, name, B + Math.max((c.a - B) * 0.24, 0.12 + 0.15 * k), 0.05 * k); p.both(c, 'NO STEP', c.a - 0.12, 0.014 * k); p.both(c, name === 'GBU-38' ? 'MK 82' : name === 'GBU-31' ? 'MK 84' : 'MK 83', B * 0.62, 0.045 * k, INK.black, 14); shade(p, c, c.a - 0.05, c.a, 0.1, 0.5); } else { p.both(c, name, 1.04, 0.05, INK.black); p.each(c, (s, b, i) => { const t = 1 + (fbm(s * 6, b * 12, 73) - 0.5) * 0.14; p.ink(i, INK.dark.map((v) => v * 0.86 * t), clamp((s - B) * c.k)); }, [B, 0, c.a, c.b]); p.seam(c, B + 0.05, { bolts: 8 }); for (const d of [0, 90, 180, 270]) p.long(c, B + 0.05, c.a, (d / 360) * c.b); } p.both(c, 'LIFT HERE', B * 0.5, 0.013, INK.black, -50); }
  c = CELLS.get('agm154'); coat(p, c, INK.ghost, 91); for (const [s, n] of [[0.24, 0], [0.86, 14], [1.72, 0], [2.6, 14], [3.12, 14], [3.56, 10]]) p.seam(c, s, { bolts: n }); for (const d of [45, 135, 225, 315]) p.long(c, 0.3, 3.9, (d / 360) * c.b); p.band(c, 0.94, 0.99, INK.yellow); p.both(c, 'AGM-154', 1.42, 0.07); p.both(c, 'NO STEP', 3.3, 0.024); p.both(c, 'NO LIFT', 2.86, 0.02); for (const d of [90, 270]) { p.hatch(c, 1.9, (d / 360) * c.b - 0.1, 2.5, (d / 360) * c.b + 0.1); p.hatch(c, 0.4, (d / 360) * c.b - 0.07, 0.78, (d / 360) * c.b + 0.07); } shade(p, c, 3.9, 4.1, 0, 0.4);
}
// 翼：框線、鉚釘、前緣磨亮、翼根積灰
function fins(p) {
  for (const [name, c] of CELLS) { if (!name.includes('.')) continue; const id = name.split('.')[0]; const col = id === 'aim9x' ? INK.dark : id === 'bomb' ? INK.dark.map((v) => v * 0.86) : INK.ghost; coat(p, c, col, 101 + name.length * 7); p.each(c, (s, b, i) => { p.dim(i, 1 - 0.22 * clamp(1 - b / 0.03)); const v = fbm(s * 60, b * 60, 131); p.ink(i, INK.metal.map((x) => x * 1.12), clamp((v - 0.8) * 12) * 0.5); }); for (const t of [0.45, 0.75]) p.long(c, c.a * 0.1, c.a, c.b * t, { dark: 0.25 }); for (let s = 0.03; s < c.a - 0.02; s += 0.045) p.bolt(c, s, Math.min(0.024, c.b * 0.2), 0.0028); }
}
export async function texture() {
  const p = new Pen(); bodies(p); fins(p); for (const [n, col, seed] of [['grey', INK.dark, 151], ['dark', [46, 47, 50], 153], ['lens', INK.lens, 155], ['rack', INK.dark, 157]]) coat(p, CELLS.get(n), col, seed); const c = CELLS.get('rack'); for (let s = 0.1; s < c.a; s += 0.31) p.seam(c, s, { bolts: 6, dark: 0.4 }); p.each(c, (s, b, i) => { const v = fbm(s * 40, b * 40, 163); p.ink(i, INK.metal, clamp((v - 0.77) * 12) * 0.6); });
  const out = Buffer.alloc(W * H * 3); for (let i = 0; i < out.length; i++) out[i] = clamp(Math.round(p.C[i]), 0, 255); return sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 88, effort: 4 }).toBuffer();
}
export const COLORS = INK;
