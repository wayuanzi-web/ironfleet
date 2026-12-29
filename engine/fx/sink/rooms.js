// 斷口裡面：船艙全部從沉沒資料長出來（外框、甲板多高、哪幾艙是鍋爐、輪機、彈藥、油），不另外做模型、不多下載。沒有專屬資料的船用通用分艙，一樣長得出來。
// 這裡只算頂點，不碰畫圖的程式庫，所以背景執行緒和測試都能跑。佈置是照艙的種類示意，不是哪一艘的圖面。
import { dice } from './shape.js';
/** @typedef {import('./shape.js').Shape} Shape */
/** 一批四邊形，由船頭往船尾排好。`mid`＝每一片的 z；`col` 第四格 255＝燈 @typedef {{ pos: Float32Array, nor: Int8Array, col: Uint8Array, idx: Uint32Array, mid: Float32Array }} Mesh */
const C = { hold: 0x5d5148, mach: 0x7d7f78, crew: 0xa09a86, hall: 0x8b9189, deck: 0x4d4a45, rib: 0x585a55, red: 0x5a2f22, pipe: 0x8c8a80, brass: 0x6e5a38, dark: 0x2a2b2c, bed: 0x8d7f62, locker: 0x6a6f66, wood: 0x5b4a33, tank: 0x7a7c76, shaft: 0x9a968a, scorch: 0x17120e, raw: 0x6f6a62 };

/** @param {() => number} R */
export function pen(R) {
  const P = /** @type {number[]} */ ([]), N = /** @type {number[]} */ ([]), K = /** @type {number[]} */ ([]), Z = /** @type {number[]} */ ([]);
  const kit = {
    /** 四個角 [x, y, z]，繞一圈 @param {number[]} a @param {number[]} b @param {number[]} c @param {number[]} d @param {number} hex @param {number} [lit] @param {number} [lamp] */
    quad(a, b, c, d, hex, lit = 1, lamp = 0) {
      const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (l < 1e-6) return; const e = lamp ? 1 : lit * (.86 + R() * .26);
      for (const p of [a, b, c, d]) { P.push(p[0], p[1], p[2]); N.push(x / l * 127, y / l * 127, z / l * 127, 0); K.push(Math.min(255, (hex >> 16) * e), Math.min(255, (hex >> 8 & 255) * e), Math.min(255, (hex & 255) * e), lamp ? 255 : 0); } Z.push((a[2] + b[2] + c[2] + d[2]) / 4);
    },
    /** 箱子：中心、三邊長、繞直軸與長軸各轉多少 @param {number} hex @param {number} x @param {number} y @param {number} z @param {number} w @param {number} h @param {number} l @param {number} [yaw] @param {number} [roll] @param {number} [lamp] */
    box(hex, x, y, z, w, h, l, yaw = 0, roll = 0, lamp = 0) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll), p = (/** @type {number} */ i) => { const a = (i & 1 ? .5 : -.5) * w, b = (i & 2 ? .5 : -.5) * h, c = (i & 4 ? .5 : -.5) * l, u = a * cr - b * sr, v = a * sr + b * cr; return [x + u * cy + c * sy, y + v, z - u * sy + c * cy]; };
      for (const [a, b, c, d] of lamp ? [[0, 1, 5, 4]] : [[0, 1, 3, 2], [4, 6, 7, 5], [0, 2, 6, 4], [1, 5, 7, 3], [2, 3, 7, 6], [0, 4, 5, 1]]) this.quad(p(a), p(b), p(c), p(d), hex, 1, lamp);
    },
    /** 圓筒：`axis` 躺著朝後（z）、橫的（x）、立著（y） @param {number} hex @param {number} x @param {number} y @param {number} z @param {number} r @param {number} len @param {'x' | 'y' | 'z'} [axis] @param {number} [n] @param {boolean} [caps] */
    tube(hex, x, y, z, r, len, axis = 'z', n = 10, caps = true) {
      const at = (/** @type {number} */ k, /** @type {number} */ s) => { const a = k / n * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r, w = s * len / 2; return axis === 'z' ? [x + u, y + v, z + w] : axis === 'y' ? [x + u, y + w, z - v] : [x + w, y + u, z + v]; };
      for (let k = 0; k < n; k++) { this.quad(at(k, -1), at(k + 1, -1), at(k + 1, 1), at(k, 1), hex); if (caps && k % 2 === 0) for (const s of [-1, 1]) { const o = axis === 'z' ? [x, y, z + s * len / 2] : axis === 'y' ? [x, y + s * len / 2, z] : [x + s * len / 2, y, z]; this.quad(o, at(k, s), at(k + 1, s), at(k + 2, s), hex, .85); } }
    },
    /** @returns {Mesh} */
    done() {
      const n = Z.length, order = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => Z[a] - Z[b]), pos = new Float32Array(n * 12), nor = new Int8Array(n * 16), col = new Uint8Array(n * 16), idx = new Uint32Array(n * 6), mid = new Float32Array(n);
      order.forEach((q, i) => { for (let k = 0; k < 12; k++) pos[i * 12 + k] = P[q * 12 + k]; for (let k = 0; k < 16; k++) { nor[i * 16 + k] = N[q * 16 + k]; col[i * 16 + k] = K[q * 16 + k]; } idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); mid[i] = Z[q]; });
      return { pos, nor, col, idx, mid };
    },
  };
  return kit;
}
/** 各層甲板多高：底艙一到兩層，水密甲板上面是住艙，有機庫的船上面是挑高的大廳。由下往上 @param {Shape} S @returns {{ y: number, kind: 'hold' | 'low' | 'crew' | 'hall' }[]} */
export function decks(S) {
  const h = Math.max(1.9, 2.5 * Math.min(1.1, S.size + .25)), out = /** @type {any[]} */ ([{ y: S.keelM + .7 * S.size + .15, kind: 'hold' }]), deep = S.lowM - out[0].y; if (deep > h * 1.7) out.push({ y: S.lowM - Math.min(h * 1.15, deep / 2), kind: 'low' }); let y = S.lowM; const tall = 4.7 * Math.min(1.1, S.size + .15);
  if (S.hangar) { out.push({ y, kind: 'crew' }); for (y += h; y < S.topM - tall * .45; y += tall) out.push({ y, kind: 'hall' }); } else for (; y < S.topM - h * .6; y += h) out.push({ y, kind: 'crew' });
  return out;
}

