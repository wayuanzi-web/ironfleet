// 停在甲板上、彈射器上的那一架（零件庫 jp-e13a）：和會飛的那一架同一份參數（plan.mjs），這裡只把它換成零件庫認得的方塊清單，粗一點。
// 改了 plan.mjs 就重跑：node tools/models/patches/e13a/deck.mjs（寫進 packs/pacific/models/parts/jp-e13a/params.json）。測試會比對兩邊一樣。
// 做法：機身、座艙罩、浮筒、垂尾是一層一層水平的外形疊起來；主翼與平尾切成小塊，每塊的頂面照翼剖面；細的東西用圓柱。原點＝浮筒底，機首朝 −z。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { curve, mix, range } from '../plane/kit.mjs';
import { fin, fuselage, stab, wing } from '../plane/form.mjs';
import { PLAN } from './plan.mjs';
const GREEN = { mat: 'paint', lib: 'paint-jp-air-green' }; const GRAY = { mat: 'paint', lib: 'paint-jp-air-gray' }; const RED = { mat: 'paint', lib: 'paint-jp-red' }; const METAL = { mat: 'metal', lib: 'metal-bare' }; const GLASS = { mat: 'glass', lib: 'glass' };
const r = (v) => (Array.isArray(v) ? v.map(r) : Math.round(v * 1000) / 1000);

