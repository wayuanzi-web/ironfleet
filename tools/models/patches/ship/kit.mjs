// 自製船樣板共用的小工具：把方塊、圓柱、欄杆收成 params.json 的 blocks。座標：x 右舷、y 上（0＝水線）、z 往艦艉；公尺。
// 用法：const S = new Shapes(); S.box('house', [0, 5, 3], [4, 2, 6]); S.both(() => S.cyl('post', [6, 5, 3], [6, 8, 3], 0.1)); S.list
export const r3 = (x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 + 0 : x);
export const tidy = (v) => (Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, tidy(x)])) : r3(v));
export const STEEL = ['paint', 'steel-hull']; export const METAL = ['metal', 'metal-bare']; export const DECK = ['deck', 'linoleum']; export const GLASS = ['glass', 'glass']; export const DARK = ['paint', 'paint-matte']; export const CLOTH = ['canvas', 'canvas'];
const flip = (p) => [-p[0], ...p.slice(1)]; const neg = (x) => (x ? -x : undefined);
const mirror = (s) => ({ ...s, ...(s.at && { at: flip(s.at) }), ...(s.from && { from: flip(s.from), to: flip(s.to) }), ...(s.pts && { pts: s.pts.map(flip) }), ...(s.top && { top: s.top.map(flip) }), ...(s.shift && { shift: flip(s.shift) }), yaw: neg(s.yaw), roll: neg(s.roll) });
// 折線上每一點的高：table＝[[位置, 值], …]
export const lerp = (table) => (z) => { const i = Math.min(table.length - 1, Math.max(1, table.findIndex((q) => q[0] >= z) < 0 ? table.length - 1 : table.findIndex((q) => q[0] >= z))); const [a, b] = [table[i - 1], table[i]]; const t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; };
// 前面是圓弧的外形：half 半寬、zf 最前面、zb 最後面、deep 圓弧往後多深
export const bow = (half, zf, zb, deep = half, seg = 10) => [...Array.from({ length: seg + 1 }, (_, i) => { const a = (i / seg) * Math.PI; return [half * Math.cos(a), zf + deep * (1 - Math.sin(a))]; }), [-half, zb], [half, zb]];
export const mirrored = (right) => [...right, ...right.map(flip).reverse()]; // 右舷外形（由前往後）→ 封閉外形
export class Shapes {
  constructor() { this.list = []; this.n = new Map(); this.twin = false; }
  add(id, s) { const put = (x) => { const k = (this.n.get(id) || 0) + 1; this.n.set(id, k); this.list.push(tidy({ id: k > 1 ? `${id}-${k}` : id, ...x })); }; put(s); if (this.twin) put(mirror(s)); return this; }
  both(fn) { this.twin = true; try { fn(); } finally { this.twin = false; } return this; }
  box(id, at, size, more = {}, m = STEEL) { return this.add(id, { shape: 'box', mat: m[0], lib: m[1], at, size, ...more }); }
  cyl(id, from, to, r, more = {}, m = STEEL) { return this.add(id, { shape: 'cylinder', mat: m[0], lib: m[1], from, to, r, seg: 12, ...more }); }
  prism(id, pts, y0, y1, more = {}, m = STEEL) { return this.add(id, { shape: 'prism', mat: m[0], lib: m[1], y0, y1, pts, ...more }); }
  wall(id, pts, y0, y1, t = 0.07, more = {}, m = STEEL) { return this.add(id, { shape: 'wall', mat: m[0], lib: m[1], y0, y1, t, pts, ...more }); }
  house(id, pts, y0, y1) { return this.add(id, { shape: 'deckhouse', y0, y1, pts }); } // 甲板室：右舷外形由前往後，舷窗、門、外伸的頂板與欄杆由樣板加
  // 欄杆：沿折線每 step 公尺一支立柱、上下兩道橫桿
  rail(id, pts, y, { closed = false, step = 2.4, h = 1 } = {}) {
    const P = closed ? [...pts, pts[0]] : pts; for (let i = 1; i < P.length; i++) {
      const [a, b] = [P[i - 1], P[i]]; const [dx, dz] = [b[0] - a[0], b[1] - a[1]]; const L = Math.hypot(dx, dz); if (L < 0.05) continue; const n = Math.max(1, Math.round(L / step)); const yaw = Math.atan2(dx, dz); const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      for (const k of [0.5, 0.96]) this.box(`${id}-bar`, [c[0], y + h * k - 0.025, c[1]], [0.05, 0.05, L + 0.04], { yaw, lod: 0 }, METAL); for (let j = i > 1 || closed ? 1 : 0; j <= n; j++) this.box(`${id}-post`, [a[0] + (dx * j) / n, y - 0.03, a[1] + (dz * j) / n], [0.06, h + 0.02, 0.06], { yaw, lod: 0 }, METAL);
    } return this;
  }
  // 甲板邊的欄杆：跟著甲板的寬與高走，兩舷都做；gaps＝[[從, 到], …] 不做欄杆的地方（魚雷管要轉出舷外）
  edge(id, half, deck, z0, z1, { gaps = [], step = 2.4, h = 1, inset = 0.12 } = {}) {
    const n = Math.round((z1 - z0) / step); const at = (i) => { const z = z0 + ((z1 - z0) * i) / n; return [half(z) - inset, deck(z), z]; }; const open = (a, b) => gaps.some(([p, q]) => b[2] > p && a[2] < q);
    return this.both(() => { for (let i = 0; i <= n; i++) { const b = at(i); const a = i ? at(i - 1) : null; const c = i < n ? at(i + 1) : null; const left = a && !open(a, b); const right = c && !open(b, c); if (left || right) this.box(`${id}-post`, [b[0], b[1] - 0.05, b[2]], [0.06, h + 0.04, 0.06], { lod: 0 }, METAL); if (left) for (const k of [0.5, 0.96]) this.cyl(`${id}-bar`, [a[0], a[1] + h * k, a[2]], [b[0], b[1] + h * k, b[2]], 0.028, { seg: 4, lod: 0 }, METAL); } });
  }
  // 一圈防彈圍：半徑 R，朝 yaw（0＝朝艦艏、向左為正）的反方向留 gap 弧度的門
  tub(id, at, R, h = 1.05, { gap = 0.7, yaw = 0, seg = 16 } = {}) { const [x, y, z] = at; const pts = Array.from({ length: seg + 1 }, (_, i) => { const a = yaw + gap / 2 - Math.PI + ((2 * Math.PI - gap) * i) / seg; return [x - R * Math.sin(a), z - R * Math.cos(a)]; }); return this.wall(id, pts, y - 0.04, y + h, 0.06); }
  // 圓形平台：頂面在 at，底下收成一根柱子或接到 foot（[x, y, z]）
  stand(id, at, R, { foot = null, r = R * 0.45, t = 0.16 } = {}) { const [x, y, z] = at; this.cyl(`${id}-top`, [x, y - t, z], [x, y, z], R, { seg: 20 }); this.cyl(`${id}-cone`, [x, y - t - 0.5, z], [x, y - t + 0.02, z], r, { r1: R * 0.85, seg: 16 }); if (foot) this.cyl(`${id}-stem`, foot, [x, y - t - 0.45, z], r, { seg: 14 }); return this; }
  ports(id, x, y, zs, m = GLASS) { for (const z of zs) this.cyl(id, [x - 0.05, y, z], [x + 0.045, y, z], 0.2, { seg: 8, lod: 0 }, m); return this; }
  door(id, at, side) { return this.box(id, [at[0], at[1], at[2]], side === 'x' ? [0.12, 1.75, 0.75] : [0.75, 1.75, 0.12], { lod: 0 }, DARK); }
  bollard(id, x, y, z) { this.box(`${id}-base`, [x, y - 0.08, z], [0.55, 0.28, 1.5], {}, METAL); for (const d of [-0.45, 0.45]) this.cyl(id, [x, y + 0.1, z + d], [x, y + 0.72, z + d], 0.17, { seg: 8 }, METAL); return this; }
}
export const range = (a, b, step) => { const out = []; for (let z = a; z <= b + 1e-6; z += step) out.push(r3(z)); return out; };