/** 整艘的船艙。算一次就好，每一段各畫靠斷口的那一截 @param {Shape} S @param {number} [seed] @returns {Mesh} */
export function rooms(S, seed = 71) {
  const R = dice(seed), Q = pen(R), k = S.size, skin = .2 + .3 * k, DK = decks(S), step = Math.max(1.2, 4 * Math.min(1, k + .1)), Zs = /** @type {number[]} */ ([]); for (let z = S.z0 + step; z < S.z1 - step * .5; z += step) Zs.push(z);
  /** 內側船殼離中線多遠 */ const w = (/** @type {number} */ z, /** @type {number} */ y) => Math.max(0, S.wide(z, Math.min(y, S.deck(z) - .06)) - skin), roof = (/** @type {number} */ z) => S.deck(z) - .12, coat = (/** @type {number} */ z, /** @type {number} */ y) => (y > S.lowM + (S.hangar ? 2.6 : 99) ? C.hall : y > S.lowM ? C.crew : S.rooms.some(r => (r.kind === 'boil' || r.kind === 'eng') && z > r.z0 && z < r.z1) ? C.mach : C.hold);
  // 內側船殼與肋骨
  const YL = /** @type {number[]} */ ([]); for (let i = 0, n = Math.max(7, Math.round((S.topM - S.keelM) / 2)); i <= n; i++) YL.push(S.keelM + .3 * k + (S.topM + 4 - S.keelM) * i / n);
  for (let i = 0; i < Zs.length - 1; i++) { const a = Zs[i], b = Zs[i + 1]; for (let j = 0; j < YL.length - 1; j++) { const y0 = YL[j], ya = Math.min(YL[j + 1], roof(a)), yb = Math.min(YL[j + 1], roof(b)); if (y0 < Math.max(S.keel(a), S.keel(b)) || Math.min(ya, yb) <= y0 + .05) continue; const p = w(a, y0), q = w(b, y0), r = w(b, yb), s = w(a, ya); if (p + q + r + s < skin * 3) continue;
    for (const g of [-1, 1]) { Q.quad([g * p, y0, a], [g * q, y0, b], [g * r, yb, b], [g * s, ya, a], coat(a, y0)); for (const f of [0, .5]) { const z = a + step * f, e = w(z, y0), t = Math.min(YL[j + 1], roof(z)), u = w(z, t), d = .45 * k + .08; if (u > d) Q.quad([g * e, y0, z], [g * Math.max(0, e - d), y0, z], [g * (u - d), t, z], [g * u, t, z], C.rib); } } } }
  // 甲板與橫樑
  const top = [...DK.slice(1).map(d => ({ ...d, roof: false })), { y: 1e9, kind: 'hall', roof: true }, { ...DK[0], roof: false }];
  for (const d of top) for (let i = 0; i < Zs.length - 1; i++) { const a = Zs[i], b = Zs[i + 1], ya = d.roof ? roof(a) : d.y, yb = d.roof ? roof(b) : d.y, c = (a + b) / 2; if (!d.roof && (d.y > Math.min(roof(a), roof(b)) - .6 || d.y < Math.max(S.keel(a), S.keel(b)) + .05)) continue; if (d.kind === 'low' && S.rooms.some(r => (r.kind === 'boil' || r.kind === 'eng') && c > r.z0 && c < r.z1)) continue;
    const p = w(a, ya), q = w(b, yb); if (p + q < skin * 3) continue; const t = .12 * k + .05; Q.quad([-p, ya, a], [p, ya, a], [q, yb, b], [-q, yb, b], d.kind === 'hall' ? 0x5f625e : C.deck); Q.quad([-p, ya - t, a], [-q, yb - t, b], [q, yb - t, b], [p, ya - t, a], C.deck, .8); if (d.kind !== 'hold') { Q.box(C.rib, 0, ya - t - .18 * k, a, Math.max(.2, p * 2 - .3), .36 * k + .05, .14 * k + .03); for (const x of [-.45, .45]) Q.box(C.rib, x * p, ya - t - .14 * k, c, .16 * k + .03, .28 * k + .04, step); } }
  // 橫隔壁：水密甲板底下照分艙的界線，上面每隔一段一道、中間留門
  const wall = (/** @type {number} */ z, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number} */ hex, /** @type {number} */ door) => { const n = 4; y1 = Math.min(y1, roof(z)); y0 = Math.max(y0, S.keel(z) + .1); if (y1 < y0 + .4) return; for (let j = 0; j < n; j++) { const a = y0 + (y1 - y0) * j / n, b = y0 + (y1 - y0) * (j + 1) / n, p = w(z, a), q = w(z, b); if (p + q < .4) continue; if (door && j < 3 && p > door * 2.4) for (const g of [-1, 1]) { Q.quad([g * p, a, z], [g * door * 1.9, a, z], [g * door * 1.9, b, z], [g * q, b, z], hex); Q.quad([g * door, a, z], [0, a, z], [0, b, z], [g * door, b, z], hex); } else Q.quad([-p, a, z], [p, a, z], [q, b, z], [-q, b, z], hex); } };
  const edges = [...new Set(S.rooms.filter(r => r.kind !== 'up').flatMap(r => [Math.round(r.z0 * 10) / 10, Math.round(r.z1 * 10) / 10]))].sort((a, b) => a - b); let was = -1e9; for (const z of edges) if (z - was > 2.5 * k && z > S.z0 + step && z < S.z1 - step) { was = z; wall(z + .4 * k, S.keelM, S.lowM, coat(z, S.keelM), 0); }
  for (let i = 0; i < DK.length; i++) { const d = DK[i]; if (d.kind !== 'crew' && d.kind !== 'hall') continue; const up = DK[i + 1]?.y ?? S.topM + 4, gap = (d.kind === 'hall' ? 40 : 10) * Math.max(.4, k); for (let z = S.z0 + gap; z < S.z1 - gap * .4; z += gap) if (d.kind === 'hall') for (const g of [-1, 1]) { const x = w(z, d.y + 2); if (x > 5 * k && up < roof(z) + 1) Q.box(C.rib, g * (x - 1.2 * k), (d.y + up) / 2, z, 2.4 * k, up - d.y - .4, .3 * k); } else wall(z + .7, d.y, up - .15, C.crew, Math.max(.75, 2.6 * k)); }
  // 每一艙照種類放東西
  const drums = [C.brass, 0x6c6a5c, 0x767b72];
  for (const r of S.rooms) {
    const L = r.z1 - r.z0, x = (r.x0 + r.x1) / 2, wide = r.x1 - r.x0, h = Math.min(r.y1, S.lowM) - r.y0, floor = Math.max(r.y0, S.keelM + .7 * k + .15), mid = floor + h * .46;
    if (r.kind === 'boil') { const n = Math.max(1, Math.round(L / (12 * Math.max(.45, k)))), rr = Math.min(wide * .42, h * .3); for (let i = 0; i < n; i++) { const z = r.z0 + L * (i + .5) / n, l = L / n * .66; Q.tube(C.dark, x, mid, z, rr, l, 'z', 14); Q.tube(C.pipe, x, mid + rr, z, rr * .26, l * 1.06); Q.box(C.dark, x, floor + h * .09, z, rr * 1.8, h * .14, l * .92); for (const e of [-.34, 0, .34]) Q.tube(C.brass, x, mid, z + e * l, rr * 1.03, l * .025, 'z', 14); Q.box(0x3b3c3c, x * .8, floor + h * .93, z, rr * .8, h * .3, l * .4, 0, x > 0 ? .35 : -.35); } }
    else if (r.kind === 'eng') { const n = Math.max(1, Math.round(L / (18 * Math.max(.45, k)))), rr = Math.min(wide * .3, h * .22); for (let i = 0; i < n; i++) { const z = r.z0 + L * (i + .5) / n, l = L / n; Q.tube(C.pipe, x, mid - h * .08, z - l * .2, rr, l * .34, 'z', 14); Q.tube(C.pipe, x + (x < 0 ? -1 : 1) * rr * 1.25, mid - h * .16, z - l * .16, rr * .6, l * .28); Q.box(C.mach, x, floor + h * .3, z + l * .17, wide * .7, h * .46, l * .26); Q.tube(C.dark, x, floor + h * .3, z + l * .33, rr * .9, l * .05, 'z', 14); for (let j = 0; j < 4; j++) Q.tube(j % 2 ? C.pipe : C.brass, x + (j / 3 - .5) * wide * .7, floor + h * .82 + R() * .2, z, (.1 + R() * .1) * (k + .2), l * .96, 'z', 7, false); } for (let z = r.z1 - .1, n2 = 0; z < S.z1 - S.lengthM * .1 && n2 < 60; z += step, n2++) if (w(z, S.keelM * .62) > Math.abs(x) + .5) Q.tube(C.shaft, x, S.keelM * .62, z + step / 2, .34 * k + .05, step, 'z', 8, false); }
    else if (r.kind === 'mag') { const g = 2.4 * Math.max(.4, k), gas = S.sink.magazines.some((/** @type {any} */ m) => m.kind === 'gas' && r.z0 < m.z1 && r.z1 > m.z0); for (let z = r.z0 + g; z < r.z1 - g * .6; z += gas ? g * 2 : g) for (let u = r.x0 + g * .5; u < r.x1 - g * .4; u += gas ? g * 1.8 : g * .8) { if (Math.abs(u) > w(z, floor + .4) - .5) continue; if (gas) { Q.tube(C.tank, u, floor + h * .4, z, g * .62, h * .74, 'y', 12); Q.tube(C.brass, u, floor + h * .42, z, g * .65, .2 * k, 'y', 12, false); } else for (const y of h > 4 * k ? [.09, .4, .7] : [.12]) { Q.tube(drums[(R() * 3) | 0], u, floor + h * y, z, g * .14, g * .72, 'z', 8); if (R() < .5) Q.box(C.rib, u, floor + h * y + g * .2, z, g * .5, g * .05, g * .8); } } }
    else if (r.kind === 'void' || r.kind === 'end') { const g = 5.5 * Math.max(.4, k); for (let z = r.z0 + g / 2; z < r.z1; z += g) { const u = r.kind === 'void' ? x - Math.sign(x) * wide * .1 : x; if (w(z, floor + .6) < Math.abs(u) + .4) continue; if (r.kind === 'void') Q.quad([x - Math.sign(x) * wide * .48, r.y0, z - g / 2], [x - Math.sign(x) * wide * .48, r.y0, z + g / 2], [x - Math.sign(x) * wide * .48, r.y1, z + g / 2], [x - Math.sign(x) * wide * .48, r.y1, z - g / 2], C.mach, .9); else if (R() < .8) Q.box([C.wood, C.locker, C.tank][(R() * 3) | 0], u + (R() - .5) * wide * .5, floor + .7 * k + .2, z, (1 + R()) * k + .3, 1.4 * k + .3, (1.2 + R()) * k + .3, R()); } }
  }
  // 住艙的床、櫃子、箱子；機庫兩側的工作台與油桶
  for (let i = 0; i < DK.length; i++) { const d = DK[i]; if (d.kind !== 'crew' && d.kind !== 'hall') continue; const n = Math.round(S.lengthM * (d.kind === 'hall' ? .22 : .75)); for (let j = 0; j < n; j++) { const z = S.z0 * .86 + R() * S.lengthM * .86, side = w(z, d.y + 1) - .8, t = R(); if (side < .8 || d.y > roof(z) - 1.6) continue; const s = Math.min(1, k + .35); if (d.kind === 'hall') { const x = (R() < .5 ? -1 : 1) * (side - R() * 1.4); if (t < .5) Q.box(0x66583f, x, d.y + .5 * s, z, .9 * s, .9 * s, 2.2 * s); else Q.tube(C.red, x, d.y + .5 * s, z, .32 * s, .95 * s, 'y', 8); continue; } const x = (R() - .5) * 2 * side; if (t < .45) { for (const y of [.5, 1.3]) Q.box(C.bed, x, d.y + y * s, z, .8 * s, .12 * s, 1.9 * s); Q.box(C.rib, x - .42 * s, d.y + .9 * s, z - .9 * s, .06, 1.8 * s, .06); } else if (t < .75) Q.box(C.locker, x, d.y + .95 * s, z, .6 * s, 1.8 * s, .6 * s, R() * 3); else Q.box(C.wood, x, d.y + .4 * s, z, 1.4 * s, .75 * s, .8 * s, R() * 3); } }
  // 天花板的管線與燈
  for (let i = 1; i <= DK.length; i++) { const y = (DK[i]?.y ?? S.topM) - .35 * k - .12, n = Math.max(3, Math.round(6 * k)), len = step * 3; for (let z = S.z0 + len; z < S.z1 - len; z += len) { const m = w(z, y) - .6; if (m < 1 || y > Math.min(roof(z - len / 2), roof(z + len / 2))) continue; for (let j = 0; j < n; j++) Q.tube(j % 3 ? C.pipe : C.brass, (j / (n - 1) - .5) * 1.7 * m, y - R() * .25 * k, z, (.06 + R() * .1) * (k + .3), len, 'z', 6, false); for (const x of m > 6 ? [-.5, .5] : [0]) Q.box(0xffdca0, x * m + .3, y - .1, z + R() * step, .55 * k + .12, .1, .95 * k + .2, 0, 0, 1); } }
  return Q.done();
}

