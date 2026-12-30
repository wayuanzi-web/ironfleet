// 參數補齊：某型的 plan 只寫自己量到的尺寸，其餘照零戰五二型的比例補。每一格都可以在 plan 裡寫死，寫了就照寫的。
import { clamp, curve, mix, range, table } from './kit.mjs';

const near = (v) => Math.round(v * 1000) / 1000;
const inner = (a, b, n) => range(a, b, n + 1).slice(1, -1).map(near); // a 和 b 中間平均放 n 個，不含兩端
// 前後緣可以寫 [中線上的 z, 每公尺往後多少]（直線），或一張表 [[展向, z]…]（橢圓翼、折線翼）
export const edgeOf = (k) => (Array.isArray(k[0]) ? curve(k) : (s) => k[0] + k[1] * s);
// 零戰的恆速槳：[離軸心, 弦長, 厚度比, 角度]，半徑 1.525；別的槳照半徑放大
const BLADE = [[0.14, 0.09, 0.95, 62], [0.24, 0.095, 0.9, 60], [0.31, 0.125, 0.55, 57], [0.4, 0.172, 0.3, 53], [0.55, 0.212, 0.17, 47], [0.72, 0.224, 0.13, 41], [0.9, 0.22, 0.105, 36], [1.08, 0.205, 0.09, 32], [1.24, 0.184, 0.08, 29], [1.36, 0.158, 0.072, 27], [1.44, 0.126, 0.07, 26], [1.49, 0.09, 0.07, 25.5], [1.515, 0.052, 0.07, 25], [1.525, 0.014, 0.07, 25]];
const need = (P) => { const miss = ['id', 'nose', 'tail', 'cuts', 'top', 'bottom', 'half', 'wide', 'canopy', 'cockpit', 'cowl', 'prop', 'stubs', 'wing', 'stab', 'fin', 'gear', 'tailWheel', 'livery'].filter((k) => P[k] === undefined); if (miss.length) throw new Error(`飛機參數 ${P.id || ''} 少了：${miss.join('、')}（每一格的意思寫在 docs/howto/models/plane-kit.md）`); };

