// 彈體的造形工具：沿彈軸 s（公尺，彈頭 0、往彈尾增加）放樣彈體、做尾翼、掛耳、導軌與複掛架。三角形的格式同 plane/kit.mjs。
// θ 從正上方往右（+X）轉。q 是細緻度：0 近、1 中、2 遠。貼圖座標由 cell 給：cell(s, 繞一圈的幾成 或 離彈軸多遠) → [u, v]。
import { box, clamp, cross, dot, face, grid, mix, smooth, sub, tube } from '../plane/kit.mjs';

export const SIDES = [32, 14, 8];
const DEG = Math.PI / 180;
// 面朝外：對著自己的中心算體積，負的就整批翻面（封口的面自己已經朝外，不要一起丟進來）
export function outward(tris) {
  let n = 0; const c = [0, 0, 0]; for (const t of tris) for (const p of t) { n++; for (let k = 0; k < 3; k++) c[k] += p[k]; } c.forEach((v, k) => { c[k] = v / n; });
  let v = 0; for (const [a, b, d] of tris) v += dot(sub(a, c), cross(sub(b, c), sub(d, c))); return v < 0 ? tris.map(([a, b, d]) => [a, d, b]) : tris;
}
const put = (p, uv) => [p[0], p[1], p[2], uv[0], uv[1], 0, 0, 0];
export const recolor = (tris, uv) => tris.map((t) => t.map((p) => { const [u, v] = uv(p); return [p[0], p[1], p[2], u, v, p[5], p[6], p[7]]; }));

// 弧線段：從 (s0, r0) 到 (s1, r1)，頭段鼓出來的弧。pow 越小越鈍
export const arc = (s0, r0, s1, r1, n, pow = 0.62) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) ** 1.6; return [mix(s0, s1, t), mix(r0, r1, (1 - (1 - t) ** 2) ** pow)]; });
// 彈體：rows 是 [s, 半徑] 或 [s, 半寬, 上高, 下高, 方正度（2 圓、越大越方）]
export function body(rows, cell, q, { caps = [true, true], sides = SIDES[q], crease = 32 } = {}) {
  const at = ([s, a, up = a, down = a, e = 2]) => Array.from({ length: sides + 1 }, (_, i) => { const t = (i / sides) * 2 * Math.PI; const [x, y] = [Math.sin(t), Math.cos(t)]; const k = 2 / e; const f = (v) => Math.sign(v) * Math.abs(v) ** k; return put([a * f(x), (y > 0 ? up : down) * f(y), s], cell(s, i / sides)); });
  const R = rows.map(at); const tris = outward(grid(R)); const end = (r, way) => face(r.slice(0, -1).map((p) => p.slice(0, 3)), way, [], () => cell(way[2] < 0 ? rows[0][0] : rows.at(-1)[0], 0.5));
  if (caps[0] && rows[0][1] > 0.004) tris.push(...end(R[0], [0, 0, -1])); if (caps[1] && rows.at(-1)[1] > 0.004) tris.push(...end(R.at(-1), [0, 0, 1])); return smooth(tris, crease);
}
// 尾噴口：從外圈往裡凹
export const nozzle = (s, r, depth, throat, cell, q) => { const n = SIDES[q]; const ring = (z, a) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 2 * Math.PI; return put([a * Math.sin(t), a * Math.cos(t), z], cell(z, i / n)); }); const rows = [ring(s, r), ring(s - depth, throat), ring(s - depth * 1.02, 0.001)]; const t = grid(rows); const want = t.reduce((v, [a, b, c]) => v + cross(sub(b, a), sub(c, a))[2], 0); return smooth(want > 0 ? t : t.map(([a, b, c]) => [a, c, b]), 40); };