/** 斷口邊上翻出來的鋼板、垂下來的管線。`dir`＝這一段在切口的哪一邊：1 往船尾、−1 往船頭 @param {Shape} S @param {number} z @param {1 | -1} dir @param {number} [seed] @returns {Mesh} */
export function tears(S, z, dir, seed = 5) {
  const R = dice(seed * 7919 + Math.round(z * 13) + dir * 3 + 11), Q = pen(R), k = Math.max(.25, S.size), out = -dir, ring = S.section(z), dark = () => (R() < .6 ? C.scorch : R() < .5 ? C.raw : C.deck);
  // 外殼：一片一片往外翻
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / (1.3 * k))); for (let j = 0; j < n; j++) { if (R() < .22) continue; const p = [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n], q = [a[0] + (b[0] - a[0]) * (j + 1) / n, a[1] + (b[1] - a[1]) * (j + 1) / n], l = (.4 + R() * R() * 3.2) * k, f = (R() - .3) * .7, m = Math.hypot(p[0], p[1]) || 1, nx = p[0] / m, ny = p[1] / m, c = dark(); const e = [(p[0] + q[0]) / 2 + nx * l * f * .4, (p[1] + q[1]) / 2 + ny * l * f * .4, z + out * l * .6]; Q.quad([p[0], p[1], z], [q[0], q[1], z], [e[0] + (q[0] - p[0]) * .4, e[1] + (q[1] - p[1]) * .4, e[2]], [e[0] - (q[0] - p[0]) * .4, e[1] - (q[1] - p[1]) * .4, e[2]], c); Q.quad([e[0] - (q[0] - p[0]) * .4, e[1] - (q[1] - p[1]) * .4, e[2]], [e[0] + (q[0] - p[0]) * .4, e[1] + (q[1] - p[1]) * .4, e[2]], [e[0] + nx * l * f + (R() - .5) * k, e[1] + ny * l * f, z + out * l], [e[0] + nx * l * f - .1 * k, e[1] + ny * l * f + .1, z + out * l], c, .8); } }
  // 各層甲板的邊
  for (const d of [...decks(S).map(v => v.y), S.deck(z) - .1]) { const W = S.wide(z, d) - .4 * k; if (W < 1.5 * k) continue; for (let x = -W; x < W;) { const u = (.35 + R() * 1.3) * k, l = (.4 + R() * R() * 3.4) * k, b = (R() - .62) * 1.4, s = (R() - .5) * k, x1 = Math.min(W, x + u); Q.quad([x, d, z], [x1, d, z], [x1 + s, d + b * l * .7, z + out * l], [x + s + u * .3, d + b * l * .7, z + out * l * .92], dark()); x += u * (.85 + R() * .35); } }
  // 垂下來的管線
  const hung = decks(S).slice(1).map(v => v.y).concat(S.deck(z)); for (let i = 0; i < 26 + 50 * k; i++) { const y = hung[(R() * hung.length) | 0] - .3 * k, W = Math.max(.4, S.wide(z, y) - .8 * k), x = (R() - .5) * 2 * W, l = (.6 + R() * 3) * k, b = (.03 + R() * .06) * k + .01, s = (R() - .5) * k, e = out * (.2 + R() * 1.3) * k; Q.quad([x - b, y, z], [x + b, y, z], [x + b + s, y - l * .5, z + e], [x - b + s, y - l * .5, z + e], C.dark); Q.quad([x - b + s, y - l * .5, z + e], [x + b + s, y - l * .5, z + e], [x + b + s * 1.2, y - l, z + e * 1.05], [x - b + s * 1.2, y - l, z + e * 1.05], C.dark); }
  return Q.done();
}