export function fill(plan) {
  need(plan); const P = { slots: [], guns: {}, hook: null, ink: {}, ...plan }; const [B, H, Tp] = [P.bottom, P.half, P.top].map(curve); P.front ??= near(P.cuts.nose + 0.05); P.round ??= { top: [2.05, 1.5, P.canopy.end + 2, 1.6], bottom: [2.25, 2, P.canopy.end, 3] }; P.stubZ ??= near(P.front - 0.125); P.far = { lods: [12000, 4500, 2400], piece: 0.26, ...P.far };
  const c = { front: P.canopy.front, ...P.canopy }; const mid = (P.cockpit.z0 + P.cockpit.z1) / 2; const HC = curve(c.half);
  // 座艙：at 是整組座艙相對零戰搬了多少；rings、deck、outer 是搬過以後的座標
  { const q = { at: [0, 0, 0], sight: 'reflector', half: near(Math.min(0.352, HC(c.arch + 0.1) + 0.007)), ...P.cockpit }; const [, dy, dz] = q.at; q.back ??= 0.36 + dz; q.floor ??= -0.33 + dy; q.walls ??= [near(q.z0 - 0.09), near(q.z1 + 0.18)]; const end = q.z1 - dz; q.rings ??= [-0.62, -0.38, -0.14, 0.1, near(q.back - dz)]; const last = q.rings.at(-1); q.deck ??= inner(last, end, Math.max(1, Math.round((end - last) / 0.2) - 1)); q.outer ??= [-0.38, 0.1, ...inner(0.1, end, Math.max(1, Math.round((end - 0.1) / 0.4) - 1))]; P.cockpit = q; void mid; }
  // 機身切成幾段：開口的兩端一定要有，中間每 0.2 公尺一段，尾端每 5 公分一段
  if (!P.stations) { const must = [P.front, P.front + 0.075, P.cockpit.z0, P.cockpit.z1, P.tail].map(near); const want = [...range(P.front + 0.2, P.tail - 0.4, Math.round((P.tail - P.front - 0.6) / 0.17)), ...range(P.tail - 0.35, P.tail - 0.02, 7), ...[P.top, P.bottom].flat().map((r) => r[0]).filter((z) => z > P.tail - 0.6)].map(near); const out = [...must]; for (const z of want) if (z > P.front && z < P.tail && out.every((o) => Math.abs(o - z) > (z > P.tail - 0.4 ? 0.012 : 0.07))) out.push(z); P.stations = out.sort((a, b) => a - b); }
  // 座艙罩：風擋、會滑的一段、後面固定的幾段（aft 可以只寫 [[前, 後]…]）
  c.screen ??= inner(c.front + 0.012, c.arch, 4); const slide0 = c.arch + 0.012; c.hood ??= { at: inner(slide0, c.slide + 0.02, 5), hoops: inner(slide0, c.slide, 2) }; c.aft = (c.aft || [[c.slide, c.end - 0.18]]).map((q) => (Array.isArray(q) ? { at: range(q[0], q[1], Math.max(3, Math.round((q[1] - q[0]) / 0.1))).map(near), hoops: inner(q[0], q[1], Math.max(0, Math.round((q[1] - q[0]) / 0.33) - 1)) } : q)); const tailEnd = c.aft.length ? c.aft.at(-1).at.at(-1) : c.slide; c.cone ??= [near(tailEnd - 0.015), ...inner(tailEnd, c.end, 3)]; c.travel ??= near(Math.min(0.6, c.slide - c.arch - 0.05)); P.canopy = c;
  // 引擎罩：各圈的位置照零戰的比例；inner 是內襯、lip 是唇口捲進去的邊
  { const q = { ...P.cowl }; q.flapFrom ??= near(q.z1 - 0.17); q.flapMid ??= near(mix(q.flapFrom, q.z1, 0.55)); const L = (q.flapFrom - q.z0) / 0.815; const bot = curve(q.rows.map((r) => [r[0], r[2]])); const end = bot(q.z1) - 0.034; const I = q.inlet; q.at ??= [0, 0.015, 0.035, 0.075, 0.135, 0.215, 0.315, 0.395, 0.515, 0.655].map((v) => near(q.z0 + v * L)); q.grooveTo ??= P.guns.nose ? near(q.z0 + 0.405 * L) : -Infinity; q.inner ??= [[0.015, 0.02], [0.045, 0.07], [0.115, 0.4], [0.265, 0.78], [0.515, 0.93], [0.815, 0.985], [0.965, 1]].map(([z, k]) => [near(q.z0 + z * L), near(I + (end - I) * k)]); q.lip ??= [[q.z0 - 0.005, I + 0.022], [q.z0 - 0.006, I + 0.012], [q.z0 + 0.003, I + 0.003]]; q.flaps ??= [1.1, 0.83, 0.56, 0.29, 0.02, -0.25, -0.52, -0.79, -1.06]; P.cowl = q; P.engine = { z: near(q.z0 - 0.045), k: near(Math.max(...q.rows.map((r) => r[2])) / 0.592), cyl: 9, rows: 1, ...P.engine }; }
  if (P.scoop) { const q = { ...P.scoop }; const L = q.z1 - q.z0; q.fade ??= near(q.z0 + 0.41 * L); q.at ??= [0.22, 0.41, 0.56, 0.7, 0.85].map((k) => near(q.z0 + k * L)); P.scoop = q; } P.under ??= near(-0.5 * Math.PI * 0.5 * (H(P.front + 0.2) - B(P.front + 0.2)));
  { const q = { ink: 'brown', ...P.prop }; const k = q.r / 1.525; q.blade ??= BLADE.map(([r, ch, t, a]) => [r * k, ch * k, t, a]); q.chord ??= Math.max(...q.blade.map((r) => r[1])); P.prop = q; }
  P.wing = wingOf(P, H); const w = P.wing; const [le, te] = [edgeOf(w.le), edgeOf(w.te)];
  { const q = { max: 0.35, dihedral: 0, ...P.stab }; const e = q.elev; q.at ??= inner(e[0] + 0.03, e[1], 6); q.tipAt ??= inner(e[1], q.span, 4).concat(near(q.span - 0.012)); P.stab = q; }
  { const q = { max: 0.4, ...P.fin }; const hy = q.horn[0]; q.y0 ??= q.le[0][0]; q.thickY ??= [q.y0 + 0.04, q.top - q.y0 - 0.1]; q.at ??= inner(q.y0, hy, 8); q.tipAt ??= [0.27, 0.5, 0.68, 0.83].map((k) => near(mix(hy, q.top, k))); q.rudAt ??= inner(q.foot, hy, 7); q.rudTip ??= [0.27, 0.51, 0.69, 0.8, 0.91, 0.96, 0.99].map((k) => near(mix(hy, q.top, k))); P.fin = q; }
  { const q = { kind: 'in', sleeve: 0.55, ...P.gear }; if (!['in', 'fixed'].includes(q.kind)) throw new Error(`起落架只會往內收（in）和固定（fixed），不會 ${q.kind}`); if (q.kind === 'in') q.lid ??= [-0.26, -0.14, -0.03].map((d) => near(q.well[0] + d)); P.gear = q; }
  if (P.tank) P.tank = { r: 0.275, ...P.tank, seams: P.tank.seams || [0.2, 0.46, 0.73].map((k) => near(k * P.tank.long)) };
  P.pitot ??= near(w.span * 0.8); P.lights = { tip: near(w.span - 0.14), tail: [0, near((B(P.tail) + Tp(P.tail)) / 2), near(P.tail - 0.031)], ...P.lights }; if (P.mast) P.mast = { wire: [0, near(P.fin.top - 0.066), near(P.fin.le.at(-1)[0] >= P.fin.top - 0.07 ? curve(P.fin.le)(P.fin.top - 0.066) + 0.05 : P.fin.hinge - 0.15)], ...P.mast };
  // 斷面：翼樑、減重孔、管線的位置，沒寫就照弦長排
  const [s0, s1] = [w.spar.front, w.spar.rear].map(table); P.breaks ??= [P.cuts.wing, ...(P.cuts.outer ? [P.cuts.outer] : [])].map((x) => { const [a, L] = [le(x), te(x) - le(x)]; const z = (k) => near(a + k * L); const keep = (list) => list.filter(([k]) => w.flap === undefined || k < 0.95); return { x, spars: [near(s0(x)), near(s1(x))], holes: keep([[0.167, 0.05], [0.4, 0.075], [0.5, 0.07], [0.72, 0.04], [0.8, 0.028]]).map(([k, r]) => [z(k), near((r * L) / 2.4)]), pipes: [0.226, 0.55, 0.571].map(z) }; });
  if (P.cuts.outer && P.breaks.length < 2) throw new Error('切七塊（cuts.outer）要有兩個斷面：breaks 補第二個，或整格不寫由樣板算');
  P.livery = dress(P, le, te); return P;
}

