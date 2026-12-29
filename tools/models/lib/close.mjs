// 近景（CLOSE）怎麼來：匯入的 source-close.glb，或修補完的平常版複製一份交給修補程式加細。兩種都用 tools/models/patches/<代號>.mjs 匯出的 close(d, …)。
// 說明在 docs/howto/models/import.md「近景」。
import { cloneDocument } from '@gltf-transform/functions';
import { bbox, find, nodes, roots, triangles } from './doc.mjs';
import { MATERIALS, anchorKind, kindOf } from './names.mjs';
import { mountsOf } from './mounts.mjs';
import { bakeColor, meshOf } from './mesh.mjs';
import { cm } from './util.mjs';
const prims = (d) => [...nodes(d)].flatMap(({ node }) => node.getMesh()?.listPrimitives() || []);
const drop = (n) => { n.listChildren().forEach(drop); n.dispose(); };
// 平常版的複本：根改叫 CLOSE，遠距層不要
export function copyNear(d) { const x = cloneDocument(d); for (const n of [...roots(x)]) if (/^LOD[1-9]$/.test(n.getName())) drop(n); find(x, 'LOD0').setName('CLOSE'); return x; }
// 平常版用到的零件庫零件，複本要換成近景那一份網格；位置、轉軸不動。make＝{ protos: 名稱 → 近景的湯, turrets: [重做一座砲塔的函式] }
export function finer(x, { protos, turrets }) {
  for (const [name, soups] of protos) find(x, name)?.setMesh(meshOf(x, name, soups()));
  for (const make of turrets) { const box = x.createNode('tmp'); const T = make(x, box); for (const { node, name } of nodes(x, [T])) if (node.getMesh()) find(x, name)?.setMesh(node.getMesh()); drop(box); }
}
// 匯入的近景：接點、轉軸、砲座表一律抄平常版，網格留在原地。近景自己量的不算數，兩邊才會逐字相同
export const inv = (m) => { const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = m; const D = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e); const n = [(e * i - f * h) / D, (c * h - b * i) / D, (b * f - c * e) / D, 0, (f * g - d * i) / D, (a * i - c * g) / D, (c * d - a * f) / D, 0, (d * h - e * g) / D, (b * g - a * h) / D, (a * e - b * d) / D, 0]; return [...n, -(n[0] * x + n[4] * y + n[8] * z), -(n[1] * x + n[5] * y + n[9] * z), -(n[2] * x + n[6] * y + n[10] * z), 1]; };
const mul = (p, q) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((t, k) => t + p[(i % 4) + 4 * k] * q[4 * Math.floor(i / 4) + k], 0));
const moves = (n) => Boolean(n.getExtras().axis) && Number.isFinite(n.getExtras().min); const still = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
const middle = (n) => { const b = bbox(triangles(n)); return b && { at: b.lo.map((v, i) => (v + b.hi[i]) / 2), far: Math.max(0.5, Math.max(...b.size) / 2) }; };
// 同名的一塊，近景和平常版的中心差太多，多半是切錯塊
export function strays(d, x) { const bad = []; for (const { node: n, name } of nodes(d, [find(d, 'LOD0')])) { const mine = (moves(n) || kindOf(name) === 'chunk') && find(x, name); if (!mine) continue; const [p, q] = [middle(n), middle(mine)]; const gap = p && q ? Math.hypot(...p.at.map((v, i) => v - q.at[i])) : 0; if (gap > p?.far) bad.push(`近景的 ${name} 和平常版那一塊的中心差 ${cm(gap)} 公尺，可能切錯塊`); } return bad; }
export const refuse = (bad) => { if (bad.length) throw new Error(`近景和平常版對不上：\n${bad.join('\n')}`); };
// grown：平常版用形狀清單直接做出來的倒塌分塊，近景照做一份。回傳新加的網格（之後補陰影）。
// later：位置先不比。平常版這時已經跑完修補程式，近景的 close 還沒跑，搬過的那一塊要等它跑完再用 strays 比
export function mirror(d, x, { baked = false, grown = new Map(), later = false } = {}) {
  const bad = []; const made = []; const L0 = find(d, 'LOD0'); const C = find(x, 'CLOSE'); const near = [...nodes(d, [L0])]; const want = new Set(near.map((n) => n.name)); const up = (p) => (p === L0 ? C : p && find(x, p.getName()));
  for (const { node: n, name } of [...nodes(x, [C])]) { if (want.has(name)) continue; if (anchorKind(name)) drop(n); else if (moves(n)) bad.push(`近景多了會動的 ${name}，平常版沒有`); }
  if (!later) bad.push(...strays(d, x));
  const twin = (n, name, parent, what) => { // 會動的、倒塌分塊：近景要有同名的一塊，掛在同一個地方
    const mine = find(x, name); if (!mine) { bad.push(`近景少了${what} ${name}：在 closeSteps 用 split 從近景的船身切出來，名字寫一樣就好`); return null; } if (mine.getParentNode() !== up(parent)) { bad.push(`近景的 ${name} 掛在 ${mine.getParentNode()?.getName()} 底下，平常版掛在 ${parent.getName()} 底下`); return null; } return mine;
  };
  const pairs = []; for (const { node: n, name, parent } of near) { if (kindOf(name) === 'chunk' && grown.has(name) && !find(x, name)) { const c = x.createNode(name).setMesh(meshOf(x, name, grown.get(name)())); C.addChild(c); made.push(...c.getMesh().listPrimitives()); } else if (kindOf(name) === 'chunk') twin(n, name, parent, '倒塌分塊'); else if (moves(n)) { const mine = twin(n, name, parent, '會動的'); if (mine) pairs.push([n, mine, name]); } }
  // 換轉軸時網格要留在原地：先記下全部網格在哪，轉軸全部換完（上一層也可能換）再放回去
  const own = new Set(pairs.map(([, m]) => m)); for (const [, m, name] of pairs) if (m.getMesh()) { m.addChild(x.createNode(`${name}_m`).setMesh(m.getMesh())); m.setMesh(null); } const hold = new Map(); for (const m of own) for (const { node: c } of nodes(x, m.listChildren())) if (!own.has(c) && !anchorKind(c.getName())) hold.set(c, [c.getWorldMatrix(), c.getParentNode().getWorldMatrix()]);
  for (const [n, m] of pairs) { const N = n.getMatrix(); if (!still(N, m.getMatrix())) m.setMatrix(N); m.setExtras(structuredClone(n.getExtras())); }
  for (const [c, [at, was]] of hold) { const now = c.getParentNode().getWorldMatrix(); if (!still(now, was)) c.setMatrix(mul(inv(now), at)); }
  for (const { node: n, name, parent } of near) { if (!anchorKind(name)) continue; const host = up(parent); const mine = find(x, name); if (mine) drop(mine); if (!host) bad.push(`接點 ${name} 掛在 ${parent.getName()} 底下，近景沒有這個節點`); else host.addChild(x.createNode(name).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale()).setExtras(structuredClone(n.getExtras()))); }
  const list = mountsOf(L0.getExtras()); const was = mountsOf(C.getExtras()); const lost = list.filter((q) => !was.some((w) => w.id === q.id)); if (lost.length) bad.push(`近景沒有砲座 ${lost.map((q) => q.id).join('、')}`); const bare = baked ? [] : [...new Set(list.map((q) => q.part))].filter((p) => !find(x, `part_${p}`)); if (bare.length) bad.push(`近景沒有砲的原型 ${bare.map((p) => `part_${p}`).join('、')}`);
  refuse(bad); const { chunks } = L0.getExtras(); const e = C.getExtras(); if (list.length || e.mounts || chunks) C.setExtras({ ...e, ...(L0.getExtras().mounts && { mounts: structuredClone(L0.getExtras().mounts) }), ...(chunks && { chunks: structuredClone(chunks) }) }); return made;
}
// 加在會動的零件底下的新東西（砲塔上的梯子）併進那個零件的 <名字>_m，跟著一起動；直接加在 CLOSE 底下的，建成品時併進 fine
function tuck(x, old, move) {
  for (const { node: n, name, parent } of [...nodes(x)]) { if (old.has(n) || !n.getMesh() || kindOf(name) || !parent || parent.getName() === 'CLOSE') continue; if (kindOf(parent.getName()) !== 'joint') throw new Error(`close 加的 ${name} 掛在 ${parent.getName()} 底下：只能掛在 CLOSE 或會動的零件底下`); if (n.listChildren().length || Object.keys(n.getExtras()).length) throw new Error(`close 加在 ${parent.getName()} 底下的 ${name} 不能再有子節點或附加資料`);
    move(x, n.getMesh(), n.getMatrix()); const host = parent.listChildren().find((c) => c.getName() === `${parent.getName()}_m`); if (!host) { n.setName(`${parent.getName()}_m`).setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); continue; } for (const p of n.getMesh().listPrimitives()) host.getMesh().addPrimitive(p); n.dispose(); }
}
// 跑每一層的 close。回傳新加的網格（要補陰影的）
export async function runClose(x, progs, tools, move) {
  const had = new Set(prims(x)); const old = new Set([...nodes(x)].map((n) => n.node)); const mats = new Set(x.getRoot().listMaterials()); for (const { ref, close } of progs) try { await close(x, tools); } catch (e) { throw new Error(`${ref} 的 close（${tools.from === 'copy' ? '平常版的複本' : '匯入的近景'}）：${e.message}`); }
  const odd = x.getRoot().listMaterials().filter((m) => !mats.has(m) && !MATERIALS.has(m.getName())).map((m) => m.getName()); if (odd.length) throw new Error(`close 用了不認得的材質 ${odd.join('、')}，只准 ${[...MATERIALS].join('、')}`);
  if (!find(x, 'CLOSE')) throw new Error('close 把近景的根 CLOSE 弄丟了'); tuck(x, old, move); for (const p of prims(x)) if (!had.has(p) && !p.getAttribute('NORMAL')) throw new Error('close 加的網格沒有法線（NORMAL）'); return new Set(prims(x).filter((p) => !had.has(p)));
}
// 新加的網格沒有頂點顏色的：補接觸陰影，整艘近景一起擋光。漆色烤在頂點顏色的模型（vertexPaint）只留灰階的陰影
export function shadeNew(x, list, { reach, paint }) {
  const only = new Set([...list].filter((p) => !p.getAttribute('COLOR_0'))); if (!only.size) return; for (const n of roots(x)) bakeColor(x, n, { reach, rays: 16, only }); if (!paint) return;
  for (const p of only) { const c = p.getAttribute('COLOR_0'); const v = []; for (let i = 0; i < c.getCount(); i++) { c.getElement(i, v); c.setElement(i, [v[0], v[0], v[0], 1]); } }
}
