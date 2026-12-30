// 翔鶴型近景的細節（翔鶴、瑞鶴共用）。平常版沒有這些；接點與轉軸不動。
// 舷窗、排水口、鋼板接縫、甲板繫留孔的位置，是從船側與甲板貼圖上畫的那些點量回來的，立體的零件正好蓋在畫的上面。
// 其餘小件（管線、箱子、門、繩索、人員站位）照同型艦的常見配置擺，位置是推估，寫在模型旁邊的 refs.json。
import { find, triangles } from '../lib/doc.mjs';
import { flatten } from '../lib/cut.mjs';
import { shapes } from '../lib/geom.mjs';
import { meshOf } from '../lib/mesh.mjs';
import { CLASS, COLOR, Kit, fitOf, meshFrom, singles, skin, taken, tilted } from './shokaku-class.mjs';
import { MOVING } from './shokaku-moving.mjs';

const { DARK, GREY, PALE, LAMP, BUFF } = COLOR; const WHITE = [0.6, 0.62, 0.6]; const BRASS = [0.45, 0.33, 0.12]; const ROPE = [0.33, 0.27, 0.17]; const GLASS = [0.02, 0.035, 0.045]; const RED = [0.4, 0.03, 0.02]; const GREEN = [0.02, 0.3, 0.1];
const PORTS = { '9.71': [-91.0,-87.8,-84.6,-78.2,-75.0,-71.8,-68.6,-65.4,-62.2,-59.0,-55.8,-52.6,-49.4,-46.2,-39.8,-36.6,-30.2,-27.0,-20.6,-17.4,-14.2,-11,-7.8,-4.6,-1.4,1.8,5,17.8,21.0,24.2,27.4,30.6,37.0,40.2,43.4,49.8,53,56.2,59.4,62.6,65.8,72.2,75.4,78.6,85.0,88.2,91.4,94.6,97.8,101], '9.6': [-118,-115.6,-113.2,-110.8,-108.4,-106,-103.6,-98.8], '6.41': [-112,-109.8,-105.4,-101.0,-98.8,-96.6,-92.0,-88.4,-84.8,-81.2,-74.0,-70.4,-66.8,-63.2,-59.6,-56.0,-52.4,-48.8,-45.2,-41.6,-38.0,-34.4,-30.8,-27.2,-23.6,-20.0,-16.4,-5.6,-2.0,1.6,5.2,8.8,12.4,16.0,19.6,26.8,30.4,34.0,37.6,41.2,44.8,48.4,52.0,55.6,59.2,62.8,66.4,70,73.6,77.2,84.4,88.0,91.6,95.2,98.8,102.4], '4.61': [-70.0,-60.4,-55.6,-50.8,-46.0,-41.2,-36.4,-31.6,-26.8,-22,-17.2,-12.3,-7.6,-2.8,2.0,11.6,16.4,21.2,26.0,30.8,35.6,40.4,45.2,50.0,54.8,59.6,64.4,69.2,114.4,116.6,118.8,121,123.2], '2.4': [-40.0,-34.0,-28.0,-22,-16.0,-10.0,-4.0,2.0,14.0,20.0,26.0,38] }; // 高度：前後位置
const DRAINS = [-102.0,-60.6,-33.1,-19.6,0.9,15.0,23,37.3,50.7,57.6,65.1,79.5,92.8,106.1]; const LAPS = [7.55, 5.13, 2.76]; // 排水口、鋼板搭接縫的高度
const KHAKI = [0.2, 0.19, 0.11]; const BLUE = [0.03, 0.04, 0.07]; const SKIN = [0.5, 0.32, 0.2]; const HELM = [0.09, 0.1, 0.06];
// 近景用的圓比較圓
export class Fine extends Kit {
  constructor() { super(20); }
  rod(c, a, b, r, seg = 4) { super.rod(c, a, b, r, Math.max(seg, r < 0.03 ? 4 : r < 0.1 ? 6 : r < 0.3 ? 12 : 20)); }
  path(c, pts, r, seg) { for (let i = 0; i + 1 < pts.length; i++) this.rod(c, pts[i], pts[i + 1], r, seg); }
  tri(c, a, b, e) { this.s(c).p.push(...a, ...b, ...e); }
  quad(c, a, b, e, f) { this.tri(c, a, b, e); this.tri(c, a, e, f); }
}
const TAU = Math.PI * 2;
// 站著的人，約 1.65 公尺。yaw 臉朝哪（0＝艦首、正＝左舷）；pose：stand、look（舉望遠鏡）、load（彎身抱彈）、point（指揮）、sit
export function person(K, [x, y, z], yaw, pose = 'stand', { top = KHAKI, hat = HELM } = {}) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]; const low = pose === 'sit' ? 0.38 : pose === 'load' ? 0.1 : 0; const lean = pose === 'load' ? 0.28 : pose === 'look' ? 0.04 : 0;
  const P = (a, b, f) => { const g = f + (b > 0.9 ? (b - 0.9) * lean : 0); return [x + c * a - s * g, y + b - low, z - s * a - c * g]; };
  for (const a of [-0.1, 0.1]) { const knee = pose === 'sit' ? P(a, 0.86, 0.4) : P(a * 1.1, 0.48 + low * 0.6, 0.04 + low * 0.6); K.rod(top, P(a, 0.86, 0), knee, 0.085, 6); K.rod(top, knee, pose === 'sit' ? P(a, low + 0.1, 0.42) : P(a * 1.3, low + 0.08, 0), 0.07, 6); const f = pose === 'sit' ? 0.46 : 0.05; K.rod(DARK, P(a * 1.3, low + 0.045, f - 0.1), P(a * 1.3, low + 0.045, f + 0.13), 0.05, 6); }
  const ring = (b, w, t) => [[-w, -t], [w, -t], [w, t], [-w, t]].map(([a, f]) => P(a, b, f)); const R = [ring(0.82, 0.15, 0.1), ring(1.0, 0.14, 0.1), ring(1.34, 0.2, 0.115), ring(1.42, 0.1, 0.07)]; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) K.quad(top, R[i][j], R[i][(j + 1) % 4], R[i + 1][(j + 1) % 4], R[i + 1][j]); K.quad(top, ...R[3]); K.quad(top, ...[...R[0]].reverse());
  const hands = { stand: [[-0.27, 0.84, 0.03], [0.27, 0.84, 0.03]], look: [[-0.07, 1.53, 0.17], [0.07, 1.53, 0.17]], load: [[-0.1, 0.95, 0.36], [0.1, 0.95, 0.36]], point: [[-0.27, 0.84, 0.03], [0.2, 1.42, 0.62]], sit: [[-0.14, 1.12, 0.42], [0.14, 1.12, 0.42]] }[pose];
  hands.forEach((h, i) => { const a = i ? 1 : -1; const sh = P(a * 0.2, 1.36, 0); const el = pose === 'point' && i ? P(0.21, 1.39, 0.3) : P(a * 0.29, pose === 'look' ? 1.24 : 1.1, pose === 'stand' || pose === 'point' ? -0.02 : 0.12); K.rod(top, sh, el, 0.055, 6); K.rod(top, el, P(...h), 0.045, 6); K.rod(SKIN, P(...h), P(h[0], h[1] - 0.02, h[2] + 0.09), 0.04, 5); });
  K.rod(SKIN, P(0, 1.4, 0), P(0, 1.5, 0), 0.055, 6); K.rod(SKIN, P(0, 1.47, 0.01), P(0, 1.63, 0.01), 0.088, 8); K.rod(hat, P(0, 1.585, 0.005), P(0, 1.62, 0.005), 0.135, 10); K.rod(hat, P(0, 1.61, 0), P(0, 1.69, 0), 0.11, 10); K.rod(hat, P(0, 1.68, 0), P(0, 1.725, 0), 0.07, 8);
  if (pose === 'look') for (const a of [-0.045, 0.045]) K.rod(DARK, P(a, 1.555, 0.09), P(a, 1.555, 0.27), 0.035, 6); if (pose === 'load') K.rod(BRASS, P(-0.24, 0.98, 0.4), P(0.28, 0.98, 0.4), 0.05, 8); // 抱著彈
}
const louver = (K, s, x, y, z, w, h) => { K.box(GREY, [s * x, y, z], [0.1, h, w]); const n = Math.floor(h / 0.11); for (let i = 0; i < n; i++) K.box(PALE, [s * (x + 0.055), y + 0.05 + i * 0.11, z], [0.07, 0.03, w - 0.1]); };
// 水密門：門框、門板、六個壓把、小圓窗
function door(K, s, x, y, z, { h = 1.75, w = 0.78 } = {}) {
  K.box(PALE, [s * x, y, z], [0.06, h + 0.12, w + 0.14]); K.box(GREY, [s * (x + 0.035), y + 0.06, z], [0.06, h, w]); for (const q of [-1, 1]) for (const f of [0.18, 0.5, 0.82]) K.box(DARK, [s * (x + 0.08), y + h * f, z + q * (w / 2 - 0.08)], [0.05, 0.04, 0.2]);
  K.rod(DARK, [s * (x + 0.05), y + h * 0.78, z], [s * (x + 0.09), y + h * 0.78, z], 0.13, 12); K.rod(GLASS, [s * (x + 0.05), y + h * 0.78, z], [s * (x + 0.1), y + h * 0.78, z], 0.09, 12); for (const f of [0.25, 0.72]) K.rod(DARK, [s * (x + 0.05), y + h * f, z - w / 2 - 0.03], [s * (x + 0.05), y + h * f + 0.14, z - w / 2 - 0.03], 0.03, 6);
}
const rungs = (K, s, x, z, y0, y1, step = 0.32) => { for (const q of [-0.2, 0.2]) K.rod(DARK, [s * x, y0, z + q], [s * x, y1, z + q], 0.022); for (let y = y0 + 0.15; y < y1; y += step) K.rod(DARK, [s * x, y, z - 0.2], [s * x, y, z + 0.2], 0.018); };
function reel(K, x, y, z, w = 1.2, r = 0.42) { for (const q of [-1, 1]) { K.rod(GREY, [x + (q * w) / 2, y + r + 0.12, z], [x + q * (w / 2 + 0.05), y + r + 0.12, z], r, 18); K.box(GREY, [x + q * (w / 2 + 0.1), y, z], [0.07, r + 0.2, 0.34], { taper: 0.4 }); } for (let i = 0; i < 9; i++) { const a = x - w / 2 + ((i + 0.5) * w) / 9; K.rod(ROPE, [a - w / 18, y + r + 0.12, z], [a + w / 18 - 0.012, y + r + 0.12, z], r * (i % 2 ? 0.74 : 0.7), 14); } }
function mushroom(K, x, y, z, h = 0.75, r = 0.24) { K.rod(PALE, [x, y - 0.03, z], [x, y + h, z], r * 0.62, 12); K.rod(PALE, [x, y + h - 0.1, z], [x, y + h + 0.04, z], r, 16); K.rod(PALE, [x, y + h + 0.03, z], [x, y + h + 0.1, z], r * 0.7, 14); }
function hatch(K, x, y, z, w = 1.1, l = 1.4) { K.box(PALE, [x, y - 0.03, z], [w, 0.32, l]); K.box(GREY, [x, y + 0.28, z], [w + 0.1, 0.06, l + 0.1]); for (const a of [-1, 1]) for (const b of [-0.3, 0.3]) K.box(DARK, [x + a * (w / 2 + 0.04), y + 0.16, z + b * l], [0.06, 0.2, 0.09]); K.rod(DARK, [x - 0.16, y + 0.37, z], [x + 0.16, y + 0.37, z], 0.022); }
function bitts(K, x, y, z) { K.box(GREY, [x, y - 0.03, z], [0.6, 0.12, 1.6]); for (const q of [-0.42, 0.42]) { K.rod(GREY, [x, y, z + q], [x, y + 0.62, z + q], 0.19, 16); K.rod(PALE, [x, y + 0.6, z + q], [x, y + 0.68, z + q], 0.25, 16); } for (let i = 0; i < 4; i++) K.rod(ROPE, [x, y + 0.14 + i * 0.1, z + 0.42], [x, y + 0.22 + i * 0.1, z + 0.42], 0.235, 14); }
// 錨鏈：一環橫一環直
function chain(K, a, b) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]); const n = Math.floor(L / 0.34); const [ux, uz] = [(b[0] - a[0]) / L, (b[2] - a[2]) / L]; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const [x, y, z] = a.map((v, k) => v + (b[k] - v) * t); const flat = i % 2; const [px, py, pz] = flat ? [-uz * 0.13, 0, ux * 0.13] : [0, 0.13, 0]; const h = 0.22; for (const q of [-1, 1]) K.rod(DARK, [x - ux * h + px * q * 0.6, y + py * q, z - uz * h + pz * q * 0.6], [x + ux * h + px * q * 0.6, y + py * q, z + uz * h + pz * q * 0.6], 0.04, 5); for (const q of [-1, 1]) K.rod(DARK, [x + ux * h * q - px * 0.6, y - py, z + uz * h * q - pz * 0.6], [x + ux * h * q + px * 0.6, y + py, z + uz * h * q + pz * 0.6], 0.04, 5); } }