// 主翼：分段、機腹那一片、襟翼與副翼的弦長
function wingOf(P, H) {
  const q = { mount: 'low', fillet: 0.17, ext: [0.06, 0.18], twist: [2, -0.5], camber: 0.02, thick: [0.14, 0.09], y0: 0, dihedral: 0, ailMax: 0.38, ...P.wing }; const [le, te] = [edgeOf(q.le), edgeOf(q.te)]; q.in ??= near(H((le(0.5) + te(0.5)) / 2) * 0.9); q.from ??= near(q.in + 0.33); q.under ??= near((q.rise ? q.rise[0][1] : q.y0) + 0.08); const [a0, a1] = q.ail; if (q.from <= q.in + 0.05) throw new Error('wing.from 要比機身半寬 wing.in 大至少 5 公分');
  q.belly ??= [0, 0.191, 0.383, 0.574, 0.745, 0.872, 0.957].map((k) => near(k * q.in)).concat([0.03, 0.12, 0.24, 0.39, 0.61, 0.82, 1].map((k) => near(mix(q.in, q.from, k)))); const spar = { front: 0.29, rear: 0.61, ...q.spar }; const frac = (k) => (Array.isArray(k) ? k : range(q.from, q.span * 0.95, 8).map((x) => [near(x), near(mix(le(x), te(x), k))])); q.spar = { front: frac(spar.front), rear: frac(spar.rear) };
  q.depth ??= [[a0, near((te(a0) - le(a0)) * 0.18)], [a1, near((te(a1) - le(a1)) * 0.2)]]; if (Array.isArray(q.depth)) q.depth = table(q.depth);
  if (q.flap) { const f = { kind: 'split', max: 1.05, ...q.flap }; if (!['split', 'plain'].includes(f.kind)) throw new Error(`襟翼只有分裂式（split）與整片式（plain），沒有 ${f.kind}`); f.depth ??= f.at.map((x) => near((te(Math.max(x, q.in)) - le(Math.max(x, q.in))) * 0.2)); if (f.at[1] > a0 - 0.03) throw new Error('襟翼的外端要在副翼裡面 3 公分以上'); if (f.kind === 'plain' && f.at[0] < q.from) throw new Error('整片式襟翼要從 wing.from 外面開始'); q.flap = f; }
  if (!q.spans) { const seg = (a, b, open) => ({ at: range(a, b, Math.max(2, Math.round((b - a) / 0.36))).map(near), ...(open && { open }) }); const L = []; let at = q.from; if (q.flap?.kind === 'plain') { if (q.flap.at[0] > at + 0.01) L.push(seg(at, q.flap.at[0])); L.push(seg(...q.flap.at, 'flap')); at = q.flap.at[1]; } L.push(seg(at, a0), seg(a0, a1, 'ail')); const s = q.span; L.push({ at: [a1, ...[0.35, 0.6, 0.78, 0.89, 0.96, 1].map((k) => near(mix(a1, s, k)))] }); q.spans = L; }
  if (q.fold) { q.fold = { max: 1.5, ...q.fold }; const { x } = q.fold; for (const [n, r] of [['副翼', q.ail], ...(q.flap?.kind === 'plain' ? [['襟翼', q.flap.at]] : []), ...(q.brake ? [['減速板', q.brake.x]] : [])]) if (x > r[0] + 1e-6 && x < r[1] - 1e-6) throw new Error(`折線 x＝${x} 落在${n}（${r.join('～')}）中間；折線要在它的外面或裡面`); if (q.flap?.kind === 'split' && x < q.flap.at[1]) throw new Error('折線要在分裂式襟翼外面'); if (P.cuts.outer) throw new Error('折翼（wing.fold）和切七塊（cuts.outer）不能同時用：折線以外已經是單獨的關節；切七塊是給不折翼的多引擎機'); }
  if (q.brake) q.brake = { back: 0.55, drop: 0.16, chord: 0.2, ...q.brake }; return q;
}