// folded：外翼折起來的那一種（零件 jp-e13a-folded，由 patches/ship/parts.mjs 叫）。折線、角度、翼剖面都從 plan.mjs 讀
export function deck(P, { folded = false } = {}) {
  const up = -(P.gear.axle[1] - P.gear.tyre); const out = []; const Y = (y) => r(y + up);
  // 水平一層：half(z, y) 是半寬；[z0, z1] 是那個高度有東西的範圍。上下兩個外形點數一樣才接得起來
  const reach = (half, zs, y) => { const on = zs.filter((z) => half(z, y) > 0.004); return on.length ? [on[0], on.at(-1)] : null; };
  const outline = (half, zs, y, n) => { const R = reach(half, zs, y); if (!R) return null; const side = range(0, 1, n).map((t) => mix(...R, (1 - Math.cos(t * Math.PI)) / 2)).map((z) => [Math.max(0.004, half(z, y)), z]); return [...side, ...side.slice().reverse().map(([x, z]) => [-x, z])]; };
  const layers = (half, zs, ys, n, look, x = 0, lod) => { const at = ys.map((y) => outline(half, zs, y, n)); for (let i = 0; i + 1 < ys.length; i++) if (at[i] && at[i + 1]) out.push({ shape: 'prism', y0: Y(ys[i]), y1: Y(ys[i + 1]), pts: r(at[i].map(([a, z]) => [a + x, z])), top: r(at[i + 1].map(([a, z]) => [a + x, z])), ...look, ...(lod !== undefined && { lod }) }); };
  const tube = (a, b, rad, look, seg = 6, r1, lod) => out.push({ shape: 'cylinder', from: r([a[0], a[1] + up, a[2]]), to: r([b[0], b[1] + up, b[2]]), r: r(rad), ...(r1 !== undefined && { r1: r(r1) }), seg, ...look, ...(lod !== undefined && { lod }) });

  // 機身連引擎罩
  const F = fuselage(P); const cowl = curve(P.cowl.rows.map((q) => [q[0], (q[1] + q[2]) / 2])); const body = (z, y) => (z < P.front ? Math.sqrt(Math.max(0, cowl(z) ** 2 - y * y)) : F.halfAt(z, y)); const zs = range(P.cowl.z0, P.tail, 220);
  layers(body, zs, [-0.65, -0.55, -0.28], 8, GRAY); layers(body, zs, [-0.28, 0, 0.3, 0.52, 0.66, 0.76], 9, GREEN);
  tube([0, 0, P.cowl.z0 - 0.006], [0, 0, P.cowl.z0 + 0.1], P.cowl.inlet, METAL, 16); { const z = P.spinner; tube([0, 0, z.at(-1)[0]], [0, 0, z[5][0]], z.at(-1)[1], METAL, 12, z[5][1]); tube([0, 0, z[5][0]], [0, 0, z[0][0]], z[5][1], METAL, 12, 0.01); }
  { const { at: c, r: R, blades } = P.prop; for (let i = 0; i < blades; i++) { const a = (i * 2 * Math.PI) / blades + 0.35; const bar = (d0, d1, w, t) => out.push({ shape: 'box', at: r([-Math.sin(a) * d0, up + Math.cos(a) * d0, c[2]]), size: r([w, d1 - d0, t]), roll: r(a), ...METAL }); bar(0.2, R * 0.55, 0.2, 0.07); bar(R * 0.55, R * 0.9, 0.2, 0.035); bar(R * 0.9, R, 0.12, 0.03); } }
  // 座艙罩：玻璃一層一層，外面加框
  const C = P.canopy; const [T, H, S] = [C.top, C.half, C.sill].map(curve); const dome = (k) => (z, y) => { if (z < C.front || z > C.end || y < S(z) - 0.12) return 0; const t = Math.max(0, (y - S(z)) / Math.max(0.02, T(z) - S(z))); return t >= 1 ? 0 : (H(z) + k) * Math.sqrt(1 - t * t); }; const cz = range(C.front, C.end, 160);
  layers(dome(0), cz, [0.64, 0.88, 1.04, 1.115], 7, GLASS); for (const z of [C.arch, C.slide, ...C.aft.map((q) => q.at.at(-1))]) { const arc = range(-Math.PI / 2, Math.PI / 2, 6).map((a) => [Math.sin(a) * (H(z) + 0.008), S(z) + Math.cos(a) * (T(z) - S(z) + 0.008), z]); for (let i = 0; i + 1 < arc.length; i++) tube(arc[i], arc[i + 1], 0.018, GREEN, 4, undefined, 0); }
  // 主翼、平尾：展向 × 弦向的小塊，頂面每一角照翼剖面，底面取那一塊最低的地方
  const slab = (W, ss, cs, look) => { for (const k of [1, -1]) for (let i = 0; i + 1 < ss.length; i++) for (let j = 0; j + 1 < cs.length; j++) { const q = [[ss[i], cs[j]], [ss[i + 1], cs[j]], [ss[i + 1], cs[j + 1]], [ss[i], cs[j + 1]]]; const top = q.map(([s, c]) => W.point(s, c, true)); const y0 = Math.min(...q.map(([s, c]) => W.point(s, c, false)[1])); out.push({ shape: 'prism', y0: Y(y0), pts: r(top.map((p) => [p[0] * k, p[2]])), tops: r(top.map((p) => Math.max(p[1], y0 + 0.004) + up)), ...look }); } };
  // 折起來的外翼：每一站的翼剖面繞折線轉上去，一層一層疊；原本朝下的那一面轉到外側，日之丸貼在那一面
  function upright(W, ss) {
    const f = P.wing.fold; const pin = W.point(f.x, 0.35, true)[1]; const [c, s] = [Math.cos(f.max), Math.sin(f.max)]; const turn = ([x, y, z], k) => [k * (f.x + (x - f.x) * c - (y - pin) * s), pin + (x - f.x) * s + (y - pin) * c, z];
    const stack = (sts, ring, look) => { for (const k of [1, -1]) { const at = sts.map((q) => ring(q).map((p) => turn(p, k))); const ys = at.map((l) => l.reduce((a, p) => a + p[1], 0) / l.length); for (let i = 0; i + 1 < at.length; i++) out.push({ shape: 'prism', y0: Y(ys[i]), y1: Y(ys[i + 1]), pts: r(at[i].map((p) => [p[0], p[2]])), top: r(at[i + 1].map((p) => [p[0], p[2]])), ...look }); } };
    const cs = [0, 0.08, 0.4, 1]; stack(ss, (q) => [...cs.map((t) => W.point(q, t, true)), ...cs.slice(1, -1).reverse().map((t) => W.point(q, t, false))], GREEN);
    { const [z0, z1] = [0.12, 0.62].map((t) => W.point(f.x, t, true)[2]); for (const k of [1, -1]) tube([k * f.x, pin, z0], [k * f.x, pin, z1], 0.07, METAL, 8); } // 折線的鉸鏈
    const { at: [z0, s0], r: R } = P.livery.wing.mark; const low = (x, z, d) => { const p = W.point(x, W.frac(x, z), false); return [p[0], p[1] + d, z]; }; stack(range(-1, 1, 8).map((t) => s0 + R * Math.sin((t * Math.PI) / 2)), (x) => { const h = Math.max(0.01, Math.sqrt(Math.max(0, R * R - (x - s0) ** 2))); const zs2 = [-1, -0.33, 0.33, 1].map((t) => z0 + t * h); return [...zs2.map((z) => low(x, z, -0.014)), ...zs2.slice().reverse().map((z) => low(x, z, 0.02))]; }, RED);
  }
  const W = wing(P); const w = P.wing; const OUT = [w.fold.x, 4.3, 5.1, 5.8, 6.4, 6.85, 7.12, w.span - 0.01]; slab(W, [0.3, 2.4, ...(folded ? [w.fold.x] : OUT)], [0, 0.08, 0.4, 1], GREEN);
  if (folded) upright(W, OUT); const B = stab(P); slab(B, [0, 1.2, 1.9, 2.35, P.stab.span - 0.01], [0, 0.3, 1], GREEN);
  // 日之丸：順著翼面切成幾條貼上去，整片平的會被翼面的弧度吃掉
  if (!folded) { const { at: [z0, s0], r: R } = P.livery.wing.mark; const zs2 = range(-1, 1, 6).map((t) => R * Math.sin((t * Math.PI) / 2)); const top = (x, z) => W.point(x, W.frac(x, z), true)[1]; for (const k of [-1, 1]) for (let i = 0; i + 1 < zs2.length; i++) { const row = (d) => { const h = Math.max(0.01, Math.sqrt(Math.max(0, R * R - d * d))); return [-1, -0.33, 0.33, 1].map((t) => [s0 + t * h, z0 + d]); }; const q = [...row(zs2[i]), ...row(zs2[i + 1]).reverse()]; out.push({ shape: 'prism', y0: Y(Math.min(...q.map(([x, z]) => top(x, z))) - 0.02), pts: r(q.map(([x, z]) => [x * k, z])), tops: r(q.map(([x, z]) => top(x, z) + 0.012 + up)), ...RED }); } }
  // 垂尾：一層一層的翼剖面
  { const V = fin(P); const f = P.fin; const ring = (y) => { const cs = [0, 0.15, 0.5, 1]; return [...cs.map((c) => V.point(y, c, true)), ...cs.slice(1, -1).reverse().map((c) => V.point(y, c, false))].map((p) => [p[0], p[2]]); }; const ys = [f.le[0][0], 0.9, 1.3, 1.65, 1.92, f.top - 0.02]; for (let i = 0; i + 1 < ys.length; i++) out.push({ shape: 'prism', y0: Y(ys[i]), y1: Y(ys[i + 1]), pts: r(ring(ys[i])), top: r(ring(ys[i + 1])), ...GREEN }); }
  // 浮筒與支柱
  const f = P.floats; const col = (i) => curve(f.rows.filter((_, k) => k !== f.step + 1).map((q) => [q[0], q[i]])); const [K, N, Hf, D] = [1, 2, 3, 4].map(col); const hull = (z, y) => { const [a, b, h, d] = [K(z), N(z), Hf(z), D(z)]; if (y < a || y > d) return 0; if (y < b) return (h * (y - a)) / (b - a); const m = mix(b, d, 0.5); return y < m ? h : h * Math.sqrt(1 - ((y - m) / (d - m)) ** 2); }; const fz = range(f.rows[0][0], f.rows.at(-1)[0], 200);
  for (const x of [-f.x, f.x]) { layers(hull, fz, [-2.54, -2.36, -2.14], 7, GRAY, x); layers(hull, fz, [-2.14, -1.88, -1.66, -1.52], 7, GREEN, x); const k = Math.sign(x); const low = (px, z) => W.point(px, W.frac(px, z), false)[1] + 0.04; const inner = (z) => [x - k * f.struts.foot, mix(N(z), D(z), 0.72), z]; const [a, b] = [f.struts.fore, f.struts.aft].map(([p, q]) => [[x, D(p) - 0.04, p], [x, low(f.x, q), q], [k * f.struts.belly, low(f.struts.belly, q), q], inner(p)]); for (const [s, t, rad, lod] of [[a[0], a[1], 0.05], [b[0], b[1], 0.05], [a[3], a[2], 0.04, 0], [b[3], b[2], 0.04, 0]]) tube(s, t, rad, GRAY, 5, undefined, lod); }
  { const { foot, tip } = P.mast; tube(foot, tip, 0.03, GREEN, 5, 0.012, 0); }
  return { schema: 1, type: 'ship', shapes: out, note: '自動產生，不要手改：node tools/models/patches/e13a/deck.mjs。停放在船上的零式水上偵察機，和會飛的那一架（models/air/e13a）同一份參數 tools/models/patches/e13a/plan.mjs。原點＝浮筒底，機首朝 −z' };
}
export const text = (p) => `{\n "schema": ${p.schema},\n "type": ${JSON.stringify(p.type)},\n "note": ${JSON.stringify(p.note)},\n "shapes": [\n${p.shapes.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`;
export const FILE = path.resolve(import.meta.dirname, '../../../../packs/pacific/models/parts/jp-e13a/params.json');
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) { fs.writeFileSync(FILE, text(deck(PLAN))); console.log(`寫好 ${path.relative(process.cwd(), FILE)}`); }