const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
/** 一個長方體裡的水面切在哪裡（沿 u 量），裝到 V 立方公尺 */
function level(/** @type {number[]} */ L, /** @type {number[]} */ u, /** @type {number} */ V) { const vol = (/** @type {number} */ s) => { let v = 0; for (let k = 0; k < 8; k++) { const t = s - ((k & 1 ? u[0] * L[0] : 0) + (k & 2 ? u[1] * L[1] : 0) + (k & 4 ? u[2] * L[2] : 0)); if (t > 0) v += ((k & 1) + (k >> 1 & 1) + (k >> 2 & 1) & 1 ? -1 : 1) * t * t * t; } return v / (6 * u[0] * u[1] * u[2]); }; let a = 0, b = u[0] * L[0] + u[1] * L[1] + u[2] * L[2]; for (let i = 0; i < 16; i++) { const s = (a + b) / 2; if (vol(s) > V) b = s; else a = s; } return (a + b) / 2; }
/**
 * 這一刻各艙的水面，寫成一批三角形（船的座標）。`m`＝這一段的矩陣（船 → 錄製的世界，直的排）；`out` 滿了就不再寫。回傳寫了幾個頂點
 * @param {Shape} S @param {any} rec @param {number} frame 第幾格 @param {{ z0: number, z1: number }} body @param {ArrayLike<number>} m @param {Float32Array} out
 */
