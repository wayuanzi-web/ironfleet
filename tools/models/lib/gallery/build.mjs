// 展示頁：把建好的模型、共用材質、漆色湊成一個靜態資料夾 out/25-gallery/，直接開得起來。
// before＝改之前的樣子：把合併前的來源和當時的建模工具從 git 攤出來再建一次，展示頁就能切換「改前／改後」。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { buildMaterials } from '../build.mjs';
import { buildAny } from '../check.mjs';
import { jsonAt, treeAt } from '../history.mjs';
import { UV0 } from '../mesh.mjs';
import { readJson, writeJson } from '../util.mjs';
const HERE = new URL('.', import.meta.url).pathname; const LIB = 'tools/models/lib';
const three = () => path.dirname(path.dirname(createRequire(import.meta.url).resolve('three')));
const FILES = [['build/three.module.min.js', 'three.module.min.js'], ['LICENSE', 'LICENSE'], ...['loaders/GLTFLoader.js', 'utils/BufferGeometryUtils.js', 'controls/OrbitControls.js', 'libs/meshopt_decoder.module.js'].map((f) => [`examples/jsm/${f}`, f])];
const files = (x) => [...Object.values(x.layers || {}).flatMap((l) => (Array.isArray(l) ? l : l?.file ? [l] : [])), ...(x.clips ? [x.clips] : []), ...Object.values(x.tex.half), ...Object.values(x.tex.full || {})].map((f) => f.file);
const entry = (e, r) => { const h = r.units[0]?.hull; const s = r.meta.size; const lo = h?.size?.lo; const hi = h?.size?.hi; return { key: r.key, index: r.index, flags: e.spec.flags || {}, uv0: UV0[r.type], size: s, center: lo ? lo.map((v, i) => (v + hi[i]) / 2) : [0, s.y / 2, 0], tris: r.meta.tris, bytes: r.meta.bytes, hull: h && Object.fromEntries(['zones', 'points', 'muzzles', 'mounts', 'stations', 'eyes', 'cuts', 'breaches', 'drops'].filter((k) => h[k]).map((k) => [k, h[k]])) }; };
// 改之前的產物：ref → { e, r }。鑰匙沒變的不建（畫面不會變），列在 same；那時還沒有的，兩邊都沒有
export async function buildBefore(repo, at, out) {
  const got = new Map(); got.same = new Set(); if (!jsonAt(repo.root, at, `${LIB}/VERSION.json`)) return got; const dir = path.join(out, 'before'); treeAt(repo.root, at, dir, ['packs', LIB, 'tools/models/patches']); fs.symlinkSync(path.resolve(three(), '..'), path.join(dir, 'node_modules')); const old = (f) => import(`${pathToFileURL(path.join(dir, LIB, f)).href}?at=${at}`); const [{ Repo }, { buildModel }, { keys }] = await Promise.all(['repo.mjs', 'build.mjs', 'key.mjs'].map(old)); const R = new Repo(dir); const was = keys(R); const now = keys(repo);
  for (const e of repo.models.values()) { const o = R.models.get(e.ref); if (!o) continue; if (was('model', e.ref) === now('model', e.ref)) { got.same.add(e.ref); continue; } got.set(e.ref, { e: o, r: await buildModel(R, o, { out }) }); } return got;
}
export async function buildGallery(repo, { out, dir = path.join(out, '25-gallery'), assets = './assets/', only = null, before = null } = {}) {
  fs.rmSync(dir, { recursive: true, force: true }); for (const f of ['index.html', 'main.js', 'segments.js']) { fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(path.join(HERE, f), path.join(dir, f)); } for (const f of ['mounts', 'rig']) fs.copyFileSync(path.join(HERE, `../${f}.mjs`), path.join(dir, `${f}.js`)); for (const [a, b] of FILES) { const to = path.join(dir, 'three', b); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, fs.readFileSync(path.join(three(), a), 'utf8').replace(/ ?\(?[\w.+-]+@[\w-]+\.[\w.]+\)?/g, (m) => (/^ ?\(?@/.test(m) ? m : ''))); } // 套件檔頭裡作者的信箱拿掉，名字與授權留著
  const need = new Set(); const materials = (await buildMaterials(repo, { out })).map(({ id, key }) => { const m = repo.material(id); const x = readJson(path.join(out, 'assets/index', `${key}.json`)); for (const f of files(x)) need.add(f); return { id, key, name: m.name, license: m.license, tileM: m.tileM, color: m.color, metal: m.metal, env: m.env ?? 1, tex: x.tex }; }); const hidden = new Set(repo.campaigns.filter((c) => c.data.tier === 'locked').map((c) => `campaign:${c.ref}`)); const models = [];
  for (const e of repo.models.values()) { if (only && !only.has(e.ref)) continue; const r = await buildAny(repo, e, { out }); const o = before?.get(e.ref); files(r.index).forEach((f) => need.add(f)); if (o) files(o.r.index).forEach((f) => need.add(f)); const refs = repo.json(e, 'refs.json', {}); models.push({ ref: e.ref, name: refs.name || e.id, level: e.spec.level, targetLevel: e.spec.targetLevel ?? e.spec.level, year: refs.year, libPin: e.spec.libPin, source: r.meta.source, users: repo.affected(`model:${e.ref}`).filter((w) => !hidden.has(w)).map((w) => repo.label(w)), ...entry(e, r), ...(o && { before: entry(o.e, o.r) }) }); }
  if (assets === './assets/') { fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); for (const f of need) fs.copyFileSync(path.join(out, 'assets', f), path.join(dir, 'assets', f)); }
  writeJson(path.join(dir, 'gallery.json'), { assets, materials, paints: repo.palettes.flatMap((p) => p.data.paints.map(({ id, name, srgb }) => ({ id, name, srgb }))), models }); return { dir, models: models.map((m) => m.ref), changed: models.map((m) => m.ref).filter((r) => !before?.same.has(r)) };
}