// 船側：舷窗、排水管、搭接縫、舷外電路（消磁電纜）
function hullSide(K, X) {
  const C = CLASS; const cover = (s, y, z) => { const side = s > 0 ? 'right' : 'left'; const f = (list, r, foot, top) => list.some((q) => y > foot - 0.4 && y < top && Math.abs(z - q) < r * (0.3 + 0.54 * Math.max(0, (y - foot) / (top - foot))) + 0.35); return f(C.ha.z, C.ha.r, 5.6, C.ha.y) || f(C.aa[side], C.aa.r, 8.6, C.aa.y) || (s > 0 && y > 5 && z > -3.4 && z < 19); };
  for (const s of [1, -1]) {
    for (const [h, list] of Object.entries(PORTS)) for (const z of list) { const y = +h; if (cover(s, y, z)) continue; const x = X(y, z); const slope = (X(y + 0.25, z) - X(y - 0.25, z)) / 0.5; const run = (X(y, z + 0.25) - X(y, z - 0.25)) / 0.5; const n = 14; const at = (a, r, out) => { const u = Math.sin(a) * r; const w = Math.cos(a) * r; return [s * (x + out + slope * u + run * w), y + u, z + w]; };
      for (let i = 0; i < n; i++) { const [a, b] = [(i * TAU) / n, ((i + 1) * TAU) / n]; const f = (c, p, q, r, t) => (s > 0 ? K.quad(c, t, r, q, p) : K.quad(c, p, q, r, t)); f(PALE, at(a, 0.31, -0.03), at(b, 0.31, -0.03), at(b, 0.29, 0.06), at(a, 0.29, 0.06)); f(PALE, at(a, 0.29, 0.06), at(b, 0.29, 0.06), at(b, 0.2, 0.06), at(a, 0.2, 0.06)); f(DARK, at(a, 0.2, 0.06), at(b, 0.2, 0.06), at(b, 0.2, 0.015), at(a, 0.2, 0.015)); const m = [at(0, 0, 0.02), at(a, 0.205, 0.02), at(b, 0.205, 0.02)]; K.tri(GLASS, ...(s > 0 ? [m[0], m[2], m[1]] : m)); }
      for (let i = 0; i < 6; i++) { const [a, b] = [0.35 + (i * (Math.PI - 0.7)) / 6, 0.35 + ((i + 1) * (Math.PI - 0.7)) / 6]; const q = [at(a, 0.35, -0.02), at(b, 0.35, -0.02), at(b, 0.38, 0.15), at(a, 0.38, 0.15)]; K.quad(GREY, ...q); K.quad(GREY, ...[...q].reverse()); } // 眉板
    }
    for (const z of DRAINS) { if (cover(s, 8.2, z)) continue; const x = (y) => s * (X(y, z) + 0.07); K.rod(PALE, [s * (X(8.2, z) - 0.05), 8.2, z], [x(8.2) + s * 0.1, 8.2, z], 0.11, 10); for (let y = 8.2; y > 1.4; y -= 1.36) { K.rod(GREY, [x(y) + s * 0.02, y, z], [x(y - 1.36) + s * 0.02, y - 1.36, z], 0.075, 8); K.box(PALE, [x(y - 0.6), y - 0.65, z], [0.2, 0.07, 0.26]); } }
    // 沿船殼的長條：y 高度、h 條寬、t 凸出多少
    const strip = (c, y, h, t, a, b, step, skip = () => false) => { for (let z = a; z < b - 0.01; z += step) { const e = Math.min(b, z + step); if (skip((z + e) / 2)) continue; const p = (q, u, o) => [s * (X(u, q) + o), u, q]; const f = (...q) => (s > 0 ? K.quad(c, ...q.reverse()) : K.quad(c, ...q)); f(p(z, y - h, -0.02), p(e, y - h, -0.02), p(e, y - h, t), p(z, y - h, t)); f(p(z, y - h, t), p(e, y - h, t), p(e, y, t), p(z, y, t)); f(p(z, y, t), p(e, y, t), p(e, y, -0.02), p(z, y, -0.02)); } };
    for (const y of LAPS) strip(PALE, y, 0.07, 0.03, -111, y > 6 ? 105 : 117, 2.4, (z) => cover(s, y, z)); strip(GREY, 8.62, 0.17, 0.11, -100, 104, 1.7); for (let z = -99; z < 104; z += 3.4) { const x = X(8.5, z); K.box(PALE, [s * (x + 0.05), 8.4, z], [0.2, 0.27, 0.1]); }
    for (const z of [-86, 26.5, 90]) { const x = (y) => X(y, z) + 0.12; for (let y = 1.4; y < 8.3; y += 0.36) { K.rod(DARK, [s * x(y), y, z - 0.21], [s * x(y), y, z + 0.21], 0.02); for (const q of [-0.21, 0.21]) K.rod(DARK, [s * (x(y) - 0.16), y, z + q], [s * x(y), y, z + q], 0.02); } } // 舷側踏條
    for (const z of [-104.5, -93, -64, -46, 46.5, 80, 99]) { const x = X(8.1, z); K.box(GREY, [s * (x + 0.04), 7.9, z], [0.14, 0.42, 0.7]); K.rod(DARK, [s * (x + 0.02), 8.1, z - 0.12], [s * (x + 0.125), 8.1, z - 0.12], 0.12, 12); K.rod(DARK, [s * (x + 0.02), 8.1, z + 0.12], [s * (x + 0.125), 8.1, z + 0.12], 0.12, 12); } // 導纜孔
  }
}
// 機庫外牆與舷側走道：門、百葉窗、消防栓、電纜、配電箱、燈；飛行甲板底下的橫樑
function hangarSide(K, X) {
  const Y = CLASS.aa.y; for (const s of [1, -1]) {
    const open = (z, r) => !(s > 0 && z > -3.6 - r && z < 19 + r); let i = 0;
    for (let z = -91; z < 104; z += 3.1, i++) { if (!open(z, 0.8)) continue; const x = X(13.4, z) + 0.02; const k = (i + (s > 0 ? 0 : 3)) % 7;
      if (k === 0 || k === 4) door(K, s, x, Y + 0.02, z); else if (k === 1) louver(K, s, x, Y + 0.55, z, 1.2, 0.8); else if (k === 2) { K.box(RED, [s * (x + 0.12), Y + 0.7, z], [0.26, 0.55, 0.5]); K.rod(GREY, [s * (x + 0.08), Y - 0.1, z + 0.35], [s * (x + 0.08), Y + 1.8, z + 0.35], 0.05); K.rod(BRASS, [s * (x + 0.08), Y + 0.5, z + 0.35], [s * (x + 0.28), Y + 0.5, z + 0.35], 0.045); } else if (k === 3) { K.box(GREY, [s * (x + 0.1), Y + 0.8, z], [0.22, 0.6, 0.45]); K.box(PALE, [s * (x + 0.1), Y + 0.35, z + 0.6], [0.16, 0.35, 0.3]); K.rod(DARK, [s * (x + 0.06), Y + 1.4, z], [s * (x + 0.06), Y + 1.85, z], 0.025); } else if (k === 5) { K.rod(PALE, [s * x, Y + 1.0, z], [s * (x + 0.12), Y + 1.0, z], 0.38, 20); for (let q = 0; q < 3; q++) K.rod(ROPE, [s * (x + 0.1), Y + 1.0, z], [s * (x + 0.14 + q * 0.03), Y + 1.0, z], 0.35 - q * 0.06, 20); K.rod(DARK, [s * (x + 0.1), Y + 1, z], [s * (x + 0.28), Y + 1, z], 0.05); } else { for (const q of [-0.35, 0.35]) K.rod(ROPE, [s * (x + 0.12), Y + 0.35, z + q], [s * (x + 0.12), Y + 1.5, z + q], 0.14, 10); K.box(DARK, [s * (x + 0.1), Y + 1.1, z], [0.24, 0.05, 1.05]); }
      const lamp = z + 1.55; if (open(lamp, 0.4)) { K.rod(PALE, [s * x, Y + 1.72, lamp], [s * (x + 0.22), Y + 1.72, lamp], 0.03); K.rod(LAMP, [s * (x + 0.2), Y + 1.55, lamp], [s * (x + 0.2), Y + 1.7, lamp], 0.075, 8); K.rod(DARK, [s * (x + 0.2), Y + 1.69, lamp], [s * (x + 0.2), Y + 1.76, lamp], 0.1, 8); }
    }
    for (let z = -92; z < 103; z += 2) { if (!open(z + 1, 0.2)) continue; const [a, b] = [X(13.4, z), X(13.4, z + 2)]; for (const [y, r] of [[14.72, 0.05], [14.6, 0.035], [14.5, 0.035]]) K.rod(y > 14.7 ? PALE : DARK, [s * (a + 0.07), y, z], [s * (b + 0.07), y, z + 2], r, 5); K.box(GREY, [s * (a + 0.05), 14.42, z], [0.16, 0.38, 0.06]); }
    for (let z = -91.5; z < 104; z += 2.4) { const x = X(13.8, z); const g = (p, y0, y1, w) => K.prism(PALE, { pts: [[s * x, z - w], [s * 14.4, z - w], [s * 14.4, z + w], [s * x, z + w]], y0, y1 }); if (!open(z, 0)) continue; g(0, 14.42, 14.9, 0.035); g(0, 14.38, 14.42, 0.12); K.rod(GREY, [s * x, 13.75, z], [s * 14.2, 14.42, z], 0.05); } // 橫樑：腹板、下翼緣、斜撐
    const used = taken(s); for (let z = -85.6; z < 99.6; z += 0.55) { if (used.some(([a, b]) => z > a - 0.4 && z < b + 0.4)) continue; K.box(DARK, [s * ((X(Y - 0.3, z) + 14.8) / 2), Y - 0.005, z], [14.75 - X(Y - 0.3, z), 0.02, 0.07]); } // 走道的止滑條
    // 安全網真的織起來
    let from = -92; for (const [a, b] of [...used].sort((p, q) => p[0] - q[0]).concat([[106, 107]])) { const [z0, z1] = [from + 0.2, a - 0.35]; from = b; if (z1 - z0 < 2) continue; for (let z = z0; z < z1; z += 0.42) K.rod(ROPE, [s * 14.5, 15.23, z], [s * 16, 15.41, z], 0.011, 3); for (let q = 1; q < 6; q++) K.rod(ROPE, [s * (14.5 + q * 0.27), 15.225 + q * 0.0325, z0], [s * (14.5 + q * 0.27), 15.225 + q * 0.0325, z1], 0.011, 3); }
  }
}
// 飛行甲板：繫留孔、伸縮縫、升降機框、甲板邊燈、遮風柵、著艦指導燈、滑輪、滑走制止索的支撐
function flightDeck(K, D) {
  const y = 15.4; const lift = (x, z, m = 0.3) => MOVING.lifts.some(({ z: [a, b] }) => Math.abs(x) < MOVING.half + m && z > a - m && z < b + m); const isle = (x, z) => x > 9 && z > -41.5 && z < -19;
  for (let i = -9; i < 35; i++) { const z = -65.0 + i * 4.962; const half = D(z); if (!half) continue; for (let k = -11; k <= 11; k++) { const x = k * 1.2; if (!k || Math.abs(x) > half - 0.4 || lift(x, z) || isle(x, z)) continue; K.rod(DARK, [x, y - 0.03, z], [x, y + 0.012, z], 0.13, 8); K.rod(PALE, [x - 0.1, y + 0.012, z], [x + 0.1, y + 0.012, z], 0.02, 4); } }
  for (const { z: [a, b] } of MOVING.lifts) { const w = MOVING.half + 0.09; for (const s of [1, -1]) { for (let z = a + 0.5; z < b; z += 1) { K.box(DARK, [s * (w + 0.16), y - 0.01, z], [0.16, 0.05, 0.3]); K.rod(PALE, [s * (w + 0.16), y, z - 0.18], [s * (w + 0.16), y, z + 0.18], 0.03, 6); } K.box(PALE, [s * (w + 0.02), y - 0.02, (a + b) / 2], [0.1, 0.05, b - a + 0.3]); } for (const z of [a - 0.1, b + 0.1]) { K.box(PALE, [0, y - 0.02, z], [2 * w, 0.05, 0.1]); for (let x = -6; x <= 6; x += 1.5) K.box(DARK, [x, y - 0.01, z + (z < (a + b) / 2 ? -0.2 : 0.2)], [0.3, 0.05, 0.18]); } }
  for (const s of [1, -1]) for (let z = -100; z < 124; z += 5.6) { const half = D(z); if (!half || (s > 0 && isle(12, z))) continue; const x = s * (half - 0.35); K.rod(PALE, [x, y - 0.03, z], [x, y + 0.06, z], 0.17, 12); K.rod(LAMP, [x, y + 0.05, z], [x, y + 0.1, z], 0.1, 10); for (const q of [-1, 1]) K.rod(DARK, [x - 0.14 * q, y + 0.02, z - 0.14], [x + 0.14 * q, y + 0.12, z + 0.14], 0.014); } // 甲板邊燈
  for (const s of [1, -1]) for (let z = -104; z < 124; z += 2) { const [a, b] = [D(z), D(z + 2)]; if (!a || !b) continue; if (s > 0 && isle(12, z + 1)) continue; K.rod(PALE, [s * (a - 0.06), y + 0.03, z], [s * (b - 0.06), y + 0.03, z + 2], 0.045, 5); } // 甲板邊的排水擋條
  // 遮風柵：平躺在溝裡的一排格板
  K.box(DARK, [0, y - 0.02, -90.35], [10.4, 0.04, 1.7]); for (let i = 0; i < 26; i++) K.box(PALE, [-5 + i * 0.4, y + 0.01, -90.35], [0.26, 0.05, 1.5]); for (const z of [-91.12, -89.6]) K.box(GREY, [0, y - 0.01, z], [10.6, 0.08, 0.14]); for (const x of [-4.5, -1.5, 1.5, 4.5]) K.box(DARK, [x, y, -91.3], [0.3, 0.12, 0.3]);
  // 攔阻索：兩端滑輪與緩衝箱、中間的弓形支撐
  for (let z = 52; z < 107; z += 6) for (const s of [1, -1]) { K.box(GREY, [s * 13, y - 0.02, z], [0.9, 0.09, 0.8]); K.rod(DARK, [s * 12.75, y + 0.05, z], [s * 12.75, y + 0.16, z], 0.2, 16); K.rod(PALE, [s * 12.75, y + 0.15, z], [s * 12.75, y + 0.19, z], 0.07, 10); K.box(PALE, [s * 13.25, y + 0.05, z + 0.24], [0.4, 0.1, 0.12]); for (const x of [2.2, 5.2, 8.4]) { K.path(PALE, [[s * x, y, z - 0.42], [s * x, y + 0.1, z - 0.12], [s * x, y + 0.1, z + 0.12], [s * x, y, z + 0.42]], 0.025); } }
  // 滑走制止裝置（三組）：倒下的支柱、鋼索、鉸鏈
  for (const z of [10, 26, 34]) for (const s of [1, -1]) { K.box(GREY, [s * 12.2, y - 0.01, z], [0.6, 0.16, 0.7]); K.rod(DARK, [s * 12.2, y + 0.16, z - 0.28], [s * 12.2, y + 0.16, z + 0.28], 0.07, 10); K.rod(PALE, [s * 12.2, y + 0.14, z], [s * 12.2, y + 0.12, z + 3.3], 0.06, 8); for (const q of [0.9, 1.9, 2.9]) K.box(DARK, [s * 12.2, y - 0.01, z + q], [0.26, 0.14, 0.12]); }
  // 著艦指導燈：左右各一組，前綠後紅，斜伸出甲板邊
  for (const s of [1, -1]) for (const [z, c, n] of [[47.2, GREEN, 4], [61, RED, 2]]) { K.rod(GREY, [s * 14.3, 15.3, z], [s * 16.6, 15.75, z], 0.06, 6); K.rod(GREY, [s * 14.3, 14.95, z], [s * 16.4, 15.7, z], 0.045, 6); K.box(DARK, [s * 16.2, 15.72, z], [0.9, 0.08, 0.2]); for (let i = 0; i < n; i++) { const x = s * (15.88 + (i * 0.68) / Math.max(1, n - 1)); K.rod(DARK, [x, 15.88, z - 0.1], [x, 15.88, z + 0.12], 0.085, 10); K.rod(c, [x, 15.88, z + 0.1], [x, 15.88, z + 0.14], 0.07, 10); } }
  // 前後兩端甲板底下：橫樑與縱樑
  for (const [a, b] of [[-112, -97], [109, 126.5]]) { for (let z = a; z <= b; z += 1.5) { const half = (D(z) || 9) - 0.5; K.box(PALE, [0, 14.44, z], [2 * half, 0.42, 0.06]); K.box(PALE, [0, 14.4, z], [2 * half, 0.05, 0.24]); } for (const x of [-7.9, -3.5, 0, 3.5, 7.9]) K.box(GREY, [x, 14.52, (a + b) / 2], [0.07, 0.33, b - a]); }
}
// 艦首甲板：錨鏈、導鏈器、纜樁上的纜繩、捲纜車、通風筒、艙口、柱腳的加強板
function forecastle(K, H) {
  const on = (x, z, max = 13.2) => H(x, z, max);
  for (const s of [1, -1]) {
chain(K, [s * 1.5, on(s * 1.5, -105.2) + 0.2, -105.2], [s * 2.35, on(s * 2.35, -111.9) + 0.18, -111.9]); chain(K, [s * 2.35, on(s * 2.35, -111.9) + 0.18, -111.9], [s * 2.35, on(s * 2.35, -119.6) + 0.18, -119.6]);
    K.box(GREY, [s * 2.2, on(s * 2.2, -110.6) - 0.02, -110.6], [0.5, 0.34, 0.7]); K.rod(DARK, [s * 2.2 - 0.3, on(s * 2.2, -110.6) + 0.4, -110.6], [s * 2.2 + 0.3, on(s * 2.2, -110.6) + 0.4, -110.6], 0.05); // 制鏈器
    for (const [x, z] of [[4.84, -120], [7.68, -110], [9.93, -98]]) { const y = on(s * (x - 0.75), z) ; for (let i = 0; i < 3; i++) K.rod(ROPE, [s * x, y + 0.13 + i * 0.11, z - 0.4], [s * x, y + 0.21 + i * 0.11, z - 0.4], 0.24, 14); }
    for (const [x, z] of [[6.4, -100.6], [5.6, -112.4]]) reel(K, s * x, on(s * x, z), z, 1.1, 0.4); for (const [x, z] of [[1.4, -121.5], [5.6, -106.4], [2.2, -99]]) mushroom(K, s * x, on(s * x, z), z); hatch(K, s * 5.4, on(s * 5.4, -103.2), -103.2);
    for (const [x, z] of [[8, -110], [8, -104], [8, -98.5], [3.5, -110], [3.5, -104], [3.5, -98.5]]) { const y = on(s * (x - 0.6), z); K.rod(GREY, [s * x, y - 0.03, z], [s * x, y + 0.08, z], 0.52, 16); for (let a = 0; a < 4; a++) { const [c, q] = [Math.cos(a * 1.571 + 0.785), Math.sin(a * 1.571 + 0.785)]; K.prism(PALE, { pts: [[s * x + c * 0.2 - q * 0.03, z + q * 0.2 + c * 0.03], [s * x + c * 0.5 - q * 0.03, z + q * 0.5 + c * 0.03], [s * x + c * 0.5 + q * 0.03, z + q * 0.5 - c * 0.03], [s * x + c * 0.2 + q * 0.03, z + q * 0.2 - c * 0.03]], top: [[s * x + c * 0.2 - q * 0.03, z + q * 0.2 + c * 0.03], [s * x + c * 0.24 - q * 0.03, z + q * 0.24 + c * 0.03], [s * x + c * 0.24 + q * 0.03, z + q * 0.24 - c * 0.03], [s * x + c * 0.2 + q * 0.03, z + q * 0.2 - c * 0.03]], y0: y + 0.06, y1: y + 0.55 }); } K.rod(GREY, [s * x, 14.3, z], [s * x, 14.42, z], 0.45, 16); }
    for (const [x, z] of [[2.6, -101], [6.7, -96.2]]) { const y = on(s * x, z); K.box(GREY, [s * x, y - 0.02, z], [0.9, 0.85, 0.6]); K.box(PALE, [s * x, y + 0.82, z], [0.98, 0.06, 0.68]); for (const q of [-0.2, 0.2]) K.box(DARK, [s * x + q, y + 0.45, z - 0.31], [0.12, 0.08, 0.05]); }
    { const y = on(s * 2.5, -96); for (const x of [2.2, 5.4, 9]) door(new Turn(K, s * x, -94.93), 1, 0, y + 0.05, 0); } // 機庫前牆的門
  }
  for (const s of [1, -1]) K.rod(DARK, [s * 1.5, 13.7, -103.5], [s * 1.5, 13.86, -103.5], 0.05); // 起錨機手輪的軸
  for (const z of [-124.4, -116]) { const y = on(0, z); K.box(GREY, [0, y - 0.02, z], [1, 0.1, 0.5]); for (const q of [-0.3, 0.3]) K.rod(GREY, [q, y + 0.05, z], [q, y + 0.34, z], 0.09, 10); }
}
// 把沿右舷牆寫的零件轉成貼在前牆或後牆：牆面朝艦首（dir −1）或艦尾（dir 1）
class Turn {
  constructor(K, x, z, dir = -1) { Object.assign(this, { K, x, z, dir }); }
  at([u, y, w]) { return [this.x + w, y, this.z + this.dir * u]; }
  box(c, p, [a, b, e], o) { this.K.box(c, this.at(p), [e, b, a], o); }
  rod(c, a, b, r, seg) { this.K.rod(c, this.at(a), this.at(b), r, seg); }
}
// 艦尾甲板：絞盤、纜車、通風筒、小艇架、艉旗桿座
function quarterdeck(K, H) {
  for (const s of [1, -1]) {
    for (const [x, z] of [[9, 112], [8.1, 118], [6.7, 124]]) { const y = H(s * (x - 0.8), z, 7.2); for (let i = 0; i < 3; i++) K.rod(ROPE, [s * x, y + 0.13 + i * 0.11, z + 0.4], [s * x, y + 0.21 + i * 0.11, z + 0.4], 0.24, 14); }
    for (const [x, z] of [[6.6, 110.9], [5.7, 121.4]]) reel(K, s * x, H(s * x, z, 7.2), z, 1.1, 0.4); for (const [x, z] of [[1.6, 117], [5.6, 123.6], [2, 125.2]]) mushroom(K, s * x, H(s * x, z, 7.2), z); hatch(K, s * 2.6, H(s * 2.6, 115.4, 7.2), 115.4);
    K.rod(GREY, [s * 4.6, H(s * 4.6, 125.4, 7.2) - 0.03, 125.4], [s * 4.6, H(s * 4.6, 125.4, 7.2) + 0.7, 125.4], 0.26, 16); K.rod(PALE, [s * 4.6, H(s * 4.6, 125.4, 7.2) + 0.65, 125.4], [s * 4.6, H(s * 4.6, 125.4, 7.2) + 0.75, 125.4], 0.36, 16);
    for (const [x, z] of [[8, 112], [8, 118], [3.5, 112], [3.5, 118], [3.5, 124]]) { const y = H(s * (x + (x > 4 ? -0.7 : 0.7)), z, 7.2); K.rod(GREY, [s * x, y - 0.03, z], [s * x, y + 0.08, z], 0.52, 16); K.rod(GREY, [s * x, 14.3, z], [s * x, 14.42, z], 0.45, 16); for (const q of [8.6, 12.6]) K.rod(PALE, [s * x, q, z], [s * x, q + 0.07, z], 0.36, 16); }
    for (let y = 7; y < 14.2; y += 0.34) K.rod(DARK, [s * 8.38, y, 117.8], [s * 8.38, y, 118.2], 0.02); for (const q of [117.8, 118.2]) K.rod(DARK, [s * 8.38, 6.7, q], [s * 8.38, 14.4, q], 0.022);
  }
}
// 艦橋：窗框、門、梯子、電纜管、防空指揮所的望遠鏡與傳聲管、旗箱、測距儀架、吊旗索的旗
function island(K) {
  // 駕駛室的窗框，沿切角的平面走
  const plan = [[10.13, -36.11], [11.14, -37.11], [14.06, -37.11], [15.06, -36.11], [15.06, -30.89], [14.06, -29.89], [11.14, -29.89], [10.13, -30.89], [10.13, -36.11]]; const [y0, y1] = [20.86, 21.68];
  for (let i = 0; i + 1 < plan.length; i++) { const [[xa, za], [xb, zb]] = [plan[i], plan[i + 1]]; const L = Math.hypot(xb - xa, zb - za); const [nx, nz] = [-(zb - za) / L * -0.03, ((xb - xa) / L) * -0.03]; const at = (t, y) => [xa + (xb - xa) * t + nx, y, za + (zb - za) * t + nz]; const n = Math.max(2, Math.round(L / 0.7)); for (let k = 0; k <= n; k++) K.rod(PALE, at(k / n, y0 - 0.05), at(k / n, y1 + 0.05), 0.045, 6); for (const y of [y0 - 0.04, y1 + 0.02]) K.rod(PALE, at(0, y), at(1, y), 0.05, 6); }
  // 防空指揮所：十二公分雙筒望遠鏡、羅盤、傳聲管、圍板的立筋
  const top = 22.38; for (const [x, z, yaw] of [[10.75, -36.6, 0.7], [11.7, -37.4, 0.2], [13.5, -37.4, -0.2], [14.45, -36.6, -0.7], [10.7, -34.8, 1.4], [14.5, -34.8, -1.4]]) { K.rod(GREY, [x, top - 0.03, z], [x, top + 1.05, z], 0.07, 10); K.rod(GREY, [x, top - 0.02, z], [x, top + 0.05, z], 0.2, 14); const P = tilted(K, GREY, [x, top + 1.2, z], [0.34, 0.2, 0.5], yaw, 0.18); for (const q of [-0.6, 0.6]) { K.rod(GREY, P(q, 0, 0.9), P(q, 0, 1.7), 0.075, 10); K.rod(GLASS, P(q, 0, 1.68), P(q, 0, 1.74), 0.062, 10); K.rod(DARK, P(q * 0.7, 0.4, -0.9), P(q * 0.7, 0.6, -1.4), 0.035, 8); } }
  K.rod(PALE, [12.6, top - 0.03, -36.4], [12.6, top + 0.95, -36.4], 0.16, 14); K.rod(BRASS, [12.6, top + 0.94, -36.4], [12.6, top + 1.06, -36.4], 0.2, 16); for (const x of [11.9, 12.1, 13.1, 13.3]) { K.rod(BRASS, [x, top - 0.03, -37.85], [x, top + 1.02, -37.85], 0.035, 8); K.rod(BRASS, [x, top + 1.0, -37.85], [x, top + 1.1, -37.74], 0.06, 8); }
  for (let i = 0; i < 6; i++) { K.box(GREY, [10.16, top, -36.7 + i * 0.44], [0.07, 1.2, 0.05]); K.box(GREY, [15.04, top, -36.7 + i * 0.44], [0.07, 1.2, 0.05]); }
  // 下層：門、梯子、電纜管、通風筒、消防栓。艦橋下段的牆往上收，用貼近牆腳的位置
  for (const z of [-36.2, -33.2]) door(K, -1, -10.32, 15.42, z); door(new Turn(K, 12.6, -27.36, 1), 1, 0, 18.24, 0, { h: 1.7 }); 
  for (const [y, z] of [[18.9, -36.6], [18.9, -34.6], [18.9, -32.6], [18.9, -30.6]]) for (const [x, s] of [[10.32, -1], [14.88, 1]]) { K.rod(PALE, [x - s * 0.1, y + 0.75, z], [x + s * 0.1, y + 0.75, z], 0.2, 14); K.rod(GLASS, [x, y + 0.75, z], [x + s * 0.12, y + 0.75, z], 0.14, 14); }
  for (const x of [11.3, 11.42, 11.54, 13.7, 13.82]) K.rod(DARK, [x, 15.4, -27.32], [x, 18.05, -27.32], 0.035, 6); for (const y of [15.9, 16.8, 17.6]) { K.box(GREY, [11.42, y, -27.32], [0.4, 0.06, 0.1]); K.box(GREY, [13.76, y, -27.32], [0.3, 0.06, 0.1]); }
  for (const [x, z] of [[10.05, -32], [10.05, -34.7]]) { K.box(RED, [x + 0.13, 16.1, z], [0.44, 0.5, 0.45]); K.box(GREY, [x + 0.18, 16.75, z + 0.65], [0.5, 0.4, 0.36]); } // 飛行甲板側
  // 下層平台欄杆上綁的吊鋪捲：一格一格
  const roll = (x, y, z, along) => K.rod(BUFF, along ? [x, y, z - 0.24] : [x - 0.24, y, z], along ? [x, y, z + 0.24] : [x + 0.24, y, z], 0.13, 10); for (let z = -36.9; z < -28.6; z += 0.54) for (const y of [18.45, 18.78]) { roll(9.9, y, z, true); roll(15.32, y, z, true); } for (let x = 11.5; x < 13.9; x += 0.54) for (const y of [18.45, 18.78]) roll(x, y, -38.74, false);
  // 信號旗箱與信號燈（艦橋後平台）
  for (const x of [11.75, 13.45]) { K.box(PALE, [x, 18.2, -26.42], [0.8, 0.95, 0.3]); for (let i = 1; i < 4; i++) K.box(DARK, [x, 18.2 + i * 0.23, -26.25], [0.74, 0.03, 0.05]); for (const q of [-0.2, 0, 0.2]) K.box(DARK, [x + q, 18.24, -26.25], [0.03, 0.88, 0.05]); }
  for (const x of [11.4, 13.8]) { K.rod(GREY, [x, 20.38, -28.4], [x, 21.4, -28.4], 0.06, 8); K.rod(GREY, [x, 21.55, -28.62], [x, 21.55, -28.2], 0.2, 16); K.rod(LAMP, [x, 21.55, -28.64], [x, 21.55, -28.6], 0.17, 16); }
}
// 煙囪：環箍、踏條、灑水管、口上的格柵、旁邊的蒸汽管
function funnels(K, F) {
  for (const f of CLASS.funnels) { const z = (f.from[0] + f.from[1]) / 2 + f.shift; const line = (dz, out) => { const L = []; for (let y = 13.6; y > 6.9; y -= 0.35) { const x = F(y, z + dz); if (x !== null && x > 13) L.push([x + out, y, z + dz]); } return L; };
    for (const dz of [-0.24, 0.24]) K.path(DARK, line(dz, 0.12), 0.022); const mid = line(0, 0.12); for (const p of mid) K.rod(DARK, [p[0], p[1], z - 0.24], [p[0], p[1], z + 0.24], 0.018);
    for (const dz of [-1.7, 1.7]) K.path(PALE, line(dz, 0.09), 0.085, 10); for (const dz of [-1.9, 1.9]) K.path(DARK, line(dz, 0.05), 0.03, 6);
    for (const q of line(0, 0).filter((_, i) => i % 5 === 0)) for (const s of [-1, 1]) { const n = 8; const P = []; for (let i = 0; i <= n; i++) { const dz = (s * i * 2.0) / n; const x = F(q[1], z + dz); if (x !== null && x > 12.6) P.push([x + 0.03, q[1], z + dz]); } K.path(GREY, P, 0.045, 6); }
  }
}
// 砲台上的東西：待發彈架、彈匣箱、引信盤、圍板立筋、傳聲器
function gunTubs(K) {
  const C = CLASS; for (const s of [1, -1]) {
    for (const z of C.ha.z) { const [x, y, r] = [C.ha.x, C.ha.y, C.ha.r]; for (let i = 0; i <= 12; i++) { const a = -1.45 + (2.9 * i) / 12; K.box(GREY, [s * (x + Math.cos(a) * (r + 0.05)), y - 0.02, z + Math.sin(a) * (r + 0.05)], [0.07, 0.82, 0.07]); } for (let i = 0; i < 9; i++) { const a = -1.2 + (2.4 * i) / 8; K.rod(BRASS, [s * (x + Math.cos(a) * (r - 0.22)), y + 0.02, z + Math.sin(a) * (r - 0.22)], [s * (x + Math.cos(a) * (r - 0.22)), y + 0.62, z + Math.sin(a) * (r - 0.22)], 0.075, 10); K.rod(GREY, [s * (x + Math.cos(a) * (r - 0.22)), y + 0.6, z + Math.sin(a) * (r - 0.22)], [s * (x + Math.cos(a) * (r - 0.22)), y + 0.86, z + Math.sin(a) * (r - 0.22)], 0.062, 10); }
      for (let i = 0; i < 12; i++) { const a = -1.35 + (2.7 * i) / 11; const b = -1.35 + (2.7 * (i + 1)) / 11; if (i < 11) for (const h of [0.2, 0.5]) K.rod(PALE, [s * (x + Math.cos(a) * (r - 0.12)), y + h, z + Math.sin(a) * (r - 0.12)], [s * (x + Math.cos(b) * (r - 0.12)), y + h, z + Math.sin(b) * (r - 0.12)], 0.02); } }
    for (const z of C.aa[s > 0 ? 'right' : 'left']) { const [x, y, r] = [C.aa.x, C.aa.y, C.aa.r]; for (let i = 0; i <= 9; i++) { const a = -1.45 + (2.9 * i) / 9; K.box(GREY, [s * (x + Math.cos(a) * (r + 0.05)), y - 0.02, z + Math.sin(a) * (r + 0.05)], [0.06, 0.96, 0.06]); } for (let i = 0; i < 8; i++) { const a = -1.3 + (2.6 * i) / 7; const [px, pz] = [s * (x + Math.cos(a) * (r - 0.2)), z + Math.sin(a) * (r - 0.2)]; K.box(DARK, [px, y - 0.02, pz], [0.2, 0.42, 0.2]); K.box(GREY, [px, y + 0.38, pz], [0.13, 0.12, 0.13]); } }
    for (const z of [...C.directors[s > 0 ? 'right' : 'left']]) { K.rod(BRASS, [s * 14.6, C.aa.y - 0.02, z + 0.8], [s * 14.6, C.aa.y + 1.2, z + 0.8], 0.035, 8); K.rod(BRASS, [s * 14.6, C.aa.y + 1.18, z + 0.8], [s * 14.72, C.aa.y + 1.28, z + 0.8], 0.06, 8); }
  }
}
// 崗位人員：每座砲、艦橋、飛行甲板、艦首艦尾。都站在轉動範圍外
function crew(K, H, D, spots, fit) {
  const C = CLASS; const out = (s) => -s * 1.571;
  for (const s of [1, -1]) {
    for (const z of C.ha.z) { const y = C.ha.y; person(K, [s * 13.1, y, z - 2.55], out(s), 'load'); person(K, [s * 13.2, y, z + 2.6], out(s), 'load'); person(K, [s * 14.2, y, z - 2.75], out(s) - s * 0.4, 'stand'); person(K, [s * 14.1, y, z + 2.8], out(s) + s * 0.4, 'look'); }
    for (const z of C.aa[s > 0 ? 'right' : 'left']) { const y = C.aa.y; person(K, [s * 13.6, y, z - 1.2], out(s), 'load'); person(K, [s * 13.6, y, z + 1.1], out(s) + s * 0.5, 'point'); }
    for (const z of C.directors[s > 0 ? 'right' : 'left']) person(K, [s * 14.55, C.aa.y, z], out(s), 'look'); for (const z of C.light[s > 0 ? 'right' : 'left']) person(K, [s * 14.45, C.aa.y, z], out(s));
    for (const [z, pose, yaw] of [[-98, 'stand', 0], [-78.5, 'point', 0.2], [-47.5, 'stand', 1.5], [6, 'stand', 0], [31, 'load', 0], [49, 'stand', 0.3], [71, 'look', 3.1], [97, 'stand', 3]]) { const w = D(z); if (w) person(K, [s * (w - 1), 15.4, z], s * yaw, pose, { hat: WHITE, top: z > 40 ? BLUE : KHAKI }); }
  }
  for (const { at: [x, y, z], yaw } of spots) person(K, [x + Math.sin(yaw) * 0.72, y, z + Math.cos(yaw) * 0.72], yaw, 'look');
  const top = 22.38; for (const [x, z, yaw] of [[10.95, -36.15, 0.7], [11.8, -36.85, 0.2], [13.4, -36.85, -0.2], [14.25, -36.15, -0.7]]) person(K, [x, top, z], yaw, 'look'); person(K, [12.6, top, -35.4], 0, 'point', { hat: BLUE, top: BLUE }); person(K, [13.5, top, -35.3], -0.3, 'stand', { hat: BLUE, top: BLUE });
  person(K, [12.6, 18.2, -26.85], 3.14, 'look', { hat: WHITE }); person(K, [10.5, 18.2, -37.4], 0.5, 'stand'); person(K, [14.8, 18.2, -37.4], -0.5, 'look');
  if (fit.has('aa19')) for (const [x, z, yaw, pose] of [[3.1, -117.6, 0.9, 'load'], [-3.1, -117.6, -0.9, 'load'], [6.4, -115.6, -0.6, 'load'], [-6.4, -115.6, 0.6, 'load'], [0.6, -108, 0, 'point']]) person(K, [x, H(x, z, 13), z], yaw, pose); if (fit.has('aa22')) for (const [x, z, yaw, pose] of [[2, 122.2, 3, 'load'], [-2, 122.2, 3.3, 'load'], [6.2, 119.6, 2.4, 'load'], [-6.2, 119.6, -2.4, 'load'], [0, 123.6, 3.14, 'look']]) person(K, [x, H(x, z, 7.4), z], yaw, pose);
}
// 平常版那一批圓角比較粗的舷側走道與砲台，換成圓的。認法：同一支程式用粗的再做一次，三角形一樣的拿掉
export function swap(d, coarse) {
  const key = (t, e) => { const c = [0, 1, 2].map((k) => (t[0].POSITION[k] + t[1].POSITION[k] + t[2].POSITION[k]) / 3); return c.map((v, k) => Math.round((v + e[k]) * 200)).join(); }; const E = []; for (const a of [-0.001, 0.001]) for (const b of [-0.001, 0.001]) for (const c of [-0.001, 0.001]) E.push([a, b, c]);
  const gone = new Set(); for (const t of coarse) for (const e of E) gone.add(key(t, e)); let n = 0; for (const name of ['super', 'fine']) { const node = find(d, name); for (const p of node.getMesh().listPrimitives()) { const all = flatten(p, node.getMatrix()); const keep = all.filter((t) => !gone.has(key(t, [0, 0, 0]))); if (keep.length === all.length) continue; n += all.length - keep.length; meshFrom(d, p, keep); node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); } }
  if (n < coarse.length * 0.97) throw new Error(`近景：平常版的走道與砲台只認出 ${n}／${coarse.length} 片`); return n;
}
// 往下看的第一面：x、z 那裡、低於 max 的最高點
function heights(d) { const T = ['hull', 'deck', 'super'].map((n) => triangles(find(d, n))); return (x, z, max = 99) => { let best = null; for (const t of T) for (let i = 0; i < t.length; i += 9) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.slice(i, i + 9); if (Math.min(az, bz, cz) > z || Math.max(az, bz, cz) < z || Math.min(ax, bx, cx) > x || Math.max(ax, bx, cx) < x) continue; const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-9) continue; const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det; const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det; if (u < 0 || v < 0 || u + v > 1) continue; const y = u * ay + v * by + (1 - u - v) * cy; if (y < max && (best === null || y > best)) best = y; } if (best === null) throw new Error(`甲板在 ${x}、${z} 沒有面`); return best; }; }
// 飛行甲板在某個前後位置的半寬；沒有甲板回 null
function halfDeck(d) { const t = triangles(find(d, 'deck')); const memo = new Map(); return (z) => { const k = z.toFixed(2); if (memo.has(k)) return memo.get(k); let w = null; for (let i = 0; i < t.length; i += 9) for (let q = 0; q < 3; q++) { const [a, b] = [i + q * 3, i + ((q + 1) % 3) * 3]; const [z0, z1] = [t[a + 2], t[b + 2]]; if ((z0 - z) * (z1 - z) > 0 || z0 === z1) continue; const f = (z - z0) / (z1 - z0); const x = t[a] + (t[b] - t[a]) * f; if (w === null || x > w) w = x; } memo.set(k, w); return w; }; }
// 零件庫的 12.7 公分連裝，近景那一份的砲尾沒有接到搖架（藏在防盾裡）：補兩根砲尾到耳軸的滑槽
function breeches(d) { const soups = [...shapes([-0.55, 0.55].map((x) => ({ shape: 'box', mat: 'paint', lib: 'steel-hull', at: [x, 1.66, -0.6], size: [0.34, 0.26, 3] }))).values()]; const m = meshOf(d, 'breech', soups); const host = find(d, 'part_jp-127mm-twin').getMesh(); for (const p of m.listPrimitives()) host.addPrimitive(p); m.dispose(); }
// 加在會掉的零件上的細節：零件已經有自己的節點（瑞鶴向翔鶴借的）就併進那一片，才會跟著一起掉；沒有就照一般細節放，由 patch.json 的 pick 圈走
const LOOSE = {
  drop_mainmast: (K) => { for (let y = 15.9; y < 30.5; y += 0.38) K.rod(DARK, [12.38, y, -22.05], [12.82, y, -22.05], 0.018); for (const q of [12.38, 12.82]) K.rod(DARK, [q, 15.4, -22.05], [q, 30.6, -22.05], 0.018); }, // 桅杆的踏條
  drop_crane: (K) => K.box(GREY, [13.3, 15.38, 51], [0.3, 0.12, 0.3]), // 起重機吊鉤的座
  drop_boat_s: (K) => { for (const z of [111.8, 113.8, 115.8]) K.box(BUFF, [3.6, 11.68, z], [1.66, 0.05, 0.28]); }, // 小艇的橫座板
  drop_boat_p: (K) => { for (const z of [111.8, 113.8, 115.8]) K.box(BUFF, [-3.6, 11.68, z], [1.66, 0.05, 0.28]); },
};
// make(K)：這艘船平常版用 Kit 做的那一批，粗的、細的各做一次
export function detail(d, make, both = false) {
  const X = skin(d); const near = (y, z) => { try { return X(y, z); } catch { return 0; } }; const H = heights(d); const D = halfDeck(d); const S = skin(d, 'super'); const F = (y, z) => { try { return S(y, z); } catch { return null; } };
  breeches(d); const fit = fitOf(d); const K = new Fine(); hullSide(K, X); hangarSide(K, near); flightDeck(K, D); forecastle(K, H); quarterdeck(K, H); island(K); funnels(K, F); gunTubs(K); crew(K, H, D, singles(d, both, fit), fit); if (make) { swap(d, make(new Kit(), fit).tris()); make(K, fit); }
  const paint = find(d, 'super').getMesh().listPrimitives()[0].getMaterial();
  for (const [name, add] of Object.entries(LOOSE)) { const n = find(d, name); if (!n) { add(K); continue; } const k = new Fine(); add(k); const q = d.createPrimitive().setMaterial(paint); meshFrom(d, q, k.tris()); n.getMesh().addPrimitive(q); }
  const p = d.createPrimitive().setMaterial(paint); meshFrom(d, p, K.tris()); find(d, 'CLOSE').addChild(d.createNode('close-detail').setMesh(d.createMesh('close-detail').addPrimitive(p)));
}