// 塗裝：預設是一種漆色、沒有標誌；接縫與鉚釘照翼肋、隔框的間距排
function dress(P, le, te) {
  const l = P.livery; const w = P.wing; const s = P.stab; const f = P.fin; const out = { top: 'green', bottom: 'grey', cowl: 'black', edge: [[P.front, -0.25], [P.tail, 0]], ...l }; const ribs = (a, b, gap, own = 2) => range(a, b, Math.max(2, Math.round((b - a) / gap))).map((x, i) => [near(x), i % own ? 0 : 1, 0]); void le; void te;
  const W = { ribs: ribs(w.from + 0.15, w.ail[1] + 0.01, 0.4), lines: [near(w.in + 0.08), near(w.span - 0.4)], cloth: true, ...l.wing }; W.light ??= W.ribs.slice(1).map(([x], i) => near((x + W.ribs[i][0]) / 2)); out.wing = W;
  out.stab = { ribs: ribs(s.elev[0] + 0.23, s.elev[1] - 0.3, 0.36), cloth: true, ...l.stab }; out.fin = { ribs: ribs(f.y0 + 0.16, f.horn[0], 0.24), cloth: true, ...l.fin };
  const F = { long: [near(P.front + 0.045), near(P.tail - 0.62), near(P.tail - 2.1)], stringers: [[-0.84], [-0.6], [-0.36, 1], [-0.12], [0.12], [0.34], [0.56, 1], [0.78]], ...l.fus }; F.frames ??= ribs(P.front + 0.045, P.tail - 0.36, 0.42, 1).map(([z], i) => [z, i % 4 === 3 ? 0 : 1]); out.fus = F;
  const c = P.cowl; out.cowling = { from: near(c.z0 + 0.025), ring: near(c.z0 + 0.155), split: [0.02, -0.62, 0.72], clips: [0.265, 0.495, 0.715].map((v) => near(c.z0 + (v * (c.flapFrom - c.z0)) / 0.815)), ...l.cowling };
  const mid = clamp(w.from + 0.7, 0, w.span); out.wear = { walk: [near(le(1) + 0.34), near(te(1) + 0.08), near(mid)], ...l.wear }; return out;
}
