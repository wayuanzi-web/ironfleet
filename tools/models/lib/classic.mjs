// 搬經典版的模型：原檔＋一份修補清單 patch.json → 新格式的模型。不手改網格，經典版更新了就換原檔整套重跑。
// 每一步都寫「做之前長怎樣」（expect）：對不上（位置差超過 5 公分、三角形差超過 2%）就停下來報錯，不會悄悄修錯地方。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { copyToDocument, createDefaultPropertyResolver, dequantize } from '@gltf-transform/functions';
import { bbox, extra, find, io, nodes, primTris, roots, triangles } from './doc.mjs';
import { NAMES, kindOf } from './names.mjs';
import { bakeColor, fillUv, material, meshOf, UV0 } from './mesh.mjs';
import { CLOSE_LEVEL, elevOf, partOf, partSoups, tintBase, turretNode } from './build-own.mjs';
import { classicChain, details, pick } from './source.mjs';
import { copyNear, finer, mirror, refuse, runClose, shadeNew, strays } from './close.mjs';
import { mountsOf, placesOf } from './mounts.mjs';
import { addAnchors, resolveAt } from './anchors.mjs';
import { validate } from './format.mjs';
import { flatten, slab, cap } from './cut.mjs';
import { moved, shade, shapes } from './geom.mjs';
import { deckLine, sections } from './section.mjs';
import { lumpsOf, pickLumps, shiftLumps, subset } from './lumps.mjs';
import { cm, r } from './util.mjs';
import { remake } from './far.mjs';
import { bodyTris, dropHome, fallsOf, takeOff } from './wear.mjs';
const NOT_NEAR = ['part', 'unmount', 'anchors', 'joint', 'include', 'far']; // 近景與殘骸不能自己寫的步驟
export const MOVE = 0.05; export const COUNT = 0.02;
export async function open(file) { const d = await io().readBinary(new Uint8Array(fs.readFileSync(file))); await d.transform(dequantize({ pattern: /.*/ })); bake(d); named(d); lower(d); return d; }
// 壓縮工具會把網格拆到沒有名字的子節點（大和近景的砲管）：還給上一層；還不了的補一個名字
function named(d) { let i = 0; for (const { node: n, name, parent } of [...nodes(d)]) { if (name) continue; if (parent && !parent.getMesh() && n.getMesh() && !n.listChildren().length && same(n.getMatrix(), I)) { parent.setMesh(n.getMesh()); n.dispose(); } else n.setName(`${parent?.getName() || 'node'}-${++i}`); } }
const local = (m, v, w) => [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + (w ? m[12 + k] : 0));
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; const turret = (n) => n.getExtras().turret || n.getExtras().gun;
// 壓過的檔把位移、縮放寫在葉節點上：烘回網格，節點歸零。可動零件（有 pivot 的）改成節點放在轉軸上、網格繞著它
function bake(d) {
  const done = new Map(); for (const { node: n } of [...nodes(d)]) { const mesh = n.getMesh(); if (!mesh) continue; const piv = extra(n, 'pivot'); if (n.listChildren().length && !piv && !same(n.getMatrix(), I)) continue; let m = n.getMatrix(); const T = piv || [0, 0, 0]; m = [...m]; m[12] -= T[0]; m[13] -= T[1]; m[14] -= T[2]; const k = m.map((x) => r(x, 6)).join();
    const was = done.get(mesh); if (was && was !== k) throw new Error(`${n.getName()} 和別的節點共用網格但位置不同`); if (!was) { done.set(mesh, k); move(d, mesh, m); } n.setMatrix(I).setTranslation(T); }
}
// 平常版整艘只有一片、網格直接掛在 LOD0 上（陽炎）：往下搬一層叫 LOD0_m。不然加不了接點、切不開，壓縮還會把縮放寫在 LOD0 上，底下的東西全跟著變大
function lower(d) { const L0 = find(d, 'LOD0'); if (!L0?.getMesh()) return; L0.addChild(d.createNode('LOD0_m').setMesh(L0.getMesh())); L0.setMesh(null); }
const same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
function move(d, mesh, m) { if (same(m, I)) return; for (const p of mesh.listPrimitives()) for (const s of ['POSITION', 'NORMAL', 'TANGENT']) { const A = p.getAttribute(s); if (!A) continue; const n = A.getCount(); const sz = A.getElementSize(); const o = new Float32Array(n * sz); const v = []; for (let i = 0; i < n; i++) { A.getElement(i, v); let w = local(m, v, s === 'POSITION'); if (s !== 'POSITION') { const l = Math.hypot(...w) || 1; w = w.map((x) => x / l); } o.set(sz === 4 ? [...w, v[3]] : w, i * sz); } p.setAttribute(s, d.createAccessor().setType(sz === 4 ? 'VEC4' : 'VEC3').setArray(o).setBuffer(d.getRoot().listBuffers()[0])); } }
export const state = (d, name) => { const n = find(d, name); if (!n) return null; const t = triangles(n); const b = bbox(t); return { tris: t.length / 9, ...(b && { box: [b.lo.map(cm), b.hi.map(cm)] }), at: n.getWorldTranslation().map(cm) }; };
export function expect(d, name, want, where) {
  const now = state(d, name); if (!now) return `${where}：找不到節點 ${name}`; if (!want) return `${where}：沒寫 expect（現在是 ${JSON.stringify(now)}）`; if (Math.abs(now.tris - want.tris) > COUNT * want.tris) return `${where}：${name} 的三角形 ${want.tris} → ${now.tris}，差超過 2%`;
  let gap = 0; for (const k of ['box', 'at']) if (want[k]) gap = Math.max(gap, ...[want[k]].flat(2).map((x, i) => Math.abs(x - ([now[k]].flat(2)[i] ?? Infinity)))); return gap > MOVE + 1e-9 ? `${where}：${name} 的位置或外框差 ${cm(gap)} 公尺，超過 5 公分` : null;
}
// 要寫 expect 的步驟：對著哪個節點做
const TARGET = { rename: (s) => [s.node], merge: (s) => s.nodes, split: (s) => [s.node], part: (s) => s.nodes || [], material: (s) => (s.node ? [s.node] : []), joint: (s) => [s.node], drop: (s) => [s.node], extras: (s) => [s.node], anchors: (s) => s.on || ['LOD0'], include: () => [], unmount: () => [], far: () => [], move: (s) => [s.node] }; // include 的 nodes 在別的模型裡，這裡量不到
const needMesh = (n) => { if (!n.getMesh() || n.getName() === 'LOD0') throw new Error(`${n.getName()} 自己沒有網格，不能切也不能合併${n.getName() === 'LOD0' ? '：整艘只有一片的，網格在 LOD0_m' : ''}`); };
const DO = {
  rename(d, s) { const n = find(d, s.node); if (find(d, s.to)) throw new Error(`改名撞到已經有的 ${s.to}`); n.setName(s.to); n.getMesh()?.setName(s.to); },
  drop(d, s) { const go = (n) => { n.listChildren().forEach(go); n.dispose(); }; go(find(d, s.node)); },
  extras(d, s) { const n = find(d, s.node); const x = { ...n.getExtras() }; for (const [k, v] of Object.entries(s.set || {})) x[k] = v; for (const k of s.remove || []) { if (!(k in x)) throw new Error(`附加資料沒有 ${k}`); delete x[k]; } n.setExtras(x); },
  material(d, s) { const list = d.getRoot().listMaterials().filter((m) => m.getName() === s.from || m.getExtras().from === s.from); if (!list.length) throw new Error(`沒有材質 ${s.from}`); const only = s.node && find(d, s.node); for (const m of list) { if (!only) { m.setName(s.to); if (s.lib) m.setExtras({ ...m.getExtras(), lib: s.lib }); continue; } const c = m.clone().setName(s.to).setExtras({ ...m.getExtras(), ...(s.lib && { lib: s.lib }) }); for (const { node } of nodes(d, [only])) for (const p of node.getMesh()?.listPrimitives() || []) if (p.getMaterial() === m) p.setMaterial(c); } },
  // 一個節點變成會動的：指定轉軸，網格留在原地
  joint(d, s) { const n = find(d, s.node); const old = extra(n, 'pivot'); const at = s.at || old || n.getWorldTranslation(); const t = n.getTranslation(); const dx = at.map((x, i) => x - t[i]); if (n.listChildren().length && dx.some((x) => Math.abs(x) > 1e-6)) throw new Error('有子節點的不能搬轉軸'); if (n.getMesh() && dx.some((x) => Math.abs(x) > 1e-9)) move(d, n.getMesh(), [...I.slice(0, 12), -dx[0], -dx[1], -dx[2], 1]); if (s.to) n.setName(s.to); const axis = s.axis || extra(n, 'axis'); const len = Math.hypot(...(axis || [0])); if (s.slide && !(len > 0 && s.min < s.max)) throw new Error('會滑動的要寫 axis（往哪個方向滑）和 min、max（公尺，min 比 max 小）'); const { slide, ...x } = n.getExtras(); n.setTranslation(at).setExtras({ ...x, pivot: at, axis: s.slide ? axis.map((v) => v / len) : axis, min: s.min, max: s.max, rate: s.rate ?? 0, ...(s.slide && { slide: true }) }); },
  // 整個節點搬幾公尺，接點不動。只搬其中幾塊：寫 pick（方塊，和 split 的整塊挑一樣），搬完還在同一片裡，不多節點也不多畫一次；要變成自己的節點，先用 split 的 by: "lump"
  move(d, s) { const n = find(d, s.node); needMesh(n); if (kindOf(s.node) === 'root') throw new Error(`${s.node} 是原型，搬了每一座都會跟著跑：要搬砲座，用 part 或差分的 move`); if (s.pick) { shiftLumps(n, s.pick, s.by); return; } if (n.listChildren().length || n.getExtras().pivot) throw new Error('有子節點或有轉軸的不能搬'); move(d, n.getMesh(), [...I.slice(0, 12), ...s.by, 1]); },
  merge(d, s) { const list = s.nodes.map((n) => find(d, n)); for (const n of list) needMesh(n); if (list.some((n) => n.listChildren().length)) throw new Error('有子節點的不能合併'); const host = d.createNode(s.to).setMesh(d.createMesh(s.to)); list[0].getParentNode().addChild(host); for (const n of list) { move(d, n.getMesh(), n.getMatrix()); for (const p of n.getMesh().listPrimitives()) host.getMesh().addPrimitive(p); n.dispose(); } },
  // 照材質、整塊挑、或照平面拆開。平面切的斷口會封起來；整塊挑的沒有斷口，沒挑到的留在原來那個節點
  split(d, s) { const n = find(d, s.node); needMesh(n); const par = n.getParentNode(); if (s.by === 'material') { for (const [name, mats] of Object.entries(s.into)) { const m = d.createMesh(name); for (const p of n.getMesh().listPrimitives()) if (mats.includes(p.getMaterial().getExtras().from || p.getMaterial().getName())) { n.getMesh().removePrimitive(p); m.addPrimitive(p); } if (!m.listPrimitives().length) throw new Error(`${name} 一片都沒分到`); par.addChild(d.createNode(name).setMesh(m).setTranslation(n.getTranslation())); } if (!n.getMesh().listPrimitives().length) n.dispose(); } else if (s.by === 'lump') pickOut(d, n, s); else planes(d, n, s); },
  // 拿掉擺放表裡的砲座：主砲從船身切出來、自己會轉以後，表裡那一筆就是重複的。其餘的代號不變
  unmount(d, s) { const L0 = find(d, 'LOD0') || find(d, 'CLOSE'); const list = mountsOf(L0.getExtras()); for (const id of s.ids) if (!list.some((q) => q.id === id)) throw new Error(`沒有砲座 ${id}；現有的是 ${list.map((q) => q.id).join('、') || '（沒有）'}`); L0.setExtras({ ...L0.getExtras(), mounts: list.filter((q) => !s.ids.includes(q.id)) }); },
  // 遠距層照最細那一層重做：這裡只記下來，全部步驟套完、顏色烘好以後才做，不管寫在第幾步。差分自己寫了就用差分的，沒寫就照母檔的面數、用差分改過的樣子做
  far(d, s, ctx, lib) { if (lib.far?.from === lib.from) throw new Error('一份修補只能寫一次'); if (!s.lods.length || s.lods.some((n, i) => !(n >= 12) || (i && n >= s.lods[i - 1]))) throw new Error('lods 要由多到少，例如 [16000, 4400]'); lib.far = { ...s, from: lib.from }; },
  // 換成零件庫那一份：swap＝某一種原型全部換；mounts＝指名的那幾座（沒寫位置就留在原位），沒有的代號就是新加的。其餘的砲不動
  part(d, s, ctx, lib) { usePart(d, 'LOD0', s, s.nodes, lib); },
  anchors(d, s, ctx, lib) { for (const c of Object.values(s.chunks || {})) if (c.shapes) for (const n of c.nodes) if (!find(d, n)) lib.grown.set(n, () => [...shapes(c.shapes).values()]); const chunks = addAnchors(d, find(d, 'LOD0'), s, ctx(d)); if (Object.keys(chunks).length) { const L0 = find(d, 'LOD0'); L0.setExtras({ ...L0.getExtras(), chunks: { ...extra(L0, 'chunks'), ...chunks } }); } },
};
function pickOut(d, node, s) {
  for (const k of ['keep', 'cap', 'maxOpen']) if (s[k] !== undefined) throw new Error(`整塊挑不用寫 ${k}（沒有斷口，沒挑到的留在 ${s.node}）`);
  const got = pickLumps(node, s.into); const prims = node.getMesh().listPrimitives(); const cut = prims.map(() => new Set()); const par = node.getParentNode();
  for (const [name, list] of Object.entries(got)) { const m = d.createMesh(name); for (const [n, p] of prims.entries()) { const t = list.flatMap((l) => l.tris.filter(([k]) => k === n).map(([, i]) => i)).sort((a, b) => a - b); if (!t.length) continue; t.forEach((i) => cut[n].add(i)); m.addPrimitive(subset(d, p, t)); } par.addChild(d.createNode(name).setMesh(m).setMatrix(node.getMatrix())); }
  for (const [n, p] of prims.entries()) { if (!cut[n].size) continue; const rest = Array.from({ length: primTris(p) }, (_, i) => i).filter((i) => !cut[n].has(i)); node.getMesh().removePrimitive(p); if (rest.length) node.getMesh().addPrimitive(subset(d, p, rest)); } if (!node.getMesh().listPrimitives().length) node.dispose();
}
// 換砲時的高度。零件庫的原點在座底；經典版的不一定：陽炎的表記的是耳軸（直接換會浮起來），大和的原點在甲板、砲圍往下埋 0.9 公尺。所以拿掉舊砲之後，在舊砲的底和它的原點之間找朝上的面，挑離原點最近的，把新砲放在那上面
const SAME = 0.05; const SEAT = 0.5; const AROUND = 2.5; // 公尺：原點離甲板 5 公分內就不動；找甲板時上下各多找多少；舊砲畫在船身裡時，離砲座多近的塊算它的
function oldFoot(d, q, drop) {
  const n = find(d, `part_${q.part}`); if (n) return q.at[1] + bbox(triangles(n)).lo[1]; let lo = Infinity;
  for (const name of drop || []) { const o = find(d, name); if (o?.getMesh()) for (const l of lumpsOf(o)) if (Math.hypot((l.lo[0] + l.hi[0]) / 2 - q.at[0], (l.lo[2] + l.hi[2]) / 2 - q.at[2]) < AROUND) lo = Math.min(lo, l.lo[1]); } return Number.isFinite(lo) ? lo : null;
}
function deckUnder(t, [x, y, z], foot) { // 那一點上朝上的面裡，在舊砲範圍內、離原點最近的那一個；都不在範圍內就回傳最近的，給錯誤訊息用
  const [lo, hi] = [Math.min(foot, y) - SEAT, y + SEAT]; let best = null; for (let i = 0; i < t.length; i += 9) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.slice(i, i + 9); const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (det > -1e-9) continue; const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det; const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const h = u * ay + v * by + (1 - u - v) * cy; if (best === null || Math.abs(h - y) < Math.abs(best - y)) best = h; } return { h: best, ok: best !== null && best >= lo && best <= hi };
}
function seat(d, R, list, foot, lib, part) {
  if (!list.length) return; const lo = bbox(partSoups(part, 0).flatMap((s) => s.p)).lo[1]; const t = Array.from(triangles(R)); const bad = [];
  for (const q of list) { const done = lib.seats.get(q.id); if (done !== undefined) { q.at = [q.at[0], done, q.at[2]]; continue; } const y = foot.get(q.id); const own = '。看圖確認後，在 mounts 裡替它寫 at'; // 近景照平常版的高度，兩邊才一樣
    if (lo > 0.05) { bad.push(`${q.id}：零件最低的地方比自己的原點高 ${cm(lo)} 公尺，原點不在座底`); continue; } if (y === null) { bad.push(`${q.id}：找不到它的舊砲，量不出原來的座底${own}`); continue; } const { h, ok } = deckUnder(t, q.at, y);
    if (!ok) { bad.push(`${q.id}：舊砲從 ${cm(Math.min(y, q.at[1]))} 到 ${cm(q.at[1])}，${h === null ? '那裡沒有甲板' : `最近的甲板在 ${cm(h)}，差超過 ${SEAT} 公尺`}${own}`); continue; } if (Math.abs(h - q.at[1]) > SAME) q.at = [q.at[0], r(h, 3), q.at[2]]; lib.seats.set(q.id, q.at[1]); }
  if (bad.length) throw new Error(`換砲後高度對不上：${bad.join('；')}`);
}
// 把擺放表改寫成清單（代號不變），指名的換成零件庫的原型；沒人用的舊原型拿掉。平常版與近景各做一次
function usePart(d, root, s, drop, lib) {
  const { e: pe, p } = lib.get(s.part); const R = find(d, root); const list = mountsOf(R.getExtras()); const name = `part_${pe.id}`; const facts = { part: pe.id, arc: p.yaw ? [p.yaw.min, p.yaw.max] : null, ...(elevOf(p) && { elev: elevOf(p) }), muzzles: (p.guns || []).map((g) => g.at.map((x, i) => x + g.muzzle[i])) };
  if (!s.swap && !s.mounts?.length) throw new Error('要寫 swap（換掉哪一種原型）或 mounts（換哪幾座）'); if (s.swap && !list.some((q) => q.part === s.swap)) throw new Error(`沒有砲座用到原型 ${s.swap}；現在用的是 ${[...new Set(list.map((q) => q.part))].join('、') || '（沒有）'}`);
  if (lib.baked && !drop?.length) throw new Error('舊砲畫在船身裡（bakedMounts），直接換會疊成兩份：先用 split 把舊砲切出來，再寫進 nodes 一起拿掉');
  if (find(d, name) && !lib.fresh.has(`${root}|${name}`)) throw new Error(`原檔已經有 ${name}，和零件庫的 ${pe.ref} 撞名`);
  const auto = list.filter((q) => { const m = s.mounts?.find((x) => x.id === q.id); return !m?.at && (m || q.part === s.swap); }); const foot = new Map(auto.map((q) => [q.id, oldFoot(d, q, drop)]));
  if (s.swap) for (const q of list) if (q.part === s.swap) { delete q.arc; delete q.elev; Object.assign(q, facts); }
  for (const { zone, ...m } of s.mounts || []) { const q = list.find((x) => x.id === m.id); if (!q && !m.at) throw new Error(`砲座 ${m.id} 原檔沒有；要新加就寫 at`); const o = q || { yaw: 0 }; if (zone) { o.zone = zone; delete o.loose; } if (q) { delete q.arc; delete q.elev; } if (!q) list.push(o); Object.assign(o, facts, m); }
  for (const n of drop || []) { if (!find(d, n)) throw new Error(`${root === 'CLOSE' ? '近景' : '原檔'}找不到節點 ${n}`); DO.drop(d, { node: n }); }
  seat(d, R, auto, foot, lib, p);
  proto(d, root, pe, p, lib); R.setExtras({ ...R.getExtras(), mounts: list }); prune(d, R);
}
// 原型放一份；沒有人擺的原型拿掉
function proto(d, root, pe, p, lib) { const name = `part_${pe.id}`; if (find(d, name)) return; lib.fresh.add(`${root}|${name}`); lib.protos.set(name, () => partSoups(p, 0, true)); d.getRoot().listScenes()[0].addChild(d.createNode(name).setMesh(meshOf(d, name, partSoups(p, 0, root === 'CLOSE'))).setExtras({ part: pe.id })); }
function prune(d, R) { const used = new Set(placesOf(R.getExtras()).map(([id]) => `part_${id}`)); for (const n of [...roots(d)]) if (n.getName().startsWith('part_') && !used.has(n.getName())) n.dispose(); }
// 匯入的船當母檔：variant.json 的動作套在擺放表、砲塔節點與接點上，寫法和自己做的船的差分一樣。平常版與近景各做一次；L.at 記住平常版算好的位置
const both = (x, fn) => [x, x.low].filter(Boolean).forEach(fn); // 同代號換成第 5 級的，平常版仍用原來那一個（low）
function vary(d, root, L, deck, lib) {
  const R = find(d, root); const near = root === 'LOD0'; const { v, e } = L; const miss = (what, id) => { throw new Error(`${what} ${id}：母檔沒有。現有的砲座是 ${mountsOf(R.getExtras()).map((q) => q.id).join('、') || '（沒有）'}`); };
  const place = (key) => { const id = key.replace(/^(mount|turret|part):/, ''); if (mountsOf(R.getExtras()).some((q) => q.id === id)) return { id, mount: true }; const x = lib.items.get(id); if (x && !(near && x.gone)) return { id, item: x }; const n = find(d, id); return n && ['turret', 'axis'].some((q) => n.getExtras()[q]) ? { id, node: n } : null; };
  const table = (id, fn) => { if (lib.baked && !find(d, `part_${mountsOf(R.getExtras()).find((q) => q.id === id).part}`)) throw new Error(`砲座 ${id} 畫在船身裡（bakedMounts），只改擺放表的話，圖上的砲不會動：在 steps 用 split 切出來、drop 拿掉，再 unmount`); const list = mountsOf(R.getExtras()); fn(list.find((q) => q.id === id), list); R.setExtras({ ...R.getExtras(), mounts: list }); };
  for (const key of v.remove || []) {
    const [k, id] = key.includes(':') ? key.split(':') : ['part', key]; if (k === 'breach' || k === 'drop') { if (!near) continue; const at = k === 'drop' ? 'drops' : 'breaches'; const { [id]: old, ...rest } = extra(R, at) || {}; if (!old) miss('拿掉', key); const { [at]: _, ...x } = R.getExtras(); R.setExtras({ ...x, ...(Object.keys(rest).length && { [at]: rest }) }); continue; } if (k === 'zone' || k === 'point') { if (!near) continue; const n = find(d, k === 'zone' ? `zone_${id}` : id); if (!n) miss('拿掉', key); n.dispose(); continue; }
    const at = place(key); if (!at) miss('拿掉', key); if (at.mount) table(id, (q, list) => list.splice(list.indexOf(q), 1)); else if (at.node) DO.drop(d, { node: id }); else if (near) at.item.gone = true;
  }
  for (const [a, b] of Object.entries(v.replace || {})) { const at = place(a); const part = b.replace(/^part:/, ''); if (!at) miss('換掉', a); if (at.mount) { table(at.id, () => {}); usePart(d, root, { part, mounts: [{ id: at.id }] }, null, { ...lib, baked: false }); } else if (at.node) { const n = at.node; const x = n.getExtras(); const t = { id: at.id, part, at: n.getTranslation(), yaw: x.base || 0, zone: x.zone, magazine: x.magazine, ...(x.min !== undefined && x.max !== undefined && { arc: [x.min, x.max] }) }; DO.drop(d, { node: at.id }); lib.turret(d, root, t); } else if (near) both(at.item, (q) => { q.part = part; }); }
  for (const [a, m] of Object.entries(v.move || {})) { const at = place(a); if (!at) miss('移動', a); const go = (p) => p.map((x, i) => r(x + m[i], 4)); if (at.mount) table(at.id, (q) => { q.at = go(q.at); }); else if (at.node) { const x = at.node.getExtras(); at.node.setTranslation(go(at.node.getTranslation())); if (x.pivot) at.node.setExtras({ ...x, pivot: go(x.pivot) }); } else if (near) both(at.item, (q) => { q.at = go(q.at); }); }
  for (const { to = 'detail', part, ...a } of v.add || []) {
    if (near) { if (place(a.id)) throw new Error(`加上已經有的 ${a.id}`); L.at ||= {}; L.at[a.id] = resolveAt(a.at, deck).map((x) => r(x, 4)); } const at = L.at[a.id];
    if (to === 'mounts') usePart(d, root, { part, mounts: [{ yaw: 0, ...a, at }] }, null, { ...lib, baked: false }); else if (to === 'turrets') lib.turret(d, root, { yaw: 0, ...a, part, at }); else if (near) lib.items.set(a.id, { ...a, part, at, level: 3 });
  }
  if (near) note(lib, L.details); if (near) for (const x of pick(L.details, lib.level)) { const had = lib.items.get(x.id); if (had && had.level >= x.level) throw new Error(`detail/${x.level}.json 的 ${x.id} 和已經有的零件同代號。要換掉母檔的，用 variant.json 的 replace`); if (!had && place(x.id)) throw new Error(`detail/${x.level}.json 的 ${x.id} 和砲座同代號`); lib.items.set(x.id, { ...x, at: resolveAt(x.at, deck).map((q) => r(q, 4)), low: lowOf(x, L.details, deck) || (had?.gone ? null : had) }); }
}
const note = (lib, list) => { for (const x of list) lib.ids.set(x.id, Math.min(x.level, lib.ids.get(x.id) ?? Infinity)); }; // 全部等級的細節零件代號 → 最低在第幾級
const lowOf = (x, list, deck) => { const q = x.level >= CLOSE_LEVEL && pick(list, CLOSE_LEVEL - 1).find((y) => y.id === x.id); return q ? { ...q, at: resolveAt(q.at, deck).map((v) => r(v, 4)) } : null; };
// 不是差分的匯入船：自己的 detail/3～5.json，修補全部套完才放（甲板高要從切好的船殼量）
function ownItems(d, L, ctx, lib) {
  if (![3, 4, 5].some((l) => lib.repo?.json(L.e, `detail/${l}.json`))) return; const list = details(lib.repo, L.e); const { deck } = ctx(d); const ids = new Set(mountsOf(find(d, 'LOD0').getExtras()).map((q) => q.id));
  note(lib, list); for (const x of pick(list, lib.level)) { if (ids.has(x.id) || find(d, x.id)) throw new Error(`${L.e.ref} detail/${x.level}.json 的 ${x.id} 和砲座或節點同代號`); lib.items.set(x.id, { ...x, at: resolveAt(x.at, deck).map((q) => r(q, 4)), low: lowOf(x, list, deck) }); }
}
// 差分加的細節零件：原型一份、擺放表加幾筆。第 5 級的只放近景
function putItems(d, root, lib) {
  const R = find(d, root); const was = R.getExtras().placed; const placed = structuredClone(typeof was === 'string' ? JSON.parse(was) : was || {}); const off = new Map(); // 會掉的不進擺放表，各自一個節點
  const has = (n) => { const x = lib.items.get(n); return x && !x.gone ? x : null; }; const falls = fallsOf(lib.drops, { known: (n) => has(n) || (lib.ids.has(n) && !lib.items.has(n)), low: (n) => { const x = has(n); return x ? x.level < CLOSE_LEVEL || x.low : lib.ids.get(n) < CLOSE_LEVEL; } });
  for (const top of lib.items.values()) { const x = root === 'LOD0' && top.level >= CLOSE_LEVEL ? top.low : top; if (top.gone || !x) continue; const { e: pe, p } = lib.get(x.part); if (find(d, `part_${pe.id}`) && !lib.fresh.has(`${root}|part_${pe.id}`)) throw new Error(`原檔已經有 part_${pe.id}，和零件庫的 ${pe.ref} 撞名`); if (falls.has(top.id)) { const id = falls.get(top.id); (off.get(id) || off.set(id, []).get(id)).push(...partSoups(p, 0, root === 'CLOSE').map((s) => moved({ ...s, p: x.scale ? s.p.map((v) => v * x.scale) : s.p }, x.at, x.yaw || 0))); continue; } proto(d, root, pe, p, lib); (placed[pe.id] ||= []).push([...x.at, x.yaw || 0, ...(x.scale ? [x.scale] : [])]); }
  for (const [id, soups] of off) { const n = dropHome(d, R, id, lib.drops[id]); n.setMesh(meshOf(d, n.getName(), soups)); lib.fresh.add(`${root}|${n.getName()}`); }
  R.setExtras({ ...R.getExtras(), ...(Object.keys(placed).length && { placed }) }); prune(d, R);
}
// 頂點顏色在這種模型是漆色，不是「陰影、髒污、磨損」：新放進來的零件只留陰影，寫成灰階
function grey(n) { for (const p of n.getMesh().listPrimitives()) { const c = p.getAttribute('COLOR_0'); const v = []; for (let i = 0; i < c.getCount(); i++) { c.getElement(i, v); c.setElement(i, [v[0], v[0], v[0], 1]); } } }
const finishParts = (d, root, box, e, lib) => { for (const { node: n } of [...nodes(d)]) if (lib.fresh.has(`${root}|${n.getName()}`)) { bakeColor(d, n, { reach: 1, rays: 16 }); if (e.spec.flags?.vertexPaint) for (const { node: x } of nodes(d, [n])) if (x.getMesh()) grey(x); } };
// 有寫 keep（原來那一片留著平常畫）塊才預設不畫；沒寫 keep 就是真的拆開，塊照常畫
// 切成幾塊：pieces 是 { 名字: [ {axis, min, max}… ] }。原來合併好的那一片改名留著（平常畫它），塊放在旁邊預設不畫
function planes(d, node, s) {
  const src = node.getMesh().listPrimitives().map((p) => ({ mat: p.getMaterial(), names: p.listSemantics(), tris: flatten(p, node.getMatrix()) })); const total = src.reduce((t, x) => t + x.tris.length, 0); let open_ = 0; const host = node.getParentNode();
  for (const [name, slabs] of Object.entries(s.into)) {
    let list = src; let caps = []; // 一刀一刀切，切完馬上封口再切下一刀，兩個斷口才接得起來
    for (const c of slabs) { const edges = { min: [], max: [] }; const cut = (t) => { const q = slab(t, c.axis, c.min, c.max); for (const k of ['min', 'max']) for (const e of q.edges[k]) edges[k].push(e); return q.tris; }; list = list.map((x) => ({ ...x, tris: cut(x.tris) })); caps = cut(caps);
      for (const k of ['min', 'max']) if (edges[k].length) { const q = cap(edges[k], c.axis, k); open_ += q.open; for (let i = 0; i < q.p.length; i += 9) caps.push([0, 3, 6].map((o) => ({ POSITION: q.p.slice(i + o, i + o + 3) }))); } }
    list = list.filter((x) => x.tris.length); if (!list.length) throw new Error(`切塊 ${name} 是空的`); const mesh = d.createMesh(name); for (const x of list) mesh.addPrimitive(prim(d, x.tris, x.names, x.mat));
    if (caps.length) { const g = shade(caps.flatMap((t) => t.flatMap((p) => p.POSITION))); const first = list[0]; const tr = []; for (let i = 0; i < g.idx.length; i += 3) tr.push([0, 1, 2].map((k) => { const v = g.idx[i + k]; return Object.fromEntries(first.names.map((q) => [q, q === 'POSITION' ? g.pos.slice(v * 3, v * 3 + 3) : q === 'NORMAL' ? g.nrm.slice(v * 3, v * 3 + 3) : new Array(first.tris[0][0][q].length).fill(q.startsWith('COLOR') ? 1 : 0.5)])); })); mesh.addPrimitive(prim(d, tr, first.names, material(d, s.cap || 'metal', 'metal-bare'))); }
    host.addChild(d.createNode(name).setMesh(mesh).setExtras(s.keep ? { piece: true } : {}));
  }
  if (s.keep) { node.setName(s.keep); node.getMesh().setName(s.keep); } else node.dispose(); if (s.maxOpen !== undefined ? open_ > s.maxOpen : open_) throw new Error(`切開 ${s.node} 有 ${open_} 處斷口接不成圈（原來的網格沒封閉）；確認看不出來再寫 maxOpen`); return total;
}
function prim(d, tris, names, mat) { const out = d.createPrimitive().setMaterial(mat); const b = d.getRoot().listBuffers()[0]; const ids = new Map(); const v = []; const idx = []; for (const t of tris) for (const p of t) { const k = names.map((s) => p[s].map((x) => x.toFixed(5)).join()).join('|'); let i = ids.get(k); if (i === undefined) { i = v.length; ids.set(k, i); v.push(p); } idx.push(i); } for (const s of names) { const z = v[0][s].length; out.setAttribute(s, d.createAccessor().setType(z === 1 ? 'SCALAR' : `VEC${z}`).setArray(new Float32Array(v.flatMap((p) => p[s]))).setBuffer(b)); } return out.setIndices(d.createAccessor().setType('SCALAR').setArray(v.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)).setBuffer(b)); }
// 分區可以寫比例：甲板高從船殼量
const context = (type) => (d) => { const L0 = find(d, 'LOD0'); const boat = type === 'ship' || type === 'sub'; const h = (boat && find(d, 'hull')) || L0; let line = null; // 船殼沒有獨立一片的：甲板高照原檔的甲板表，不照最高的東西
  const t = triangles(h, { deep: h === L0 }); const b = bbox(t); let rows = null; return { dims: { length: b.size[2], beam: b.size[0] }, deck: (z) => { if (boat && h === L0) { line ||= deckLine(extra(L0, 'layout'), '這艘'); return line(z); } rows ||= sections(t, Array.from({ length: 25 }, (_, i) => b.lo[2] + (b.size[2] * i) / 24), [0]); let i = 1; while (i < rows.length - 1 && rows[i].z < z) i++; const [p, q] = [rows[i - 1], rows[i]]; return p.deckY + ((q.deckY - p.deckY) * Math.min(1, Math.max(0, (z - p.z) / (q.z - p.z)))); } }; };
