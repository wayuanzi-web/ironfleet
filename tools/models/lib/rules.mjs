// 整個 repo 的模型規則：來源齊不齊、有沒有把零件複製一份改名、名稱和材質對不對、鎖版清單。不需要重建模型就查得到的放這裡。
import fs from 'node:fs';
import path from 'node:path';
import { validate } from './format.mjs';
import { kindOf } from './names.mjs';
import { bbox, extra, find, nodes, roots, triangles } from './doc.mjs';
import { partOf, partSoups } from './build-own.mjs';
import { openEdges, volume } from './geom.mjs';
import { CLASSIC_PARTS, mountsOf } from './mounts.mjs';
import { bakedSizes } from './meta.mjs';
import { slab, cap } from './cut.mjs';
import { NAMES } from './names.mjs';
import { canon, r, sha } from './util.mjs';
import { dropParts } from './wear.mjs';
import { wreckRanges } from './wreck.mjs';
// 產生程式的雜湊：原檔是用哪一版程式做的
export const programHash = (root, id) => { const f = path.join(root, 'tools/models/make', `${id}.mjs`); return fs.existsSync(f) ? sha(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'), 16) : null; };
// 網格形狀的雜湊：不管放在哪裡、三角形順序、材質，只看形狀（取到公釐）
export function meshHash(p) { if (!p.length) return null; const b = bbox(p); const q = []; for (let i = 0; i < p.length; i += 9) { const v = [0, 3, 6].map((o) => [0, 1, 2].map((k) => Math.round((p[i + o + k] - b.lo[k]) * 1000)).join()); const m = [...v].sort()[0]; const s = v.indexOf(m); q.push([v[s], v[(s + 1) % 3], v[(s + 2) % 3]].join(' ')); } return { hash: sha(q.sort().join('|'), 16), tris: p.length / 9, size: b.size.map((x) => r(x, 3)) }; }
export function duplicates(list) { // list：[{ ref, hash, tris, size }]
  const bad = []; const warn = []; const near = (a, b) => Math.abs(a - b) <= 0.05 * Math.max(Math.abs(a), Math.abs(b), 1e-6);
  for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) { const [a, b] = [list[j], list[i]]; if (a.hash === b.hash) bad.push(`${a.ref} 和 ${b.ref} 的網格形狀一模一樣：只留一份，另一個改成引用`); else if (near(a.tris, b.tris) && a.size.every((x, k) => near(x, b.size[k]))) warn.push(`${a.ref} 和 ${b.ref} 很像（外框與三角形數差 5% 內），看一下是不是該共用`); } return { bad, warn };
}
export function repoRules(repo) {
  const bad = [...repo.problems]; const warn = []; const shapes = []; const run = (f) => { try { f(); } catch (x) { bad.push(x.message); } };
  for (const [map, what] of [[repo.parts, 'part'], [repo.models, 'model']]) for (const e of map.values()) {
    bad.push(...validate('spec', e.spec, `${e.ref} spec.json`)); const refs = repo.json(e, 'refs.json'); if (!refs) bad.push(`${e.ref} 沒有 refs.json`); else bad.push(...validate('source', refs.source ?? {}, `${e.ref} refs.json 的 source`));
    run(() => { const u = repo.uses(e); for (const p of u.parts) repo.part(p, e.pack); for (const m of u.materials) repo.material(m); for (const m of u.models) repo.model(m, e.pack); const said = new Set((e.spec.parts || []).map((p) => repo.full(p, e.pack, repo.parts))); const miss = u.parts.filter((p) => !said.has(p)); if (what === 'model' && miss.length) warn.push(`${e.ref} 用到 ${miss.join('、')}，spec.json 的 parts 沒寫`); });
    if (what === 'model') run(() => { const from = repo.json(e, 'patch.json')?.from; if (!from?.make) return; const now = programHash(repo.root, from.make); if (!now) bad.push(`${e.ref} 的 patch.json 寫 make: ${from.make}，沒有 tools/models/make/${from.make}.mjs`); else if (from.made !== now) bad.push(`${e.ref} 的原檔是 tools/models/make/${from.make}.mjs 產生的，程式後來改過：跑 npm run import:classic -- ${e.id} --from <經典版資料夾> 重新產生`); });
    if (what === 'part') run(() => { const { p } = partOf(repo, e.ref, e.pack); if (p.recipe) { shapes.push({ ref: e.ref, hash: sha(canon(p.recipe), 16), tris: NaN, size: [] }); return; } const h = meshHash(partSoups(p, 0).flatMap((s) => s.p)); if (h) shapes.push({ ref: e.ref, ...h }); });
  }
  const taken = new Set([...repo.models.values()].flatMap((e) => repo.unitsOf(e).map((u) => u.ref)));
  for (const u of repo.units.values()) if (!taken.has(u.ref)) { if (repo.fake.has(u.pack)) continue; const have = ['zones.src.json', 'hull.json'].some((n) => fs.existsSync(path.join(u.dir, n))); const id = u.unit?.model; if (have) bad.push(id ? `兵器 ${u.ref} 的 model 寫 ${id}，沒有這個模型，它的 hull.json 沒有東西可以量` : `兵器 ${u.ref} 有分區資料，unit.json 沒寫 model，對不到模型`); else if (id) warn.push(`兵器 ${u.ref} 的 model 寫 ${id}，沒有這個模型（還沒做？）`); }
  for (const { file, pack, ...m } of repo.materials.values()) { bad.push(...validate('material', m, `材質 ${m.id}`)); if (m.px !== 2 ** Math.round(Math.log2(m.px))) bad.push(`材質 ${m.id} 的 px 要是 2 的次方`); }
  for (const p of repo.palettes) bad.push(...validate('palette', p.data, `${p.pack} 的漆色表`)); const d = duplicates(shapes); bad.push(...d.bad); warn.push(...d.warn); return { bad, warn, pinned: pinned(repo) };
}
export const pinned = (repo) => [...repo.models.values(), ...repo.parts.values()].filter((e) => e.spec.libPin).map((e) => ({ ref: e.ref, libPin: e.spec.libPin }));
// 建好的模型：名稱、材質數、船殼封閉、壞掉要用的點
const CHECK_LEVEL = 3;
export function modelRules(repo, e, b, hull) {
  const bad = []; const warn = []; const flags = e.spec.flags || {}; const L0 = roots(b.doc).find((n) => n.getName() === 'LOD0'); const mats = new Set(b.doc.getRoot().listMaterials().map((m) => m.getName())); if (!L0) return { bad: [`${e.ref} 沒有 LOD0`], warn }; const docs = [b.doc, ...(b.closeDoc && e.spec.origin !== 'classic' ? [b.closeDoc] : [])];
  for (const { name } of docs.flatMap((d) => [...nodes(d)])) if (name && !kindOf(name)) bad.push(`${e.ref} 有不認得的節點 ${name}：照固定名稱改，或登記進 names.json`); for (const m of mats) if (!NAMES.materials.includes(m)) bad.push(`${e.ref} 有不認得的材質 ${m}`);
  if (mats.size > 6) warn.push(`${e.ref} 有 ${mats.size} 種材質（預設最多 6 種）`); for (const { node, name } of docs.flatMap((d) => [...nodes(d)])) for (const p of node.getMesh()?.listPrimitives() || []) for (const a of ['NORMAL', 'TEXCOORD_0', 'TEXCOORD_1', 'COLOR_0']) if (!p.getAttribute(a)) bad.push(`${e.ref} 的 ${name} 少了 ${a}`);
  const guns = mountsOf(L0.getExtras()); const inHull = flags.bakedMounts ? bakedSizes(L0) : {}; const bare = guns.filter((m) => !find(b.doc, `part_${m.part}`)); // 砲畫在船身裡的不用原型，但那附近要真的有砲；也不可以再放一份
  if (flags.bakedMounts) { for (const m of bare) if (!inHull[m.id]) bad.push(`${e.ref} 寫了 bakedMounts（砲畫在船身裡），可是砲座 ${m.id} 附近沒有砲的網格`); for (const m of guns) if (!bare.includes(m) && CLASSIC_PARTS.includes(m.part)) bad.push(`${e.ref} 的砲座 ${m.id} 會疊成兩份：寫了 bakedMounts（砲畫在船身裡），又有原型 part_${m.part}`); }
  else for (const m of bare) bad.push(`${e.ref} 的砲座 ${m.id} 沒有原型 part_${m.part}${CLASSIC_PARTS.includes(m.part) ? '。先看圖：砲已經畫在船身裡，就在 spec.json 的 flags 寫 bakedMounts' : ''}`);
  if (b.type === 'ship' && !flags.noHull && e.spec.origin !== 'classic') bad.push(...closed(triangles(find(b.doc, 'hull'), { deep: false }), (b.params?.cuts || []).filter((c) => typeof c === 'number'), e.ref));
  if (hull && e.spec.level >= CHECK_LEVEL) { const by = new Set(Object.entries(hull.points).filter(([n]) => /^(fire|smoke)_/.test(n)).map(([, p]) => p.zone)); const miss = hull.zones.filter((z) => z.effects.length && !by.has(z.zone) && !by.has(z.parent)).map((z) => z.zone); if (miss.length) warn.push(`${e.ref} 的分區 ${miss.join('、')} 壞了沒有起火或冒煙的點`); if (hull.zones.some((z) => /^magazine/.test(z.zone)) && !Object.keys(hull.points).some((n) => n.startsWith('blast_'))) bad.push(`${e.ref} 有彈藥庫，沒有 blast_ 點`); }
  // 近景也要有同一個節點、同一座砲：掉的時候兩邊一起拿掉
  if (b.closeDoc) { const C = roots(b.closeDoc).find((n) => n.getName() === 'CLOSE'); if (C) { const ids = new Set(mountsOf(C.getExtras()).map((m) => m.id)); for (const [id, x] of Object.entries(extra(L0, 'drops') || {})) { const q = dropParts(id, x); const miss = [...q.nodes.filter((n) => !find(b.closeDoc, n)), ...q.mounts.filter((m) => !ids.has(m))]; if (miss.length) bad.push(`${e.ref} 會掉的零件 ${id} 在近景沒有 ${miss.join('、')}：平常版掉了，近景還留著`); } } }
  // 等級和細節層對不對得上：做少了只列出，不擋
  if (b.src) for (const l of [3, 4, 5]) { const n = b.src.details.filter((d) => d.level === l).length; if (n && l > e.spec.level) warn.push(`${e.ref} 有第 ${l} 級的細節 ${n} 個，但等級寫 ${e.spec.level}，不會畫出來`); if (l === 5 && !n && e.spec.level === 5) warn.push(`${e.ref} 是 5 級，沒有 detail/5.json，所以沒有近景`); }
  if (!b.closeDoc && b.params?.closeCuts?.length) warn.push(`${e.ref} 寫了 closeCuts，還沒有近景可以分段`);
  if (b.wreckDoc) { const list = wreckRanges(b.wreckDoc); const at = Object.values(hull?.cuts || {}).filter((c) => c.axis === 'z').map((c) => c.at).sort((x, y) => x - y); const own = list?.slice(1).map((q) => q.z0); if (!list) warn.push(`${e.ref} 的殘骸沒有寫分段（WRECK 的附加資料 wreck.segs），只能整份一起載`); else if (at.length && (at.length !== own.length || at.some((z, i) => Math.abs(z - own[i]) > 0.05))) warn.push(`${e.ref} 的殘骸切在 ${own.join('、')}，和 cuts 的 ${at.join('、')} 不同：船斷在沒切的地方就沒有殘骸可載`); }
  return { bad: [...new Set(bad)], warn: [...new Set(warn)] };
}
// 船殼封閉，而且切三刀之後每一段仍封閉、體積加起來相同
export function closed(p, cuts, ref) {
  const n = openEdges(p); if (n) return [`${ref} 的船殼沒有封閉（${n} 條破邊）`]; const whole = volume(p); if (whole <= 0) return [`${ref} 的船殼面朝裡`]; const tris = []; for (let i = 0; i < p.length; i += 9) tris.push([0, 3, 6].map((o) => ({ POSITION: [p[i + o], p[i + o + 1], p[i + o + 2]] }))); const at = [null, ...cuts, null]; let sum = 0; const bad = [];
  for (let i = 0; i + 1 < at.length; i++) { const s = slab(tris, 'z', at[i], at[i + 1]); const q = s.tris.flatMap((t) => t.flatMap((v) => v.POSITION)); for (const side of ['min', 'max']) if (s.edges[side].length) { const c = cap(s.edges[side], 'z', side); if (c.open) bad.push(`${ref} 在切面 ${side === 'min' ? at[i] : at[i + 1]} 的斷口封不起來`); for (const x of c.p) q.push(x); } sum += volume(q); }
  if (Math.abs(sum - whole) > 0.005 * whole) bad.push(`${ref} 切開後的體積 ${r(sum, 1)} 和整艘 ${r(whole, 1)} 不同`); return bad;
}
