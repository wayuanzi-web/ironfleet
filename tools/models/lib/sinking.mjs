// 沉沒時材質合併版：外觀不變，繪製次數變少。剖成兩半的船要畫兩次，好幾艘一起沉的時候特別需要。
// 船殼自己一片（剖面要用），其他不會動的照材質併成一片；會動的（砲塔、砲管、舵）全部併成一片，跟著原來的節點走（蒙皮），
// 所以換上那一刻砲塔轉到哪裡就停在哪裡。說明在 docs/howto/models/format.md「產物」。
import { cloneDocument } from '@gltf-transform/functions';
import { bbox, find, nodes, primTris, triangles } from './doc.mjs';
import { inv } from './close.mjs';
import { weld } from './mesh.mjs';
import { anchorKind, kindOf } from './names.mjs';
import { piece } from './segment.mjs';
export const SINK_LEVEL = 5; export const RIDE = 'moving'; // 併成一片的可動零件叫這個名字
// 要留著自己節點的：會動的，和會倒、會掉的一整塊（併進別片的話，掉了的煙囪換上這一份又長回來）
const kin = (n) => { const x = n.getExtras(); return piece(n) || kindOf(n.getName()) === 'joint' || Boolean(x.axis || x.pivot || x.turret || x.gun); }; const bends = (n) => n.getMesh().listPrimitives().some((p) => p.listTargets().length);
// 照材質合併：[{ p, m, bone }] → 每種材質一片。m 是要先乘的矩陣
function fuse(doc, list, name, skin) {
  const by = new Map(); for (const q of list) { const k = q.p.getMaterial(); (by.get(k) || by.set(k, []).get(k)).push(q); } const mesh = doc.createMesh(name); const buf = doc.getRoot().listBuffers()[0];
  for (const l of by.values()) { const out = weld(doc, l.map((q) => q.p), l.map((q) => q.m)); if (skin) { const n = out.getAttribute('POSITION').getCount(); const J = new Uint8Array(n * 4); const W = new Uint8Array(n * 4); let i = 0; for (const q of l) for (let k = q.p.getAttribute('POSITION').getCount(); k > 0; k--, i++) { J[i * 4] = q.bone; W[i * 4] = 255; } out.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(J).setBuffer(buf)).setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setNormalized(true).setArray(W).setBuffer(buf)); } mesh.addPrimitive(out); }
  return mesh;
}
export function sinking(src, root) {
  const d = cloneDocument(src); const L = find(d, root); const still = []; const ride = []; const bones = []; const gone = []; const hull = [];
  const go = (n, bone) => { // bone：最近的、會動的上一層
    const at = kin(n) ? n : bone; for (const c of n.listChildren()) go(c, at); if (!n.getMesh() || n === L || anchorKind(n.getName()) || bends(n)) return; const x = n.getExtras(); if (x.piece || (!at && Object.keys(x).length)) return; // 旗子有自己的附加資料，照樣會飄
    const m = n.getWorldMatrix(); for (const p of n.getMesh().listPrimitives()) { if (at) { let b = bones.indexOf(at); if (b < 0) b = bones.push(at) - 1; ride.push({ p, m, bone: b }); } else if (n.getName() === 'hull' && p.getMaterial()?.getName() === 'hull') hull.push({ p, m }); else still.push({ p, m }); } gone.push(n);
  };
  go(L, null); if (L.getMesh()) throw new Error(`${root} 自己帶著網格，做不出沉沒時的合併版`); const made = []; if (hull.length) made.push(['hull', fuse(d, hull, 'hull')]); if (still.length) made.push(['fine', fuse(d, still, 'fine')]); if (ride.length) made.push([RIDE, fuse(d, ride, RIDE, true)]);
  for (const n of gone) { n.setMesh(null); if (!kin(n) && !n.listChildren().length) n.dispose(); } const buf = d.getRoot().listBuffers()[0];
  for (const [name, mesh] of made) { const n = d.createNode(name).setMesh(mesh); L.addChild(n); if (name === RIDE) { const s = d.createSkin(RIDE).setInverseBindMatrices(d.createAccessor().setType('MAT4').setArray(Float32Array.from(bones.flatMap((b) => inv(b.getWorldMatrix())))).setBuffer(buf)); for (const b of bones) s.addJoint(b); n.setSkin(s); } }
  // 每根骨頭搬到不同的地方再比一次：骨頭編錯號，站著不動時看不出來
  const spread = (x) => { const y = cloneDocument(x); bones.forEach((b, i) => { const n = find(y, b.getName()); n.setTranslation(n.getTranslation().map((v, k) => (k === i % 3 ? v + 20 * (i + 1) : v))); }); return tally(y, root); };
  const bad = [...differ(tally(src, root), tally(d, root)), ...(bones.length ? differ(spread(src), spread(d)).map((t) => `零件搬開以後 ${t}`) : [])]; if (bad.length) throw new Error(`沉沒時的合併版和原來的不一樣：\n${bad.join('\n')}`); return d;
}
// 外觀的帳：每種材質幾個三角形、多大面積、外框在哪
function tally(d, root) {
  const out = {}; const mats = d.getRoot().listMaterials(); for (const { node } of nodes(d, [find(d, root)])) { const t = node.getMesh() && triangles(node, { deep: false }); if (!t) continue; let at = 0; for (const p of node.getMesh().listPrimitives()) { const n = primTris(p) * 9; const k = `${p.getMaterial()?.getName()}#${mats.indexOf(p.getMaterial())}`; const e = (out[k] ||= { tris: 0, area: 0, mid: [0, 0, 0], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }); e.tris += n / 9; const b = t.slice(at, at + n); at += n; const q = bbox(b); if (q) for (let i = 0; i < 3; i++) { e.lo[i] = Math.min(e.lo[i], q.lo[i]); e.hi[i] = Math.max(e.hi[i], q.hi[i]); }
    for (let i = 0; i < n; i += 9) { const u = [b[i + 3] - b[i], b[i + 4] - b[i + 1], b[i + 5] - b[i + 2]]; const v = [b[i + 6] - b[i], b[i + 7] - b[i + 1], b[i + 8] - b[i + 2]]; const s = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; e.area += s; for (let k = 0; k < 3; k++) e.mid[k] += (s * (b[i + k] + b[i + 3 + k] + b[i + 6 + k])) / 3; } } } return out;
}
function differ(a, b) { const bad = []; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const [x, y] = [a[k], b[k]]; if (!x || !y || x.tris !== y.tris) bad.push(`${k} 的三角形 ${x?.tris ?? 0} → ${y?.tris ?? 0}`); else if (Math.abs(x.area - y.area) > 1e-4 * x.area || x.mid.some((v, i) => Math.abs(v - y.mid[i]) > 2e-3 * x.area) || [...x.lo, ...x.hi].some((v, i) => Math.abs(v - [...y.lo, ...y.hi][i]) > 1e-3)) bad.push(`${k} 的面積或位置不同`); } return bad; }
