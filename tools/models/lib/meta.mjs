// 登記 meta.json：抄 spec.json 與 refs.json，加上量到的。進主線、不手改；沒有就不能合併。
import { rigMeta } from './rig.mjs';
import { anchorKind } from './names.mjs';
import { bbox, find, jsonOf, nodes, roots, triangles } from './doc.mjs';
import { bodyTris } from './wear.mjs';
import { shapePrint, isShip } from './hull.mjs';
import { validate } from './format.mjs';
import { CLASSIC, mountsOf } from './mounts.mjs';
import { canon, cm, cm3, r, sha } from './util.mjs';
import { vram } from './textures.mjs';
const CLASSIC_HA = new Set(Object.values(CLASSIC.ha));
const FORMULA = 'six-1'; // UV1 投影公式的版本
const edge = (b) => (b ? cm(Math.max(...b.size)) : 0);
// 零件自己的長寬高：順著它自己的軸量，轉個角度不會變
function sizeOf(node) {
  const p = node ? triangles(node) : []; if (!p.length) return null; const m = node.getWorldMatrix(); const ax = [0, 1, 2].map((k) => { const v = [m[4 * k], m[4 * k + 1], m[4 * k + 2]]; const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }); const q = []; for (let i = 0; i < p.length; i += 3) for (const a of ax) q.push(a[0] * p[i] + a[1] * p[i + 1] + a[2] * p[i + 2]); return cm3(bbox(q).size);
}
// 砲已經畫在船身那一片裡的（flags.bakedMounts，陽炎）：沒有原型可以量，就從砲座周圍找。取整塊落在砲的範圍裡的網格，順著砲的朝向量長寬高
const REACH = { aa: { x: 1.6, z: [-3.6, 1.6], y: [-1, 3] }, ha: { x: 1.9, z: [-6.5, 3.2], y: [-2.1, 3] } }; // 砲口朝 -Z；範圍照陽炎的 25 公厘機砲與主砲定
export function bakedSizes(L0) {
  const t = bodyTris(L0); const ids = new Map(); const up = []; const top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }; const id = (i) => { const k = `${t[i].toFixed(3)},${t[i + 1].toFixed(3)},${t[i + 2].toFixed(3)}`; let v = ids.get(k); if (v === undefined) { v = up.length; ids.set(k, v); up.push(v); } return v; };
  const own = []; for (let i = 0; i < t.length; i += 9) { const [a, b, c] = [id(i), id(i + 3), id(i + 6)]; up[top(a)] = top(b); up[top(b)] = top(c); own.push(a); } const lumps = new Map(); own.forEach((a, k) => { const q = top(a); (lumps.get(q) || lumps.set(q, []).get(q)).push(k * 9); }); const all = [...lumps.values()].map((f) => f.flatMap((i) => Array.from(t.slice(i, i + 9))));
  return Object.fromEntries(mountsOf(L0.getExtras()).map((m) => { const w = REACH[CLASSIC_HA.has(m.part) ? 'ha' : 'aa']; const [c, s] = [Math.cos(m.yaw), Math.sin(m.yaw)]; const hit = []; for (const p of all) { if (Math.hypot(p[0] - m.at[0], p[2] - m.at[2]) > 20) continue; const q = []; for (let i = 0; i < p.length; i += 3) { const [x, y, z] = [0, 1, 2].map((k) => p[i + k] - m.at[k]); q.push(x * c - z * s, y, x * s + z * c); } const b = bbox(q); const mid = b.lo.map((v, k) => (v + b.hi[k]) / 2); if (Math.max(...b.size) < 10 && Math.abs(mid[0]) <= w.x && mid[2] >= w.z[0] && mid[2] <= w.z[1] && b.lo[1] >= w.y[0] && b.hi[1] <= w.y[1]) for (const v of q) hit.push(v); } return [m.id, hit.length ? cm3(bbox(hit).size) : null]; }));
}
// 接點表：每個轉軸、接點、擺放點的位置、上一層、範圍、那個零件的長寬高（size）與最長邊（lenM，容許值要用）
export function joints(doc, root = 'LOD0', flags = {}) {
  const L0 = roots(doc).find((n) => n.getName() === root); const out = {}; const whole = edge(bbox(bodyTris(L0)));
  for (const { node, name, parent } of nodes(doc, [L0])) {
    const x = node.getExtras(); const k = anchorKind(name)?.slice(0, -1); const moves = x.axis && Number.isFinite(x.min); if (!k && !moves) continue; const par = parent && parent !== L0 && !/^SEG_[A-Z]$/.test(parent.getName()) ? parent.getName() : null; const size = moves ? sizeOf(node) : null; const e = { kind: k || 'joint', at: cm3(node.getWorldTranslation()), parent: par };
    if (moves) { e.axis = x.slide ? x.axis.map((v) => r(v)) : cm3(x.axis); if (x.slide) e.slide = true; e.min = r(x.min); e.max = r(x.max); e.lenM = size ? Math.max(...size) : 0; if (size) e.size = size; } else if (k === 'zone') { if (x.size || x.r) e.size = x.size ? cm3(x.size) : [0, 1, 2].map(() => cm(2 * x.r)); e.lenM = x.size ? cm(Math.max(...x.size)) : x.r ? cm(2 * x.r) : cm(x.z1 - x.z0); } else if (k === 'muzzle' && par) e.lenM = edge(bbox(triangles(parent))); else e.lenM = x.sizeM ? cm(x.sizeM) : whole;
    out[name] = e;
  }
  const inHull = flags.bakedMounts ? bakedSizes(L0) : {}; for (const q of mountsOf(L0.getExtras())) { const size = sizeOf(find(doc, `part_${q.part}`)) || inHull[q.id]; out[`mount:${q.id}`] = { kind: 'mount', at: cm3(q.at), parent: null, lenM: size ? Math.max(...size) : 0, ...(size && { size }) }; }
  return out;
}
// 零件長到主體外面時（例如桅杆），座標投影的外框也跟著變，所以記外框
export const uv1Hash = (box) => sha(canon([FORMULA, box.lo.map((x) => r(x, 2)), box.hi.map((x) => r(x, 2))]), 12);
// shipped＝最後要出貨的平常版讀回來的樣子：大小與接點都從它量，匯入的和自己做的走同一段
export function makeMeta(repo, e, b, shipped, { version, sinkCheck = null, practices = null, tex = [], stats = null, index = null, rig = null } = {}) {
  const refs = repo.json(e, 'refs.json'); if (!refs) throw new Error(`${e.ref} 沒有 refs.json`); const bad = validate('source', refs.source ?? {}, `${e.ref} refs.json 的 source`); if (bad.length) throw new Error(bad.join('\n')); const s = e.spec; if (s.origin === 'classic' && !refs.source.classic) throw new Error(`${e.ref} 搬自經典版，refs.json 的 source.classic 要寫檔名與提交編號`);
  const L0 = roots(shipped).find((n) => n.getName() === 'LOD0'); const layers = index?.layers || {}; const bytes = Object.fromEntries(Object.entries(layers).filter(([k, v]) => v && k !== 'seat').map(([k, v]) => [k, Array.isArray(v) ? v.reduce((t, x) => t + x.bytes, 0) : v.bytes]));
  return { schema: 1, generated: '自動產生，不要手改', id: s.id, level: s.level, targetLevel: s.targetLevel ?? s.level, origin: s.origin || 'own', flags: s.flags || {}, renames: s.renames || {}, source: refs.source, year: refs.year ?? null, deviations: refs.deviations || [], practices: practices || { no: null, ids: [] }, libVersion: s.libPin || version,
    tris: stats ? { ...stats.near.tris, ...stats.far?.tris, ...stats.close?.tris } : {}, draws: stats ? { ...stats.near.draws, ...stats.far?.draws, ...stats.close?.draws } : {}, nodes: stats?.near.nodes ?? null, textures: { count: tex.length, halfMB: r(tex.reduce((t, x) => t + vram(x.w / 2, x.h / 2), 0) / 1048576, 1), fullMB: r(tex.reduce((t, x) => t + vram(x.w, x.h), 0) / 1048576, 1) }, bytes: { ...bytes, texHalf: sum(index?.tex.half), texFull: sum(index?.tex.full) },
    size: Object.fromEntries(['x', 'y', 'z'].map((k, i) => [k, cm(bbox(bodyTris(L0)).size[i])])), materials: [...new Set([b.doc, b.closeDoc].flatMap((d) => (d ? d.getRoot().listMaterials().map((m) => m.getName()) : [])))].sort(), joints: joints(shipped, 'LOD0', s.flags), uv1: b.uv1 || uv1Hash(b.box), fingerprint: shapePrint(b.doc), groundY: b.params?.groundY ?? 0, sinkCheck: isShip(b.type) ? sinkCheck : null, sceneCheck: null, ...(rig && { rig: rigMeta(rig) }) };
}
const sum = (o) => Object.values(o || {}).reduce((t, x) => t + x.bytes, 0);
// 兩台機器建出來的檔可能差幾百位元組，所以大小容許差 2%；其他要相同
export function sameMeta(a, b) {
  const strip = ({ bytes, practices, sinkCheck, ...m }) => canon(m); const bad = []; if (!a) return ['沒有 meta.json']; if (strip(a) !== strip(b)) for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!['bytes', 'practices', 'sinkCheck'].includes(k) && canon(a[k]) !== canon(b[k])) bad.push(`meta.json 的 ${k} 和重建的不同`);
  for (const k of new Set([...Object.keys(a.bytes || {}), ...Object.keys(b.bytes)])) if (Math.abs((a.bytes?.[k] || 0) - (b.bytes[k] || 0)) > Math.max(1024, 0.02 * (b.bytes[k] || 0))) bad.push(`meta.json 的檔案大小 ${k}：${a.bytes?.[k]} → ${b.bytes[k]}`); return bad;
}
export { jsonOf };
