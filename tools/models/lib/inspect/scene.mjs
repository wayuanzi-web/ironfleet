// 把出貨的模型檔攤成檢查要用的樣子：每個三角形在全船（全機）的位置、屬於哪個節點、跟著哪個轉軸走。小砲與細節零件照擺放表一座一座攤開。
import { apply, bbox, find, nodes, roots, triangles } from '../doc.mjs';
import { mountsOf, placesOf } from '../mounts.mjs';
import { contacts, crosses, lumpIds, Sets, Tree, triGap } from './touch.mjs';
export const moves = (n) => { const x = n.getExtras(); return Boolean(x.axis && Number.isFinite(x.min)); };
/** 轉盤（附加資料 blur）：轉快了才畫，和槳葉不會同時在，外形、懸空、側影都不算它 */
export const spun = (n) => n.getExtras().blur !== undefined;
export function placeMatrix([, at, yaw, s]) { const [c, n] = [Math.cos(yaw) * s, Math.sin(yaw) * s]; return [c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, ...at, 1]; }
// 回傳 { p 座標, own 每個三角形屬於第幾組, groups: [{ name, chain: 帶著它動的轉軸（近的在前）, piece, place }] }
export function flatten(doc, root = 'LOD0') {
  const R = roots(doc).find((n) => n.getName() === root); if (!R) return null; const bits = []; const own = []; const groups = []; const add = (g, t) => { const i = groups.push({ ...g, tris: t.length / 9 }) - 1; bits.push(t); for (let k = 0; k < t.length / 9; k++) own.push(i); };
  const go = (n, chain, piece) => { if (spun(n)) return; const c = moves(n) ? [n.getName(), ...chain] : chain; const x = piece || Boolean(n.getExtras().piece); const t = triangles(n, { deep: false }); if (t.length) add({ name: n.getName(), chain: c, piece: x, place: null }, t); for (const k of n.listChildren()) go(k, c, x); }; go(R, [], false);
  const ids = mountsOf(R.getExtras()).map((m) => m.id); const proto = new Map(); for (const [i, q] of placesOf(R.getExtras()).entries()) { const n = find(doc, `part_${q[0]}`); if (!n) continue; const t = proto.get(q[0]) || proto.set(q[0], triangles(n)).get(q[0]); const m = placeMatrix(q); const w = new Array(t.length); for (let k = 0; k < t.length; k += 3) [w[k], w[k + 1], w[k + 2]] = apply(m, [t[k], t[k + 1], t[k + 2]]); add({ name: ids[i] || `${q[0]}#${i - ids.length + 1}`, chain: [], piece: false, place: q[0] }, w); }
  const p = new Float64Array(own.length * 9); let at = 0; for (const b of bits) { p.set(b, at); at += b.length; } return { p, own: Int32Array.from(own), groups, root: R, doc };
}
export function pick(S, keep) { const ts = []; for (let t = 0; t < S.own.length; t++) if (keep(S.groups[S.own[t]])) ts.push(t); const p = new Float64Array(ts.length * 9); ts.forEach((t, i) => p.set(S.p.subarray(t * 9, t * 9 + 9), i * 9)); return { ...S, p, own: Int32Array.from(ts, (t) => S.own[t]) }; }
// 塊與接觸。main＝總面積最大的那一群
export function graph(S, tol, { quick = true } = {}) {
  const lump = lumpIds(S.p, { group: (t) => S.own[t] }); const N = lump.reduce((m, x) => Math.max(m, x), -1) + 1; const tree = new Tree(S.p); const links = contacts(S.p, lump, tol, { tree, quick }); const area = new Float64Array(N); const of = new Int32Array(N); const p = S.p;
  for (let t = 0; t < lump.length; t++) { const i = t * 9; const [ux, uy, uz, vx, vy, vz] = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2], p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]; area[lump[t]] += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; of[lump[t]] = S.own[t]; } return { S, lump, N, tree, links, area, of, tol };
}
// 連起來以後分成幾群；回傳每一塊屬於哪一群，和主體是哪一群
export function join(G, links, alive = () => true) { const U = new Sets(G.N); for (const [a, b] of links) if (alive(a) && alive(b)) U.join(a, b); const sum = new Map(); for (let l = 0; l < G.N; l++) if (alive(l)) sum.set(U.top(l), (sum.get(U.top(l)) || 0) + G.area[l]); let main = -1; for (const [k, v] of sum) if (main < 0 || v > sum.get(main)) main = k; return { top: (l) => U.top(l), main }; }
const soup = (G, set) => { const ts = []; for (let t = 0; t < G.lump.length; t++) if (set.has(G.lump[t])) ts.push(t); const p = new Float64Array(ts.length * 9); ts.forEach((t, i) => p.set(G.S.p.subarray(t * 9, t * 9 + 9), i * 9)); return { p, ts }; };
// 一群塊的說明：名字、中心、大小、離主體多遠
export function describe(G, lumps, main, max = 1e3) {
  const set = new Set(lumps); const { p } = soup(G, set); const b = bbox(p); let gap = max; for (let j = 0; j < p.length / 9; j++) gap = Math.min(gap, G.tree.gap(p, j, gap, (t) => !main(G.lump[t]))); const names = [...new Set(lumps.map((l) => G.S.groups[G.of[l]].name))]; return { names, at: b.lo.map((v, k) => (v + b.hi[k]) / 2), size: b.size, tris: p.length / 9, gap };
}
export function islands(G, links = G.links, alive) { const J = join(G, links, alive); const by = new Map(); for (let l = 0; l < G.N; l++) { if (alive && !alive(l)) continue; const k = J.top(l); if (k !== J.main) (by.get(k) || by.set(k, []).get(k)).push(l); } return { list: [...by.values()], onMain: (l) => (!alive || alive(l)) && J.top(l) === J.main }; }
// 轉軸在 v（弧度，滑動的是公尺）時，全船座標要乘的矩陣
export function turn(node, v) {
  const x = node.getExtras(); const m = node.getWorldMatrix(); const o = [m[12], m[13], m[14]]; const mm = x.slide && node.getParentNode() ? node.getParentNode().getWorldMatrix() : m; const a = [0, 1, 2].map((k) => mm[k] * x.axis[0] + mm[4 + k] * x.axis[1] + mm[8 + k] * x.axis[2]); const l = Math.hypot(...a) || 1; if (x.slide) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, a[0] * v, a[1] * v, a[2] * v, 1]; const [i, j, k] = a.map((q) => q / l); const [c, s] = [Math.cos(v), Math.sin(v)]; const d = 1 - c;
  const r = [[c + i * i * d, i * j * d - k * s, i * k * d + j * s], [j * i * d + k * s, c + j * j * d, j * k * d - i * s], [k * i * d - j * s, k * j * d + i * s, c + k * k * d]]; const t = o.map((q, n) => q - (r[n][0] * o[0] + r[n][1] * o[1] + r[n][2] * o[2])); return [r[0][0], r[1][0], r[2][0], 0, r[0][1], r[1][1], r[2][1], 0, r[0][2], r[1][2], r[2][2], 0, ...t, 1];
}
const FULL = 100; export function poses({ min, max, slide }, n = 5) { if (!slide && (min < -FULL || max > FULL)) return Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).slice(1); const out = Array.from({ length: n }, (_, i) => min + ((max - min) * i) / (n - 1)); return out.filter((v, i) => Math.abs(v) > 1e-6 && out.indexOf(v) === i); }
// 一個轉軸掃過整個範圍：left＝該跟著走卻留在原地的，loose＝轉過去會脫開的，clash＝轉過去新撞到的
export function sweep(G, node, base = islands(G)) {
  const name = node.getName(); const mine = (l) => G.S.groups[G.of[l]].chain.includes(name); if (![...Array(G.N).keys()].some(mine)) return null; const floating = new Set(base.list.flat()); const rest = (l) => !mine(l); const { list } = islands(G, G.links, rest); const has = list.filter((g) => !g.some((l) => floating.has(l))); const set = new Set(); for (let l = 0; l < G.N; l++) if (mine(l)) set.add(l); const { p, ts } = soup(G, set); const was = new Set(G.links.filter(([a, b]) => mine(a) !== mine(b)).map(([a, b]) => (mine(a) ? `${a}|${b}` : `${b}|${a}`)));
  const touches = (g) => { const s = new Set(g); return G.links.some(([a, b]) => (s.has(a) && mine(b)) || (s.has(b) && mine(a))); }; const left = has.filter(touches); const inner = G.links.filter(([a, b]) => mine(a) === mine(b)); const loose = []; const clash = new Map(); const q = new Float64Array(p.length);
  for (const v of poses(node.getExtras())) {
    const m = turn(node, v); for (let i = 0; i < p.length; i += 3) { const w = apply(m, [p[i], p[i + 1], p[i + 2]]); q[i] = w[0]; q[i + 1] = w[1]; q[i + 2] = w[2]; } const cross = []; const seen = new Set();
    for (let j = 0; j < ts.length; j++) { const a = G.lump[ts[j]]; const lo = [0, 1, 2].map((k) => Math.min(q[j * 9 + k], q[j * 9 + 3 + k], q[j * 9 + 6 + k])); const hi = [0, 1, 2].map((k) => Math.max(q[j * 9 + k], q[j * 9 + 3 + k], q[j * 9 + 6 + k])); G.tree.near(lo, hi, G.tol, (t) => { const b = G.lump[t]; if (mine(b)) return false; const k = `${a}|${b}`; if (!seen.has(k) && near(q, j, G.S.p, t, G.tol)) { seen.add(k); cross.push([a, b]); } if (!was.has(k)) { const hit = []; if (crosses(q, j * 9, G.S.p, t * 9, hit)) { const c = clash.get(`${G.S.groups[G.of[a]].name}|${G.S.groups[G.of[b]].name}`) || { from: G.S.groups[G.of[a]].name, to: G.S.groups[G.of[b]].name, at: [], v }; c.at.push(...hit.flat()); clash.set(`${c.from}|${c.to}`, c); } } return false; }); }
    const I = islands(G, [...inner, ...cross]); for (const g of I.list) if (!g.some((l) => floating.has(l)) && g.some(mine)) loose.push({ v, ...describe(G, g, () => false, 0) });
  } return { name, left: left.map((g) => describe(G, g, base.onMain, 1)), loose, clash: [...clash.values()].map((c) => { const b = bbox(c.at); return { from: c.from, to: c.to, v: c.v, m: Math.hypot(...b.size), at: b.lo.map((x, k) => (x + b.hi[k]) / 2) }; }) };
}
const near = (p, i, q, j, tol) => triGap(p, i * 9, q, j * 9) <= tol;
