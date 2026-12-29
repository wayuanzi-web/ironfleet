// 近景切段。船身、上層這些不會動的用平面切開；砲塔、砲座、接點整個算在轉軸（位置）所在的那一段。
// 匯入的和自己做的都從 process.mjs 的 finish() 走這裡。說明在 docs/howto/models/import.md「近景分段」。
import { cloneDocument, mergeDocuments } from '@gltf-transform/functions';
import { bbox, extra, find, nodes, primTris, roots, triangles } from './doc.mjs';
import { anchorKind, kindOf } from './names.mjs';
import { mountsOf, placesOf } from './mounts.mjs';
import { cm } from './util.mjs';
const SEG = /^SEG_[A-Z]$/; const kill = (n) => { n.listChildren().forEach(kill); n.dispose(); };
export const segOf = (z, cuts) => { let i = 0; while (i < cuts.length && z >= cuts[i]) i++; return i; };
// 切口兩邊各多留 2 公分：座標壓成整數以後，兩個檔的切口會差約 1 公釐，只換一段時看得到縫；疊一點就蓋住了
export const LAP = 0.02;
// 拿下來會動的一整塊（倒塌分塊、會掉的零件）：照名字找得到，也不能切成兩半
export const piece = (n) => kindOf(n.getName()) === 'chunk' || /^drop_/.test(n.getName());
const moves = (n) => { const x = n.getExtras(); return kindOf(n.getName()) === 'joint' || Boolean(x.axis || x.pivot || x.turret || x.gun); };
// 可以切的：不會動、不是接點、沒有變形目標、不是飛機那種平常不畫的切塊
const cuttable = (n) => !moves(n) && !piece(n) && !anchorKind(n.getName()) && !n.getExtras().piece && !(n.getMesh()?.listPrimitives() || []).some((p) => p.listTargets().length);
// 整塊的算在哪一段：會動的看轉軸，其他的看外框中心（節點自己的位置都是 0）
const homeOf = (n, cuts) => { const b = piece(n) || (n.getMesh() && !moves(n)) ? bbox(triangles(n)) : null; return segOf(b ? (b.lo[2] + b.hi[2]) / 2 : n.getWorldTranslation()[2], cuts); };
export function checkCuts(cuts, box, ref = '') { const bad = cuts.some((z, i) => !Number.isFinite(z) || (i && z <= cuts[i - 1])) || cuts.length > 25; if (bad) throw new Error(`${ref}closeCuts 要由船頭往船尾寫，數字越來越大：${JSON.stringify(cuts)}`); const out = cuts.filter((z) => z <= box.lo[2] || z >= box.hi[2]); if (out.length) throw new Error(`${ref}closeCuts 的 ${out.join('、')} 在船外面，這艘船的前後是 ${cm(box.lo[2])} 到 ${cm(box.hi[2])}`); }
// 一片網格照平面切。跨過切面的三角形切成兩邊，兩邊共用同一條邊；want 是第幾段，不寫就全部留著（只切不分開）。沒有東西就回傳 null
export function slice(doc, prim, m, cuts, want = null) {
  const ix = prim.getIndices(); const P = prim.getAttribute('POSITION'); const n = P.getCount(); const total = ix ? ix.getCount() : n; const zs = []; const v = [0, 0, 0]; for (let i = 0; i < n; i++) { P.getElement(i, v); zs.push(m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]); }
  const made = []; const ends = cuts.map(() => new Map()); // 新頂點：[哪兩個頂點, 中間幾成]
  const at = (j, a, b) => { if (zs[a] > zs[b]) [a, b] = [b, a]; const k = a * 4294967296 + b; let q = ends[j].get(k); if (q === undefined) { q = n + made.length; made.push([a, b, (cuts[j] - zs[a]) / (zs[b] - zs[a])]); zs.push(cuts[j]); ends[j].set(k, q); } return q; };
  const seg = cuts.map(() => []); seg.push([]); let cur = []; for (let i = 0; i + 2 < total; i += 3) cur.push([0, 1, 2].map((k) => (ix ? ix.getScalar(i + k) : i + k)));
  for (const [j, c] of cuts.entries()) { const next = []; const put = (to, l) => { for (let i = 1; i + 1 < l.length; i++) to.push([l[0], l[i], l[i + 1]]); };
    for (const t of cur) { const d = t.map((q) => zs[q] - c); if (d.every((x) => x <= 0)) seg[j].push(t); else if (d.every((x) => x >= 0)) next.push(t); else { const lo = []; const hi = []; for (let i = 0; i < 3; i++) { const k = (i + 1) % 3; if (d[i] <= 0) lo.push(t[i]); if (d[i] >= 0) hi.push(t[i]); if (d[i] * d[k] < 0) { const q = at(j, t[i], t[k]); lo.push(q); hi.push(q); } } put(seg[j], lo); put(next, hi); } } cur = next; }
  seg[cuts.length] = cur; if (want === null && !made.length) return prim; const list = want === null ? seg.flat() : seg[want]; if (!list.length) return null;
  const to = new Map(); const from = []; const order = list.flat().map((q) => { let k = to.get(q); if (k === undefined) { k = from.length; to.set(q, k); from.push(q); } return k; }); const out = prim.clone(); const buf = doc.getRoot().listBuffers()[0];
  for (const s of prim.listSemantics()) { const A = prim.getAttribute(s); const a = A.getArray(); const w = A.getElementSize(); const int = !(a instanceof Float32Array); const o = new a.constructor(from.length * w); // 第二刀的新頂點可能落在第一刀的新頂點上，所以照順序算
    const extraV = new Float64Array(made.length * w); const get = (q, k) => (q < n ? a[q * w + k] : extraV[(q - n) * w + k]); made.forEach(([p, q, t], i) => { const e = Array.from({ length: w }, (_, k) => get(p, k) + (get(q, k) - get(p, k)) * t); if (s === 'NORMAL' && !int) { const l = Math.hypot(...e) || 1; for (let k = 0; k < w; k++) e[k] /= l; } extraV.set(e, i * w); });
    from.forEach((q, i) => { for (let k = 0; k < w; k++) o[i * w + k] = int && q >= n ? Math.round(get(q, k)) : get(q, k); }); out.setAttribute(s, doc.createAccessor().setType(A.getType()).setNormalized(A.getNormalized()).setArray(o).setBuffer(buf)); }
  return out.setIndices(doc.createAccessor().setType('SCALAR').setArray(from.length > 65534 ? new Uint32Array(order) : new Uint16Array(order)).setBuffer(buf));
}
// 節點自己的網格換成切過的。要單獨一段時，前後各多留 LAP
function trim(doc, n, cuts, want) { const M = n.getMesh(); if (!M) return; const m = n.getWorldMatrix(); const ends = want === null ? cuts : [...(want ? [cuts[want - 1] - LAP] : []), ...(want < cuts.length ? [cuts[want] + LAP] : [])]; const k = want === null ? null : Number(want > 0); const out = doc.createMesh(M.getName()).setExtras(M.getExtras()); for (const p of M.listPrimitives()) { const q = slice(doc, p, m, ends, k); if (q) out.addPrimitive(q); } n.setMesh(out.listPrimitives().length ? out : null); const fl = extra(n, 'flags'); if (want !== null && Array.isArray(fl)) n.setExtras({ ...n.getExtras(), flags: JSON.stringify(fl.filter((q) => segOf(q[1][2], cuts) === want)) }); }
// 擺放表照位置分。經典版的寫法代號是排第幾個算出來的，分開之後會變，所以換成把代號寫出來的清單
function tables(x, cuts, i) {
  const str = (o, v) => (typeof o === 'string' ? JSON.stringify(v) : v); const e = { ...x }; const here = (z) => segOf(z, cuts) === i;
  if (e.mounts) e.mounts = mountsOf(x).filter((q) => here(q.at[2])); const of = (k) => (typeof x[k] === 'string' ? JSON.parse(x[k]) : x[k]);
  if (e.placed) e.placed = str(x.placed, Object.fromEntries(Object.entries(of('placed')).map(([k, l]) => [k, l.filter((q) => here(q[2]))]).filter(([, l]) => l.length)));
  if (e.wires) e.wires = str(x.wires, of('wires').filter((l) => here((l[0][2] + l.at(-1)[2]) / 2))); return e; // 纜線整條算在中點那一段
}
// 近景 → 一段一份文件：CLOSE 底下多一層 SEG_A、SEG_B…（由船頭往船尾）
export function segments(doc, cuts) {
  return [...cuts, null].map((_, i) => {
    const d = cloneDocument(doc); const C = find(d, 'CLOSE'); const S = d.createNode(`SEG_${String.fromCharCode(65 + i)}`); if (C.getMesh()) throw new Error('近景的 CLOSE 自己帶著網格，不能分段');
    const go = (n) => { if (!cuttable(n)) { if (homeOf(n, cuts) !== i) kill(n); return; } n.listChildren().forEach(go); trim(d, n, cuts, i); if (!n.getMesh() && !n.listChildren().length) n.dispose(); };
    const kids = C.listChildren(); kids.forEach(go); for (const n of C.listChildren()) S.addChild(n); C.addChild(S); C.setExtras(tables(C.getExtras(), cuts, i)); const used = new Set(placesOf(C.getExtras()).map(([p]) => p)); for (const r of roots(d)) if (r.getName().startsWith('part_') && !used.has(r.getExtras().part || r.getName().slice(5))) kill(r); return d;
  });
}
// 平常版也在同樣的地方切，只是不分開：沒載近景的那幾段，用平常版的一段範圍補。回傳新文件，原來的不動（模擬資料從原來的算）
export function splitNear(doc, cuts) { const d = cloneDocument(doc); const go = (n) => { if (!cuttable(n)) return; n.listChildren().forEach(go); trim(d, n, cuts, null); }; find(d, 'LOD0').listChildren().forEach(go); return d; }
// 壓縮的最後一步排過順序，這裡把三角形照段排好，頂點跟著照先用到的排（不然檔案會變大），範圍寫在那一片的附加資料 seg：[0, 第一段結尾, 第二段結尾…]，單位是索引
export function arrange(d, cuts) {
  const buf = d.getRoot().listBuffers()[0]; const one = (p, m) => {
    const ix = p.getIndices(); const a = ix.getArray(); const P = p.getAttribute('POSITION'); const v = [0, 0, 0]; const z = Array.from({ length: P.getCount() }, (_, i) => { P.getElement(i, v); return m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]; });
    const by = [...cuts, null].map(() => []); for (let i = 0; i < a.length; i += 3) by[segOf((z[a[i]] + z[a[i + 1]] + z[a[i + 2]]) / 3, cuts)].push(a[i], a[i + 1], a[i + 2]);
    const to = new Map(); const order = by.flat().map((q) => { if (!to.has(q)) to.set(q, to.size); return to.get(q); }); for (const s of p.listSemantics()) { const A = p.getAttribute(s); const w = A.getElementSize(); const o = A.getArray(); const n = new o.constructor(to.size * w); for (const [q, k] of to) for (let j = 0; j < w; j++) n[k * w + j] = o[q * w + j]; p.setAttribute(s, A.clone().setArray(n).setBuffer(buf)); }
    let t = 0; p.setIndices(ix.clone().setArray(new a.constructor(order)).setBuffer(buf)).setExtras({ ...p.getExtras(), seg: [0, ...by.map((l) => (t += l.length))] });
  };
  const go = (n) => { if (!cuttable(n)) return; n.listChildren().forEach(go); const m = n.getWorldMatrix(); for (const p of n.getMesh()?.listPrimitives() || []) one(p, m); }; find(d, 'LOD0').listChildren().forEach(go);
}
// 幾段拼回一艘：檢查用（接點、懸空要看整艘）。一段的原樣還回去
export function joined(docs) {
  if (docs.length === 1) return docs[0]; const d = cloneDocument(docs[0]); const top = d.getRoot().getDefaultScene() || d.getRoot().listScenes()[0]; const C = find(d, 'CLOSE'); const list = (n, k) => extra(n, k); const e = { ...C.getExtras() };
  for (const x of docs.slice(1)) { const map = mergeDocuments(d, x); for (const n of roots(x).map((r) => map.get(r))) { if (n.getName() !== 'CLOSE') { if (top.listChildren().some((r) => r.getName() === n.getName())) kill(n); else top.addChild(n); continue; } for (const c of n.listChildren()) C.addChild(c); if (n.getExtras().mounts) e.mounts = [...mountsOf(e), ...mountsOf(n.getExtras())]; const p = list(n, 'placed'); if (p) { const o = { ...(typeof e.placed === 'string' ? JSON.parse(e.placed) : e.placed) }; for (const [k, l] of Object.entries(p)) o[k] = [...(o[k] || []), ...l]; e.placed = o; } n.dispose(); } }
  C.setExtras(e); const again = new Set(); for (const { name } of nodes(d, C.listChildren())) if (SEG.test(name) || anchorKind(name) || ['joint', 'chunk'].includes(kindOf(name)) || /^drop_/.test(name)) { if (again.has(name)) throw new Error(`近景分段重複了 ${name}`); again.add(name); } return d;
}
export const trisIn = (d) => [...nodes(d)].reduce((t, { node }) => t + (node.getMesh()?.listPrimitives() || []).reduce((q, p) => q + primTris(p), 0), 0);
