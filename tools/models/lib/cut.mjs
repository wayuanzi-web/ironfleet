// 切開並封口：飛機切塊、船身切段。切口照平面收邊、串成圈、補面；法線、座標、顏色照比例內插。
import { ShapeUtils, Vector2 } from 'three';
import { apply } from './doc.mjs';
const AX = { x: 0, y: 1, z: 2 };
// 一片網格攤成頂點清單：{ a: {語意: [每個頂點的值]}, tri: [三個一組] }，座標轉到 LOD0 的座標系
export function flatten(prim, m) {
  const ix = prim.getIndices(); const n = prim.getAttribute('POSITION').getCount(); const v = {}; const names = prim.listSemantics();
  for (const s of names) { const A = prim.getAttribute(s); v[s] = Array.from({ length: n }, (_, i) => { const e = A.getElement(i, []).slice(0, A.getElementSize()); if (s === 'POSITION') return apply(m, e); if (s === 'NORMAL') { const o = apply(m, [0, 0, 0]); const q = apply(m, e).map((x, k) => x - o[k]); const l = Math.hypot(...q) || 1; return q.map((x) => x / l); } return e; }); }
  const tris = []; const c = ix ? ix.getCount() : n; for (let i = 0; i < c; i += 3) tris.push([0, 1, 2].map((k) => { const j = ix ? ix.getScalar(i + k) : i + k; return Object.fromEntries(names.map((s) => [s, v[s][j]])); })); return tris;
}
const mix = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k].map((x, i) => x + (b[k][i] - x) * t)]));
// 留下 axis 的 min～max 之間；回傳 { tris, edges: {min: 線段, max: 線段} }
export function slab(tris, axis, min, max) {
  const k = AX[axis]; const edges = { min: [], max: [] }; let cur = tris;
  for (const [side, at, sign] of [['min', min, 1], ['max', max, -1]]) {
    if (at === undefined || at === null) continue; const next = [];
    for (const t of cur) {
      const d = t.map((p) => sign * (p.POSITION[k] - at)); if (d.every((x) => x >= 0)) { next.push(t); continue; } if (d.every((x) => x <= 0)) continue; const poly = []; const on = [];
      for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (d[i] >= 0) { poly.push(t[i]); if (d[i] === 0) on.push(t[i]); } if ((d[i] > 0 && d[j] < 0) || (d[i] < 0 && d[j] > 0)) { const [p, q, dp, dq] = d[i] > 0 ? [t[i], t[j], d[i], d[j]] : [t[j], t[i], d[j], d[i]]; const x = mix(p, q, dp / (dp - dq)); x.POSITION[k] = at; poly.push(x); on.push(x); } }
      for (let i = 1; i + 1 < poly.length; i++) next.push([poly[0], poly[i], poly[i + 1]]); if (on.length === 2) edges[side].push([on[0].POSITION, on[1].POSITION]);
    }
    cur = next;
  }
  return { tris: cur, edges };
}
// 線段串成圈 → 補面。回傳 { p: 湯, open: 沒接成圈的線段數 }
export function cap(segs, axis, side) {
  const k = AX[axis]; const [u, v] = [(k + 1) % 3, (k + 2) % 3]; const W = 2e-3; const JOIN = 0.02; const next = new Map(); const pt = new Map(); const grid = new Map(); let no = 0;
  // 同一點算兩次會差一點點：2 公釐內當成同一點
  const id = (p) => { const [a, b] = [Math.floor(p[u] / W), Math.floor(p[v] / W)]; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of grid.get(`${a + i},${b + j}`) || []) if (Math.hypot(pt.get(q)[u] - p[u], pt.get(q)[v] - p[v]) <= W) return q; const n = no++; pt.set(n, p); next.set(n, []); (grid.get(`${a},${b}`) || grid.set(`${a},${b}`, []).get(`${a},${b}`)).push(n); return n; };
  for (const [a, b] of segs) { const x = id(a); const y = id(b); if (x === y) continue; next.get(x).push(y); next.get(y).push(x); }
  const loops = []; const chains = []; const drop = (a, b) => { const l = next.get(a); l.splice(l.indexOf(b), 1); }; const run = (s) => { const c = [s]; let at = s; while (next.get(at).length) { const n = next.get(at)[0]; drop(at, n); drop(n, at); if (n === s) return loops.push(c); c.push(n); at = n; } return c.length > 1 && chains.push(c); };
  for (const s of next.keys()) if (next.get(s).length % 2) run(s); for (const s of next.keys()) while (next.get(s).length) run(s);
  // 沒接成圈的：兩個端點 2 公分內就接起來
  const gap = (a, b) => Math.hypot(pt.get(a)[u] - pt.get(b)[u], pt.get(a)[v] - pt.get(b)[v]); let open = 0;
  while (chains.length) { const c = chains.pop(); let best = [gap(c[0], c.at(-1)), -1, 0]; chains.forEach((o, i) => { for (const f of [0, 1]) { const g = gap(c.at(-1), f ? o.at(-1) : o[0]); if (g < best[0]) best = [g, i, f]; } }); if (best[0] > JOIN) { open++; continue; } if (best[1] < 0) loops.push(c); else { const [o] = chains.splice(best[1], 1); chains.push([...c, ...(best[2] ? o.reverse() : o)]); } }
  const two = loops.filter((l) => l.length > 2).map((l) => l.map((q) => new Vector2(pt.get(q)[u], pt.get(q)[v]))).map((l) => ({ l, a: ShapeUtils.area(l) })).filter((x) => Math.abs(x.a) > 1e-5).sort((x, y) => Math.abs(y.a) - Math.abs(x.a)); const inside = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i].y > p.y !== l[j].y > p.y && p.x < ((l[j].x - l[i].x) * (p.y - l[i].y)) / (l[j].y - l[i].y) + l[i].x) c = !c; return c; };
  const outer = []; for (const x of two) { const host = outer.filter((o) => inside(x.l[0], o.l)); const deep = host.length; const h = host.at(-1); if (deep % 2 && !h.hole) { h.holes.push(x.a > 0 ? x.l.slice().reverse() : x.l); outer.push({ ...x, hole: true, holes: [] }); } else outer.push({ ...x, l: x.a > 0 ? x.l : x.l.slice().reverse(), holes: [] }); }
  const p = []; const at = segs[0]?.[0][k]; for (const o of outer.filter((x) => !x.hole)) { const all = [...o.l, ...o.holes.flat()]; for (const f of ShapeUtils.triangulateShape(o.l, o.holes)) for (const i of side === 'max' ? f : [f[0], f[2], f[1]]) { const q = [0, 0, 0]; q[k] = at; q[u] = all[i].x; q[v] = all[i].y; p.push(...q); } }
  return { p, open };
}