// 固定的整理：材質名稱、節點名稱、貼圖座標對調（經典版整艘貼圖在 UV0，這裡在 UV1）
function standard(d, type) {
  const map = NAMES.classicMaterials; const lost = d.getRoot().listMaterials().map((m) => m.getName()).filter((n) => !map[n]); if (lost.length) throw new Error(`經典版的材質沒有對照，加進 names.json 的 classicMaterials：${lost.join('、')}`); for (const m of d.getRoot().listMaterials()) { const old = m.getName(); m.setName(map[old]).setExtras({ ...m.getExtras(), from: old }); for (const i of [m.getBaseColorTextureInfo(), m.getNormalTextureInfo(), m.getMetallicRoughnessTextureInfo(), m.getEmissiveTextureInfo(), m.getOcclusionTextureInfo()]) if (i) i.setTexCoord(i.getTexCoord() === 0 ? 1 : 0); }
  for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const [a, b] = [p.getAttribute('TEXCOORD_0'), p.getAttribute('TEXCOORD_1')]; if (!a) continue; p.setAttribute('TEXCOORD_1', a).setAttribute('TEXCOORD_0', b || null); if (!p.getMaterial().getBaseColorTexture()) p.setAttribute('TEXCOORD_1', null); }
  for (const { node, name } of nodes(d)) { const to = NAMES.classicNodes[name] || (/^[TS]\d+(g\d)?m$/.test(name) ? `${name.slice(0, -1)}_m` : null); if (to) { node.setName(to); node.getMesh()?.setName(to); } }
  for (const n of roots(d)) if (n.getName().startsWith('part_')) n.setExtras({ ...n.getExtras(), part: n.getName().slice(5) });
}
export async function buildClassic(repo, e, opt = {}) {
  const chain = opt.patch ? [{ e, patch: opt.patch }] : classicChain(repo, e); const { e: root, patch } = chain[0]; const bad = validate('patch', patch, `${root.ref} patch.json`); if (bad.length) throw new Error(bad.join('\n')); const log = []; const file = (n) => opt.files?.[n] || path.join(root.dir, `${n}.glb`); const d = await open(file('source')); const now = state(d, 'LOD0'); if (!now) throw new Error(`${root.ref} 的原檔沒有 LOD0`); const L0 = find(d, 'LOD0'); standard(d, patch.type);
  const ctx = context(patch.type); const lib = { get: (id) => partOf(repo, id, lib.pack), pack: e.pack, fresh: new Set(), seats: new Map(), baked: e.spec.flags?.bakedMounts, items: new Map(), level: e.spec.level, repo, protos: new Map(), turrets: new Map(), grown: new Map(), ids: new Map() }; const warn = [];
  lib.turret = (doc, on, t) => { const { e: pe, p } = lib.get(t.part); if (find(doc, t.id)) throw new Error(`已經有砲塔 ${t.id}`); turretNode(doc, find(doc, on), { ...t, part: pe.id }, p, on === 'CLOSE'); lib.fresh.add(`${on}|${t.id}`); lib.turrets.set(t.id, (x, par) => turretNode(x, par, { ...t, part: pe.id }, p, true)); };
  const run = async (doc, steps, name, start) => { // 對不上就不做這一步，把全部的錯一次列完
    const errs = [...start]; for (const [i, s] of steps.entries()) {
      const where = `${name}第 ${i + 1} 步（${s.do}）`; const miss = TARGET[s.do](s).map((n) => { const w = s.expect && (s.expect.tris !== undefined ? s.expect : s.expect[n]); return expect(doc, n === 'LOD0' && !find(doc, n) ? 'CLOSE' : n, w, where); }).filter(Boolean); if (miss.length) { errs.push(...miss); continue; }
      try { if (s.do === 'include') await include(repo, lib.from, doc, s, opt); else DO[s.do](doc, s, ctx, lib); log.push(`${where}：${s.why}`); } catch (x) { errs.push(`${where}：${x.message}`); }
    } if (errs.length) { const x = new Error(`匯入停下來，${errs.length} 步對不上原檔：\n${errs.join('\n')}`); x.errors = errs; throw x; }
  };
  const vary1 = (doc, on, L) => { try { vary(doc, on, L, L.v.add?.length || L.details.length ? ctx(d).deck : null, lib); return []; } catch (x) { return [`${L.e.ref} variant.json${on === 'CLOSE' ? '（近景）' : ''}：${x.message}`]; } };
  for (const L of chain) { // 母檔的修補 → 每一層差分的動作與修補；程式在那一層全部套完以後跑
    lib.from = L.e; lib.pack = L.e.pack; L.seats = lib.seats = new Map(); await run(d, L.patch ? L.patch.steps : L.v.steps || [], `${L.e.ref} ${L.patch ? '修補' : '差分 steps '}`, L.patch ? [] : vary1(d, 'LOD0', L));
    const prog = path.join(repo?.root || '.', 'tools/models/patches', `${L.e.id}.mjs`); if (!opt.partial && L.patch) ownItems(d, L, ctx, lib); if (!opt.partial && fs.existsSync(prog)) { const P = await import(pathToFileURL(prog)); L.close = P.close; L.wreck = P.wreck; await P.default?.(d, { state, find, expect }); } // 只套前幾步時不跑：它要的節點可能還沒改好
  }
  const progs = chain.filter((L) => L.close && !opt.noClose).map((L) => ({ ref: L.e.ref, close: L.close })); const copy = progs.length && !fs.existsSync(file('source-close')) ? copyNear(d) : null;
  lib.drops = opt.partial || opt.whole ? {} : extra(L0, 'drops') || {}; if (chain.length > 1 || lib.items.size || Object.values(lib.drops).some((x) => x.items)) putItems(d, 'LOD0', lib);
  tintBase(d, repo); turrets(d); hang(d); log.push(...takeOff(d, 'LOD0', lib.drops)); const odd = [...new Set([...nodes(d)].map((n) => n.name).filter((n) => !kindOf(n)))]; if (odd.length && !opt.partial) throw new Error(`${e.ref} 還有 ${odd.length} 個不認得的節點，在 patch.json 改名、合併或拿掉：${odd.join('、')}`); const box = bbox(bodyTris(L0)); fillUv(d, box, UV0[patch.type]); finishParts(d, 'LOD0', box, e, lib); if (!opt.quick) for (const n of roots(d)) if (!has(n)) bakeColor(d, n, { reach: Math.max(1, box.size[2] * 0.03), rays: 16 }); if (!opt.quick) fillColor(d, e.spec.flags?.vertexPaint);
  if (lib.far && !opt.noFar) { for (const l of await remake(d, lib.far.lods, { one: lib.far.one })) log.push(`${e.ref} ${l.name} 重做：${l.tris} 個三角形${l.bars ? `，${l.bars} 根細長的換成柱子` : ''}${l.moved ? `，${l.moved} 塊貼回去` : ''}${l.floating ? `，拿掉 ${l.floating} 個飄著的三角形` : ''}`); fillUv(d, box, UV0[patch.type]); }
  const again = async (x) => { // 近景跟著換：母檔的 part；差分的動作、part、unmount，切改網格的另外寫 closeSteps
    if (!find(x, 'CLOSE')) throw new Error(`${e.ref} 的近景沒有 CLOSE`); for (const L of chain) {
      lib.from = L.e; lib.pack = L.e.pack; lib.seats = L.seats; const odd2 = ((L.patch || L.v).closeSteps || []).filter((s) => NOT_NEAR.includes(s.do)); if (odd2.length) throw new Error(`${L.e.ref} 的 closeSteps 不能寫 ${odd2[0].do}：換砲、接點、轉軸寫在 steps，近景自動跟著做`); if (L.patch) { const cut = [...new Set(L.patch.steps.map((s) => s.do))].filter((k) => ['split', 'merge', 'drop', 'move'].includes(k)); if (cut.length && !L.patch.closeSteps) warn.push(`${L.e.ref} 的 steps 改了平常版的網格（${cut.join('、')}），近景沒有跟著改：要改寫在 closeSteps，看過不用改就寫空的 []`); await run(x, L.patch.closeSteps || [], `${L.e.ref} closeSteps `, []); } if (L.v) { const cut = (L.v.steps || []).filter((s) => !['part', 'unmount', 'anchors', 'include', 'far'].includes(s.do)); if (cut.length && !L.v.closeSteps) throw new Error(`${L.e.ref} 的 steps 改了網格（${cut.map((s) => s.do).join('、')}），母檔有近景：近景要做什麼寫在 closeSteps，不用改就寫空的 []`); await run(x, L.v.closeSteps || [], `${L.e.ref} 差分 closeSteps `, vary1(x, 'CLOSE', L)); }
      for (const s of (L.patch || L.v).steps || []) { if (s.do === 'part') try { usePart(x, 'CLOSE', s, s.closeNodes || s.nodes, lib); } catch (y) { throw new Error(`${L.e.ref} 的近景換零件（${s.part}）：${y.message}`); } if (s.do === 'unmount' && L.v) DO.unmount(x, s); }
    } if (opt.partial) return; const made = mirror(d, x, { baked: lib.baked, grown: lib.grown, later: true }); prune(x, find(x, 'CLOSE')); await detailed(x, 'import'); refuse(strays(d, x)); made.forEach((p) => added.add(p));
  };
  // 殘骸：經典版另一個檔，不會跟著平常版改。搬過、拿掉過的零件寫在 wreckSteps；要補的東西寫在修補程式的 wreck。都沒寫就和原檔一模一樣
  const wrecked = async (x) => {
    for (const L of chain) { const { wreckSteps: list = [] } = L.patch || L.v; lib.from = L.e; lib.pack = L.e.pack; const no = list.find((s) => NOT_NEAR.includes(s.do)); if (no) throw new Error(`${L.e.ref} 的 wreckSteps 不能寫 ${no.do}：殘骸沒有接點、轉軸與擺放表，只能切、搬、合併、拿掉、換材質`); await run(x, list, `${L.e.ref} wreckSteps `, []); }
    if (!opt.partial) for (const L of chain) await L.wreck?.(x, { state, find, expect });
  };
  // 近景的最後兩步：修補程式的 close、第 5 級的細節。新加的網格記下來，最後補陰影
  let added = new Set(); const detailed = async (x, from) => { added = progs.length ? await runClose(x, progs, { state, find, expect, from }, move) : added; if (chain.length > 1 || lib.items.size) putItems(x, 'CLOSE', lib); };
  const dup = async () => { const x = copy; turrets(x); hang(x); finer(x, { protos: lib.protos, turrets: lib.turrets.values() }); for (const n of [...lib.protos.keys(), ...lib.turrets.keys()]) lib.fresh.add(`CLOSE|${n}`); const all = !has(find(x, 'CLOSE')); await detailed(x, 'copy'); if (all) added = new Set([...nodes(x)].flatMap(({ node }) => node.getMesh()?.listPrimitives() || [])); return x; };
  const other = async (n) => { const near = n === 'source-close'; if (!(near && copy) && !fs.existsSync(file(n))) return null; const x = near && copy ? await dup() : await open(file(n)); if (x !== copy) standard(x, patch.type); if (near && !copy) await again(x); if (!near) await wrecked(x); tintBase(x, repo); fillUv(x, box, UV0[patch.type]); finishParts(x, 'CLOSE', box, e, lib); if (near && !opt.quick) shadeNew(x, added, { reach: Math.max(1, box.size[2] * 0.03), paint: e.spec.flags?.vertexPaint }); if (near) log.push(...takeOff(x, 'CLOSE', lib.drops).map((t) => `近景 ${t}`)); fillColor(x, e.spec.flags?.vertexPaint); flat(x); return x; }; // 近景與殘骸：名稱、材質、座標照同一套整理
  const closeDoc = opt.noClose ? null : await other('source-close'); const top = [...lib.items.values()].filter((x) => !x.gone && x.level >= CLOSE_LEVEL); if (top.length && !closeDoc && !opt.noClose) throw new Error(`${e.ref} 有第 5 級的細節（${top.map((x) => x.id).join('、')}），母檔沒有近景可以放：先寫在第 4 級`);
  if (!opt.noClose && (copy || !closeDoc) && chain.some((L) => (L.patch || L.v).closeSteps?.length)) throw new Error(`${e.ref} 寫了 closeSteps，可是沒有匯入的近景（source-close.glb）：由平常版加細的近景寫在 close`);
  const wreckDoc = await other('source-wreck'); for (const L of chain) { const q = L.patch || L.v; if (!wreckDoc && (q.wreckSteps?.length || L.wreck)) throw new Error(`${L.e.ref} 寫了殘骸的修補，可是沒有殘骸檔（source-wreck.glb）`); if (wreckDoc && !q.wreckSteps && !L.wreck && (q.steps || []).some((s) => s.do === 'move')) warn.push(`${L.e.ref} 的 steps 搬過平常版的零件，殘骸沒有跟著搬，換上殘骸時會跳：要搬寫在 wreckSteps，看過不用搬就寫空的 []`); }
  return { doc: d, closeDoc, closeFrom: closeDoc && (copy ? 'copy' : 'import'), wreckDoc, type: patch.type, params: { dims: { length: box.size[2] }, groundY: patch.groundY, closeCuts: patch.closeCuts || [] }, box, log, warn };
}
// 有些片有頂點顏色、有些沒有（大和的旗）：沒有的補成不改變顏色的值
function fillColor(d, paint) { for (const { node } of nodes(d)) { const list = node.getMesh()?.listPrimitives() || []; for (const p of list) if (!p.getAttribute('COLOR_0')) { const n = p.getAttribute('POSITION').getCount(); const v = paint ? [1, 1, 1, 1] : [1, 0, 0.5, 1]; p.setAttribute('COLOR_0', d.createAccessor().setType('VEC4').setArray(Uint8Array.from({ length: n * 4 }, (_, i) => Math.round(v[i % 4] * 255))).setNormalized(true).setBuffer(d.getRoot().listBuffers()[0])); } } }
const has = (n) => { let ok = false; const go = (x) => { if (x.getMesh()?.listPrimitives().some((p) => p.getAttribute('COLOR_0'))) ok = true; x.listChildren().forEach(go); }; go(n); return ok; }; // 原檔有頂點顏色的不重烘（大和的是漆色與陰影）
// 會轉的節點自己不掛網格，掛在下一層的 <名字>_m：網格壓縮會改掛著網格的那個節點的位置，轉軸就跑掉了
function hang(d) { for (const { node: n, name } of [...nodes(d)]) { const x = n.getExtras(); if (!x.axis || !n.getMesh()) continue; n.addChild(d.createNode(`${name}_m`).setMesh(n.getMesh())); n.setMesh(null); } }
// 近景與殘骸：有網格又有子節點的，壓縮時會多出沒名字的節點。位置沒動過的把子節點往上提一層，其餘的網格往下放一層
function flat(d) { for (const { node: n, name, parent } of [...nodes(d)]) { if (!n.getMesh() || !n.listChildren().length) continue; if (parent && same(n.getMatrix(), I) && !Object.keys(n.getExtras()).length) for (const c of n.listChildren()) parent.addChild(c); else { n.addChild(d.createNode(`${name}_m`).setMesh(n.getMesh())); n.setMesh(null); } } }
// 經典版的砲塔只記 turret／gun：補成轉軸格式
function turrets(d) { for (const { node: n, name } of nodes(d)) { const x = n.getExtras(); if (!turret(n) || x.axis) continue; if (x.turret) n.setExtras({ ...x, pivot: n.getTranslation().map((v) => r(v, 4)), axis: [0, 1, 0], min: x.min ?? -2.6, max: x.max ?? 2.6, rate: x.rate ?? 0.035, base: x.base || 0 }); else n.setExtras({ ...x, pivot: n.getTranslation().map((v) => r(v, 4)), axis: [1, 0, 0], min: x.min ?? -0.09, max: x.max ?? 0.78, rate: x.rate ?? 0.14 }); if (!find(d, `muzzle_${name.replace(/g(\d)$/, '_$1')}`) && x.gun) { const b = bbox(triangles(n)); const w = n.getWorldTranslation(); const m = n.getWorldMatrix(); const f = [-m[8], -m[9], -m[10]]; const L = Math.max(...[0, 1, 2].map((k) => Math.abs(f[k]) * Math.max(b.hi[k] - w[k], w[k] - b.lo[k]))); n.addChild(d.createNode(`muzzle_${name.replace(/g(\d)$/, '_$1')}`).setTranslation([0, 0, -r(L, 3)]).setExtras({ dir: [0, 0, -1] })); } } }
async function include(repo, e, d, s, opt) { // 從另一個模型帶節點過來（瑞鶴借翔鶴的船身）
  const from = repo.model(s.model, e.pack); if (from.ref === e.ref) throw new Error('不能借自己的'); if (repo.json(from, 'patch.json') && !fs.existsSync(path.join(from.dir, 'source.glb'))) throw new Error(`${from.ref} 還沒有 source.glb：先把它匯入好，才借得到`); const b = await buildClassic(repo, from, { quick: opt.quick, noClose: true, whole: true, noFar: !s.nodes.some((n) => /^LOD[1-9]$/.test(n)) }); for (const name of s.nodes) { const n = find(b.doc, name); if (!n) throw new Error(`${from.ref} 沒有節點 ${name}`); if (find(d, name)) throw new Error(`已經有 ${name}`); const map = copyToDocument(d, b.doc, [n], createDefaultPropertyResolver(d, b.doc)); const par = s.under ? find(d, s.under) : null; const c = map.get(n); if (par) par.addChild(c); else d.getRoot().listScenes()[0].addChild(c); } const [keep, ...more] = d.getRoot().listBuffers(); for (const a of d.getRoot().listAccessors()) a.setBuffer(keep); more.forEach((x) => x.dispose());
}
export { primTris, resolveAt };