export function pools(S, rec, frame, body, m, out) {
  const up = [m[1], m[5], m[9]], NC = rec.comp.length, map = rec.map ??= rec.comp.map((/** @type {string} */ id) => S.rooms.findIndex(r => r.id === id.replace(/b+$/, ''))), room = rec.sum ??= new Float32Array(S.rooms.length); room.fill(0); for (let j = 0; j < NC; j++) if (map[j] >= 0) room[map[j]] += rec.fl[frame * NC + j]; let n = 0;
  for (let i = 0; i < S.rooms.length; i++) {
    const c = S.rooms[i], z0 = Math.max(c.z0, body.z0), z1 = Math.min(c.z1, body.z1), full = Math.min(1, room[i] / (c.cap * 1.025)); if (room[i] <= 1 || z1 - z0 < .4 || full > .985) continue;
    const L = [c.x1 - c.x0, c.y1 - c.y0, z1 - z0], u = up.map(v => Math.max(1e-3, Math.abs(v))), g = up.map(v => (v < 0 ? -1 : 1)); let s = level(L, u, L[0] * L[1] * L[2] * full);
    if (c.kind === 'up') { s = Math.min(s, -(m[1] * (g[0] > 0 ? c.x0 : c.x1) + m[5] * (g[1] > 0 ? c.y0 : c.y1) + m[9] * (g[2] > 0 ? z0 : z1) + m[13])); if (s <= .05) continue; }   // 上層不是水密的：水面不會比外面的海高
    const at = (/** @type {number} */ k) => [k & 1 ? L[0] : 0, k & 2 ? L[1] : 0, k & 4 ? L[2] : 0], pts = /** @type {number[][]} */ ([]); for (const [p, q] of EDGE) { const A = at(p), B = at(q), da = u[0] * A[0] + u[1] * A[1] + u[2] * A[2] - s, db = u[0] * B[0] + u[1] * B[1] + u[2] * B[2] - s; if ((da < 0) === (db < 0)) continue; const t = da / (da - db); pts.push([0, 1, 2].map(e => A[e] + (B[e] - A[e]) * t)); } if (pts.length < 3) continue;
    const o = [0, 1, 2].map(e => pts.reduce((a, b) => a + b[e], 0) / pts.length), l = Math.hypot(u[0], u[1], u[2]), U = u.map(v => v / l), X0 = pts[0].map((v, e) => v - o[e]), xl = Math.hypot(X0[0], X0[1], X0[2]) || 1, X = X0.map(v => v / xl), Y = [U[1] * X[2] - U[2] * X[1], U[2] * X[0] - U[0] * X[2], U[0] * X[1] - U[1] * X[0]], ang = (/** @type {number[]} */ p) => Math.atan2(p.reduce((a, v, e) => a + (v - o[e]) * Y[e], 0), p.reduce((a, v, e) => a + (v - o[e]) * X[e], 0)); pts.sort((a, b) => ang(a) - ang(b));
    for (let j = 1; j < pts.length - 1 && n * 3 + 9 <= out.length; j++) for (const p of [pts[0], pts[j], pts[j + 1]]) { const y = g[1] > 0 ? c.y0 + p[1] : c.y1 - p[1], z = g[2] > 0 ? z0 + p[2] : z1 - p[2], lim = Math.max(.1, S.wide(z, y) - .3 * S.size - .1), x = g[0] > 0 ? c.x0 + p[0] : c.x1 - p[0]; out[n * 3] = Math.max(-lim, Math.min(lim, x)); out[n * 3 + 1] = y; out[n * 3 + 2] = z; n++; }
  }
  return n;
}
