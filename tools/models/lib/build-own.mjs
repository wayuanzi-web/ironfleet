// 自己做的模型：參數檔 → 三維。1–3 級與道具用這條（不用 Blender）；樣板寫在 templates/。
import { Document, find } from './doc.mjs';
import { moved, shapes } from './geom.mjs';
import { partMesh } from './recipe.mjs';
import { bakeColor, fillUv, linear, material, meshOf, UV0 } from './mesh.mjs';
import { bbox } from './doc.mjs';
import { shrink } from './far.mjs';
import { pick, resolve } from './source.mjs';
import { validate } from './format.mjs';
import { addAnchors, deckOf, resolveAt } from './anchors.mjs';
import { band, bandsOf } from './band.mjs';
import { bodyTris, dropHome, fallsOf, takeOff } from './wear.mjs';

const list = (map) => [...map.values()]; const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }; const keep = (shapes_, l) => shapes_.filter((s) => (s.lod ?? 2) >= l);
export function partOf(repo, id, pack) {
  const e = repo.part(id, pack); const p = repo.json(e, 'params.json'); const bad = validate('part', p, `${e.ref} params.json`); if (bad.length) throw new Error(bad.join('\n')); return { e, p };
}
// 零件的仰角上下限（弧度）：幾根砲管一起抬，看第一根
export const elevOf = (p) => { const q = p.guns?.[0]?.pitch; return Number.isFinite(q?.min) && Number.isFinite(q?.max) ? [q.min, q.max] : null; };
// 零件攤成一份湯（砲管在 0 度），給遠距層與重複擺放的原型用
export function partSoups(p, l, close = false) {
  const { body, guns } = partMesh(p, { lod: l, close }); const m = new Map(); const put = (q) => { const k = `${q.kind}|${q.lib || ''}`; const o = m.get(k); if (o) for (const x of q.p) o.p.push(x); else m.set(k, q); };
  body.forEach(put); guns.forEach((g, i) => g.forEach((s) => put(moved(s, p.guns[i].at)))); return list(m);
}
// 最遠一層只留一種材質：顏色進色票貼圖，大量同型一起擺時一次畫完
function oneMaterial(doc, node) { for (const p of node.getMesh().listPrimitives()) { const c = p.getMaterial().getBaseColorFactor(); const have = doc.getRoot().listMaterials().find((m) => m.getExtras().lib === 'far' && m.getBaseColorFactor().join() === c.join()); p.setMaterial(have || doc.createMaterial('paint').setBaseColorFactor(c).setRoughnessFactor(0.8).setMetallicFactor(0).setExtras({ lib: 'far' })); } }
// 平常版做到第 4 級；第 5 級的細節只放近景（CLOSE），同一副骨架再做一次，接點因此逐字相同
export const CLOSE_LEVEL = 5;
export async function buildOwn(repo, e, { level = e.spec.level } = {}) {
  const src = resolve(repo, e); const all = pick(src.details, level); const closeUp = all.some((d) => d.level >= CLOSE_LEVEL); const main = await assemble(repo, e, src.params, pick(src.details, Math.min(level, CLOSE_LEVEL - 1)), { level: Math.min(level, CLOSE_LEVEL - 1), farDetails: pick(src.details, 3), known: src.details });
  const near = closeUp ? await assemble(repo, e, src.params, all, { level, root: 'CLOSE', box: main.box, known: src.details }) : null; return { doc: main.doc, closeDoc: near?.doc || null, type: src.params.type, params: src.params, box: main.box, src };
}
// 砲塔節點：座繞 y 轉、砲管繞 x 俯仰、砲口在砲管底下。自己做的船與匯入的船的差分共用
const limit = (o, d) => ({ min: o?.min ?? d[0], max: o?.max ?? d[1], rate: o?.rate ?? d[2] });
export function turretNode(doc, L0, t, p, close) {
  const node = (name, parent, soups) => { const n = doc.createNode(name); if (soups?.some((s) => s.p.length)) n.setMesh(meshOf(doc, name, soups)); parent.addChild(n); return n; }; const { at, yaw } = t; const lim = limit(p.yaw, [-2.6, 2.6, 0.05]); if (t.arc) [lim.min, lim.max] = t.arc;
  const T = node(t.id, L0); T.setTranslation(at).setRotation([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]).setExtras({ pivot: at, axis: [0, 1, 0], ...lim, base: yaw, part: t.part, ...(t.zone && { zone: t.zone }), ...(t.magazine && { magazine: t.magazine }) });
  const mesh = partMesh(p, { close }); node(`${t.id}_m`, T, mesh.body);
  (p.guns || []).forEach((g, i) => { if (g.fixed) { node(`muzzle_${t.id}_${i}`, T).setTranslation(g.at.map((x, k) => x + g.muzzle[k])).setExtras({ dir: [0, 0, -1] }); return; } const G = node(`${t.id}g${i}`, T); G.setTranslation(g.at).setExtras({ pivot: g.at, axis: [1, 0, 0], ...limit(p.guns[i].pitch, [-0.1, 0.8, 0.1]) }); node(`${t.id}g${i}_m`, G, mesh.guns[i]); const z = node(`muzzle_${t.id}_${i}`, G); z.setTranslation(g.muzzle).setExtras({ dir: [0, 0, -1] }); });
  return T;
}
const baseOf = (repo, m) => [...linear(repo.paint(m.base, m.pack).srgb.map((x) => x / 255)), 1];
// 匯入的模型放了零件庫的零件：材質檔自己指定底色（base）的，照漆色表上色。沒有這一步，水上機會變成船的灰色
export function tintBase(doc, repo) { for (const x of doc.getRoot().listMaterials()) { const m = repo?.materials?.get(x.getExtras().lib); if (m?.base && !x.getBaseColorTexture()) x.setBaseColorFactor(baseOf(repo, m)); } }
async function assemble(repo, e, P, details, { level, root = 'LOD0', box = null, farDetails = [], known = details }) {
  const doc = new Document(); doc.createBuffer(); const scene = doc.createScene('scene'); doc.getRoot().setDefaultScene(scene);
  const L0 = doc.createNode(root); scene.addChild(L0); const tpl = e.spec.template || P.type; const mod = await import(`./templates/${tpl}.mjs`).catch((x) => { throw new Error(`${e.ref} 的樣板 ${tpl} 載不進來：${x.message}`); });
  const body = mod.body(P, { level }); // { 節點名: 湯清單 }
  const bottom = bandsOf(P.dims.bottom, (id) => repo.paint(id, e.pack).srgb); for (const n of Object.keys(body)) body[n] = band(body[n], bottom); // 船底漆與水線帶
  if (P.dims.steelColor && P.dims.deckLib === 'steel-deck') throw new Error(`${e.ref} 整片甲板就是 steel-deck，底色寫 deckColor，不要再寫 steelColor`);
  for (const [lib, id] of [[P.dims.deckLib || 'wood-deck', P.dims.deckColor], ['steel-deck', P.dims.steelColor]]) if (id) material(doc, 'deck', lib).setBaseColorFactor([...linear(repo.paint(id, e.pack).srgb.map((x) => x / 255)), 1]); // 甲板與鋼板區的底色：漆色表的代號
  const tinted = [...repo.materials.values()].filter((m) => m.base).map((m) => material(doc, m.kind, m.id).setBaseColorFactor(baseOf(repo, m))); // 材質自己指定底色（漆色表的代號）
  const node = (name, parent, soups) => { const n = doc.createNode(name); if (soups?.some((s) => s.p.length)) n.setMesh(meshOf(doc, name, soups)); parent.addChild(n); return n; };
  for (const [name, soups] of Object.entries(body)) node(name, L0, soups);
  const far = Object.entries(body).filter(([n]) => n !== 'fine').flatMap(([, l]) => l).map((s) => ({ ...s })); const push = (soups, at, yaw) => soups.forEach((s) => far.push(moved(s, at, yaw))); const deck = deckOf(P); const close = root === 'CLOSE';
  for (const t of P.turrets || []) { // 砲塔：自己的轉軸，砲管各自俯仰；fixed 的（魚雷管）跟著座一起轉、沒有俯仰
    const { p } = partOf(repo, t.part, t.pack); const at = resolveAt(t.at, deck); const yaw = t.yaw || 0; turretNode(doc, L0, { ...t, at, yaw }, p, close);
    push(partSoups(p, 1), at, yaw);
  }
  for (const j of P.joints || []) { const at = resolveAt(j.at, deck); const par = j.parent ? find(doc, j.parent) : L0; if (!par) throw new Error(`${e.ref} 的轉軸 ${j.id} 找不到上一層 ${j.parent}`); const J = node(j.id, par); J.setTranslation(at).setExtras({ pivot: at, axis: j.slide ? unit(j.axis) : j.axis, min: j.min ?? 0, max: j.max ?? 0, rate: j.rate ?? 0, ...(j.slide && { slide: true }) }); if (j.shapes) { const w = J.getWorldTranslation(); node(`${j.id}_m`, J, band(list(shapes(j.shapes)), bottom, w[1])); push(band(list(shapes(keep(j.shapes, 1))), bottom, w[1]), w, 0); } }
  // 小砲與細節零件：原型一份、擺放表一份
  const mounts = []; const placed = {}; const protos = new Map(); const proto = (id, pack) => { const { e: pe, p } = partOf(repo, id, pack); if (!protos.has(pe.ref)) protos.set(pe.ref, { p, id: pe.id }); return protos.get(pe.ref); };
  for (const m of P.mounts || []) { const q = proto(m.part, m.pack); const at = resolveAt(m.at, deck); mounts.push({ id: m.id, part: q.id, at, yaw: m.yaw || 0, ...(m.zone && { zone: m.zone }), ...(m.magazine && { magazine: m.magazine }), arc: m.arc || (q.p.yaw ? [q.p.yaw.min, q.p.yaw.max] : null), ...(elevOf(q.p) && { elev: elevOf(q.p) }), muzzles: (q.p.guns || []).map((g) => g.at.map((x, i) => x + g.muzzle[i])) }); push(partSoups(q.p, 1), at, m.yaw || 0); }
  const falls = fallsOf(P.drops, { known: (n) => known.some((d) => d.id === n), low: (n) => known.some((d) => d.id === n && d.level < CLOSE_LEVEL) }); const off = new Map(); // 會掉的細節零件不進擺放表，各自一個節點
  for (const d of details) { if (d.scale && Math.abs(d.scale - 1) > 0.03) throw new Error(`${e.ref} 的零件 ${d.id} 縮放 ${d.scale}，只准 ±3%`); if (falls.has(d.id)) { const { p } = partOf(repo, d.part, d.pack); const at = resolveAt(d.at, deck); for (const s of partSoups(p, 0, close)) (off.get(falls.get(d.id)) || off.set(falls.get(d.id), []).get(falls.get(d.id))).push(moved({ ...s, p: d.scale ? s.p.map((v) => v * d.scale) : s.p }, at, d.yaw || 0)); continue; } const q = proto(d.part, d.pack); const at = resolveAt(d.at, deck); (placed[q.id] ||= []).push([...at, d.yaw || 0, d.scale || 1]); }
  for (const d of farDetails) push(partSoups(partOf(repo, d.part, d.pack).p, 1), resolveAt(d.at, deck), d.yaw || 0); // 遠距層只放第 3 級的細節
  const protoNodes = [...protos.values()].map(({ id, p }) => { const n = doc.createNode(`part_${id}`).setMesh(meshOf(doc, `part_${id}`, partSoups(p, 0, close))).setExtras({ part: id }); scene.addChild(n); return n; });
  const chunks = addAnchors(doc, L0, P, { deck, dims: P.dims });
  for (const [id, soups] of off) { const n = dropHome(doc, L0, id, P.drops[id]); n.setMesh(meshOf(doc, n.getName(), soups)); } takeOff(doc, root);
  L0.setExtras({ ...L0.getExtras(), ...(mounts.length && { mounts }), ...(body.wires?.length && { wires: body.wires }), ...(Object.keys(placed).length && { placed }), ...(P.layout && { layout: P.layout }), ...(Object.keys(chunks).length && { chunks }) });
  // 遠距層：近景那一份不用
  const len = P.dims.length; box ||= bbox(bodyTris(L0)); const lods = root === 'LOD0' ? P.lods || [800, 300] : [];
  for (const [i, r] of (lods.length ? await shrink(far, lods, len) : []).entries()) { const N = doc.createNode(`LOD${i + 1}`).setMesh(meshOf(doc, `LOD${i + 1}`, r.soups)); scene.addChild(N); if (i === lods.length - 1) oneMaterial(doc, N); }
  for (const m of tinted) if (m.listParents().length < 2) m.dispose(); // 沒用到的不留
  fillUv(doc, box, UV0[P.type]); for (const n of [L0, ...protoNodes, ...scene.listChildren().filter((x) => /^LOD[1-9]/.test(x.getName()))]) bakeColor(doc, n, { reach: Math.max(1, len * 0.03) });
  return { doc, box };
}
