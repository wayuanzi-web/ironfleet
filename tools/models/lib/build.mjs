// 一個模型從來源到成品，加上快取：鑰匙沒變就不重建。
import fs from 'node:fs';
import path from 'node:path';
import { buildOwn, elevOf, partOf, partSoups } from './build-own.mjs';
import { finish, read, tidy } from './process.mjs';
import { makeHull, isShip } from './hull.mjs';
import { makeSink } from './sink.mjs';
import { joints, makeMeta } from './meta.mjs';
import { DATA_CODE, codeHash, keys, libVersion } from './key.mjs';
import { CLASSIC_PARTS } from './mounts.mjs';
import { nodes } from './doc.mjs';
import { validate } from './format.mjs';
import { modelRules } from './rules.mjs';
import { buildMaterial } from './textures.mjs';
import { canon, readJson, sha, writeJson } from './util.mjs';
import { rigErrors } from './rig.mjs';
import { checkCuts, joined } from './segment.mjs';
import { SINK_LEVEL } from './sinking.mjs';
import { classicChain, isClassic, noClassicBase } from './source.mjs';
export async function buildDoc(repo, e, opts) { const bad = validate('spec', e.spec, `${e.ref} spec.json`); if (bad.length) throw new Error(bad.join('\n')); noClassicBase(repo, e); if (isClassic(repo, e)) { const { buildClassic } = await import('./classic.mjs'); return buildClassic(repo, e, opts); } return buildOwn(repo, e, opts); }
const partInfo = (repo, e) => (id) => { try { const { p } = partOf(repo, id, e.pack); return { arc: p.yaw ? [p.yaw.min, p.yaw.max] : null, elev: elevOf(p) }; } catch { return {}; } };
// 沉沒資料的來源。差分船沒寫自己的，就往母檔找（手冊7）；有寫就整份用自己的
export function sinkSrc(repo, u, e) {
  const own = readJson(path.join(u.dir, 'sink.src.json'), null); if (own || !e.spec.extends) return own; const m = repo.model(e.spec.extends, e.pack); const units = repo.unitsOf(m); const from = units.map((x) => [x, sinkSrc(repo, x, m)]).filter(([, s]) => s);
  const pick = from.find(([x]) => x.id === m.id) || (from.length === 1 ? from[0] : null); if (!pick && from.length) throw new Error(`${u.ref} 沒有 sink.src.json，母檔 ${m.ref} 有好幾份（${from.map(([x]) => x.ref).join('、')}），看不出要用哪一份：自己寫一份`); return pick ? pick[1] : null;
}
export function unitData(repo, e, b) { // 模擬資料：一個模型可以被好幾種兵器用
  return repo.unitsOf(e).map((u) => { const z = readJson(path.join(u.dir, 'zones.src.json'), null); if (!z) { if (isShip(b.type)) throw new Error(`${u.ref} 是船，要有 zones.src.json（分區的耐久與後果），才產得出 hull.json`); return { u, hull: null, sink: null, missing: true }; } const s = isShip(b.type) ? sinkSrc(repo, u, e) : null; if (isShip(b.type) && !s) throw new Error(`${u.ref} 是船，要有 sink.src.json${e.spec.extends ? '（自己和母檔都沒有）' : ''}`); const flags = e.spec.flags || {}; const shape = sha(canon(repo.json(e, 'patch.json') || (isClassic(repo, e) ? classicChain(repo, e).map(({ e: x, ...q }) => [x.ref, q]) : b.params || {})), 16); const from = { zonesSrc: sha(canon(z), 16), params: shape, zoneList: sha(z.zones.map((q) => q.zone).join(), 16) }; const sink = isShip(b.type) ? makeSink(b.doc, s, { ref: u.ref, flags, hash: sha(canon([s, shape]), 16) }) : null; return { u, sink, hull: makeHull(b.doc, z, { ref: u.ref, type: b.type, flags, sink, partInfo: partInfo(repo, e), from }) }; });
}
// 人形的 clips.json：格式對、和網格對得上才放行
function rigOf(repo, e, doc) {
  const rig = repo.json(e, 'clips.json'); const bad = rig ? validate('clips', rig, `${e.ref} clips.json`) : []; if (bad.length) throw new Error(bad.join('\n')); let mesh = null; const top = (a) => a.getArray().reduce((x, y) => Math.max(x, y), 0);
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const [B, W, P] = ['_BONE', '_WEIGHT', '_PART'].map((n) => p.getAttribute(n)); if (!B) { if (mesh || rig) throw new Error(`${e.ref} 的網格 ${m.getName()} 沒有 _BONE：人形的每一片都要有骨架`); continue; } if (!W || !P) throw new Error(`${e.ref} 的網格 ${m.getName()} 有 _BONE，少了 _WEIGHT 或 _PART`); mesh ||= { bones: 0, parts: 0, weight: [1, 0] }; mesh.bones = Math.max(mesh.bones, top(B)); mesh.parts = Math.max(mesh.parts, top(P)); for (let i = 0; i < W.getCount(); i++) { const w = W.getScalar(i); mesh.weight = [Math.min(mesh.weight[0], w), Math.max(mesh.weight[1], w)]; } }
  const odd = rigErrors(rig, mesh, e.ref); if (odd.length) throw new Error(odd.join('\n')); return rig;
}
// 接點的位置、上一層、軸、範圍。近景的零件比較細，長寬高本來就不同，不比
const placeOf = (j) => j && canon([j.kind, j.at, j.parent, j.axis, j.min, j.max, j.slide]);
// 匯入的近景裡，會動的零件底下有固定名單以外的網格（砲衣 S1g0b）：各自留著，不併進 fine
const keepNames = (doc) => new Set([...nodes(doc)].filter((n) => n.parent && n.parent.getName() !== 'CLOSE').map((n) => n.name));
// 建出來的結果會受什麼影響，全部算進去；少算一樣，就會拿到舊的。來源與零件在 key 裡，其餘都在這裡
function stampOf(repo, e, key) {
  const units = repo.unitsOf(e).map((u) => { let sink; try { sink = sinkSrc(repo, u, e); } catch (x) { sink = x.message; } return [u.ref, path.relative(repo.root, u.dir), readJson(path.join(u.dir, 'zones.src.json'), null), sink]; }); const info = partInfo(repo, e);
  return sha(canon([key, codeHash(), codeHash(undefined, DATA_CODE), e.ref, path.relative(repo.root, e.dir), e.spec, repo.json(e, 'refs.json'), units, isClassic(repo, e) ? CLASSIC_PARTS.map(info) : null]), 20);
}
export async function buildModel(repo, e, { out, version = libVersion(), key, force = false } = {}) {
  key ||= keys(repo, version)('model', e.ref); const stamp = stampOf(repo, e, key); const mine = repo.json(e, 'meta.json'); const kept = { sinkCheck: mine?.sinkCheck || null, practices: mine?.practices }; const file = out && path.join(out, 'models', `${e.ref}.json`); const old = file && readJson(file, null); const assets = out && path.join(out, 'assets');
  if (!force && old?.stamp === stamp && fs.existsSync(path.join(assets, 'index', `${key}.json`))) return { ...old, meta: { ...old.meta, sinkCheck: isShip(old.type) ? kept.sinkCheck : null, practices: kept.practices || { no: null, ids: [] } }, cached: true };
  // 分層檔只看鑰匙；改耐久、改出處不必重新壓檔
  const b = await buildDoc(repo, e); await tidy(b.doc); const own = !isClassic(repo, e); if (b.closeDoc) await tidy(b.closeDoc, { moving: own ? undefined : keepNames(b.closeDoc) }); const units = unitData(repo, e, b).map(({ u, ...x }) => ({ ref: u.ref, dir: path.relative(repo.root, u.dir).split(path.sep).join('/'), ...x })); if (b.closeDoc && b.params?.closeCuts?.length) checkCuts(b.params.closeCuts, b.box, `${e.ref} 的 `); const f = await finish(b.doc, { closeDoc: b.closeDoc, wreckDoc: b.wreckDoc, closeCuts: b.params?.closeCuts || [], big: b.box.size[2] > 100, box: b.box, sink: isShip(b.type) && e.spec.level >= SINK_LEVEL });
  const rig = rigOf(repo, e, b.doc); if (rig) { const d = Buffer.from(JSON.stringify(rig)); const n = `${sha(d, 20)}.json`; f.files.set(n, d); f.index.clips = { file: n, bytes: d.length }; } // 骨架與動作跟著模型一起出貨
  const shipped = (l) => read(f.files.get(l.file)); const near = await shipped(f.index.layers.near);
  const meta = makeMeta(repo, e, b, near, { version, ...kept, tex: f.tex, stats: f.stats, index: f.index, rig }); const rules = modelRules(repo, e, b, units[0]?.hull); rules.warn.push(...(b.warn || []));
  if (b.closeDoc) { const [x, y] = [meta.joints, joints(joined(await Promise.all(f.index.layers.close.map(shipped))), 'CLOSE')]; const whole = own && f.index.layers.close.length < 2; for (const n of new Set([...Object.keys(x), ...Object.keys(y)])) if (whole ? canon(x[n]) !== canon(y[n]) : placeOf(x[n]) !== placeOf(y[n])) rules.bad.push(`${e.ref} 的接點 ${n} 在近景和平常版不同`); } // 升級只加細節，接點一個字都不能差
  for (const l of f.index.layers.sinking || []) { const y = joints(await shipped(l), l.of === 'near' ? 'LOD0' : 'CLOSE'); const lost = Object.keys({ ...meta.joints, ...y }).filter((n) => placeOf(meta.joints[n]) !== placeOf(y[n])); if (lost.length) rules.bad.push(`${e.ref} 的接點 ${lost.join('、')} 在沉沒時的合併版（${l.of}）和平常版不同`); }
  const index = { id: e.id, key, ...f.index }; const res = { stamp, key, ref: e.ref, libVersion: meta.libVersion, index, meta, units, type: b.type, log: b.log || [], rules };
  if (out) { for (const [n, d] of f.files) { const p = path.join(assets, n); if (!fs.existsSync(p)) { fs.mkdirSync(assets, { recursive: true }); fs.writeFileSync(p, d); } } writeJson(path.join(assets, 'index', `${key}.json`), index); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(res)); }
  return { ...res, files: f.files, doc: b.doc, box: b.box, cached: false };
}
export async function buildMaterials(repo, { out, version = libVersion(), only = null } = {}) {
  const of = keys(repo, version); const list = []; for (const m of repo.materials.values()) { if (only && !only.has(m.id)) continue; const key = of('material', m.id); const f = path.join(out, 'assets/index', `${key}.json`); if (fs.existsSync(f)) { list.push({ id: m.id, key, cached: true }); continue; } const bad = validate('material', Object.fromEntries(Object.entries(m).filter(([k]) => !['file', 'pack'].includes(k))), m.id); if (bad.length) throw new Error(bad.join('\n')); fs.mkdirSync(path.dirname(f), { recursive: true }); const tex = { half: {}, full: {} }; for (const t of await buildMaterial(m)) for (const k of ['half', 'full']) { const n = `${sha(t[k], 20)}.webp`; fs.writeFileSync(path.join(out, 'assets', n), t[k]); tex[k][t.name] = { file: n, bytes: t[k].length }; } writeJson(f, { id: m.id, key, tex }); list.push({ id: m.id, key, cached: false }); }
  return list;
}
// 把產生的 hull.json、sink.json、meta.json 寫回來源旁邊（由做模型的對話線跑，流程只比對不改）
export function writeBack(repo, e, res) { const done = []; const put = (f, v) => { writeJson(f, v); done.push(path.relative(repo.root, f)); }; put(path.join(e.dir, 'meta.json'), res.meta); for (const u of res.units) { const d = path.join(repo.root, u.dir); if (u.hull) put(path.join(d, 'hull.json'), u.hull); if (u.sink) put(path.join(d, 'sink.json'), u.sink); } return done; }
export { partOf, partSoups };