const dirs = (deg) => { const a = deg * DEG; return { out: [Math.sin(a), Math.cos(a)], side: [Math.cos(a), -Math.sin(a)] }; };
// 一片翼：plan 由根到梢 [離彈軸, 前緣 s, 後緣 s]；thick [根厚, 梢厚]；deg 裝在哪個方向
export function fin({ plan, thick, deg, blunt = 0.0015 }, cell, q) {
  const { out, side } = dirs(deg); const last = plan.length - 1; const spot = (rho, s, t) => put([out[0] * rho + side[0] * t, out[1] * rho + side[1] * t, s], cell(s, rho));
  const R = plan.map(([rho, a, b], i) => { const h = mix(thick[0], thick[1], i / last) / 2; const at = (k, t) => spot(rho, mix(a, b, k), t); return q === 0 ? [at(0, 0), at(0.03, h * 0.3), at(0.25, h), at(0.7, h), at(1, blunt), at(1, -blunt), at(0.7, -h), at(0.25, -h), at(0.03, -h * 0.3)] : q === 1 ? [at(0, 0), at(0.3, h), at(1, blunt), at(1, -blunt), at(0.3, -h)] : [at(0, 0), at(0.4, h), at(1, 0), at(0.4, -h)]; });
  const tip = R[last].map((p) => p.slice(0, 3)); const e = [out[0], out[1], 0]; return smooth([...outward(grid(R, { wrap: true })), ...face(tip, e, [], (p) => cell(p[2], plan[last][0]))], 24);
}
export const fins = (def, list, cell, q) => list.flatMap((deg) => fin({ ...def, deg }, cell, q));
// 舵軸的圓座：翼根貼著彈體的小圓盤
export function hub(s, r, rad, deg, cell, high = 0.008) { const { out, side } = dirs(deg); const n = 12; const ring = (h, k) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI; const [a, b] = [Math.cos(t) * k, Math.sin(t) * k]; return put([out[0] * h + side[0] * a, out[1] * h + side[1] * a, s + b], cell(s + b, r)); }); const rows = [ring(r - 0.01, rad), ring(r + high, rad), ring(r + high + 0.003, rad * 0.8)]; return smooth([...outward(grid(rows, { wrap: true })), ...face(rows[2].map((p) => p.slice(0, 3)), [out[0], out[1], 0], [], () => cell(s, r))], 30); }
// 線槽、天線蓋：貼著彈體的長條，兩頭斜下去
export function strip({ s0, s1, r, deg, wide, high, ramp = 0.05 }, cell, q) {
  const { out, side } = dirs(deg); const w = wide / 2; const lift = (r - Math.sqrt(Math.max(0, r * r - w * w))) + 0.004; const base = r - lift; const at = (s, k) => [[-w, base], [-w * 0.8, base + (lift + high) * k], [w * 0.8, base + (lift + high) * k], [w, base]].map(([a, h]) => put([out[0] * h + side[0] * a, out[1] * h + side[1] * a, s], cell(s, (((deg + (a / r) / DEG) / 360) % 1 + 1) % 1)));
  return smooth(outward(grid([at(s0, 0.05), at(s0 + ramp, 1), at(s1 - ramp, 1), at(s1, 0.05)])), 20);
}
// 掛耳：半圈鐵環，站在彈體上方
export function lug(s, r, { size = 0.028, wire = 0.007 } = {}) { const p = Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * Math.PI; return [0, r + 0.004 + Math.sin(t) * size * 1.15, s - Math.cos(t) * size]; }); p[0][1] = p[8][1] = r - 0.012; return [...smooth(tube(p, wire, 6), 50), ...smooth(tube([[0, r - 0.008, s], [0, r + 0.006, s]], size * 1.35, 12), 30)]; }
// 導軌上的滑靴：倒 T 字
export const shoe = (s, r, long = 0.07, wide = 0.05) => [...smooth(box([0, r + 0.008, s], [wide * 0.45, 0.026, long]), 20), ...smooth(box([0, r + 0.022, s], [wide, 0.009, long], { bevel: 0.002 }), 20)];

// ---------- 掛架 ----------
const beam = (x, y0, y1, half, long, cell, q, { at = 0, nose = 0.16, e = 5 } = {}) => { const [c, h] = [(y0 + y1) / 2, (y1 - y0) / 2]; const L = long / 2; const rows = [[-L, 0.35, 0.3], [-L + nose * 0.35, 0.8, 0.75], [-L + nose, 1, 1], [L - nose, 1, 1], [L - nose * 0.3, 0.85, 0.8], [L, 0.5, 0.45]].map(([s, a, b]) => [s + at, half * a, h * b, h * b, e]); return body(rows, cell, q, { sides: [20, 12, 8][q] }).map((t) => t.map((p) => [p[0] + x, p[1] + c, ...p.slice(2)])); };
const block = (at, size, cell) => recolor(smooth(box(at, size, { bevel: Math.min(size[0], size[1]) * 0.18 }), 30), (p) => cell(p[2], clamp(0.5 + p[1] * 0.8 + p[0] * 0.3, 0.02, 0.98)));
export const TOP = 0.27; // 掛架頂面離掛點中心多高：剛好插進翼下與中線的派龍
// 複掛架：spots 是每一枚的中心 [x, y]，r 是彈的半徑。回傳 { paint, metal }
export function rack({ spots, r, long = 1.7 }, cell, q) {
  const paint = [...beam(0, 0.12, TOP, 0.055, 1.25, cell, q)]; const metal = []; const rows = [...new Set(spots.map((p) => p[1]))].sort((a, b) => b - a); const y0 = rows[0] + r + 0.03; paint.push(...beam(0, y0, Math.max(0.17, y0 + 0.09), 0.085, long, cell, q));
  rows.forEach((y, i) => {
    const under = y + r + 0.022; const list = spots.filter((p) => p[1] === y); if (i) paint.push(...beam(0, under, rows[i - 1] + r + 0.06, 0.036, long * 0.62, cell, q));
    for (const [x] of list) { const lower = Math.abs(x) < 0.01; if (!lower || i) paint.push(...beam(x, under, under + 0.075, 0.05, long * 0.82, cell, q)); if (!lower) for (const z of [-0.36, 0.36]) paint.push(...block([x / 2, under + 0.045, z], [Math.abs(x), 0.06, 0.15], cell));
      if (q === 0) for (const z of [-0.29, 0.29]) for (const s of [-1, 1]) { const a = 0.36; metal.push(...smooth(tube([[x + s * 0.045, under + 0.03, z], [x + s * Math.sin(a) * (r + 0.03), y + Math.cos(a) * (r + 0.026), z], [x + s * Math.sin(a) * (r + 0.004), y + Math.cos(a) * (r + 0.004), z]], 0.008, 6), 40)); } }
  }); return { paint, metal };
}
// 單枚的導軌：從派龍底到彈背
export function rail({ r, long, at = 0, half = 0.042 }, cell, q) { const y = r + 0.012; const paint = [...beam(0, y, y + 0.075, half, long, cell, q, { at, nose: 0.12 }), ...beam(0, y + 0.05, TOP, half * 0.72, long * 0.55, cell, q, { at, nose: 0.2 })]; const metal = q ? [] : [...smooth(box([0, y + 0.004, at - long * 0.36], [half * 1.7, 0.012, 0.16]), 20), ...smooth(box([0, y + 0.004, at + long * 0.36], [half * 1.7, 0.012, 0.16]), 20)]; return { paint, metal }; }
