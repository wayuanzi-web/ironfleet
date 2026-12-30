// 建置鑰匙：來源＋用到的零件與材質＋母檔＋工具版本的雜湊。有沒有變只比鑰匙，不比產物（同一份來源建兩次，內容可能差一點）。
import fs from 'node:fs';
import path from 'node:path';
import { canon, readJson, sha, walk } from './util.mjs';
const HERE = new URL('.', import.meta.url).pathname;
// 會影響產物的程式；改到其中一個就要升版（node tools/models/lib/cli.mjs version patch）
export const CODE = ['names.json', 'names.mjs', 'util.mjs', 'geom.mjs', 'doc.mjs', 'mesh.mjs', 'band.mjs', 'source.mjs', 'build-own.mjs', 'anchors.mjs', 'wear.mjs', 'blender.mjs', 'classic.mjs', 'close.mjs', 'segment.mjs', 'sinking.mjs', 'wreck.mjs', 'far.mjs', 'inspect/touch.mjs', 'cut.mjs', 'lumps.mjs', 'section.mjs', 'tiles.mjs', 'textures.mjs', 'process.mjs', 'mounts.mjs', 'templates', 'recipe.mjs', 'warship.py', 'part.py', 'parts', 'session.py', 'geom.py', 'glass.py', 'materials.py'];
// 只影響模擬資料、登記檔、規則結果的程式：改了不必升版（分層檔不變），但快取要重算
export const DATA_CODE = ['hull.mjs', 'sink.mjs', 'meta.mjs', 'build.mjs', 'format.mjs', 'rules.mjs', 'rig.mjs'];
// 壓縮、減面、貼圖的套件換了版本，產物也會變：一起算進程式的雜湊，換了就要升版
export const TOOLS = ['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer', 'sharp'];
export const toolVersions = (lock = readJson(path.join(HERE, '../../../package-lock.json'), {})) => TOOLS.map((n) => `${n}@${lock.packages?.[`node_modules/${n}`]?.version}`);
export const codeHash = (dir = HERE, list = null, tools = toolVersions()) => sha([...(list || CODE).flatMap((n) => { const f = path.join(dir, n); return fs.existsSync(f) && fs.statSync(f).isDirectory() ? walk(f) : [f]; }).filter((f) => fs.existsSync(f)).map((f) => `${path.relative(dir, f).split(path.sep).join('/')}:${sha(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'))}`), ...(list ? [] : tools)].join('\n'), 16);
export const libVersion = () => readJson(path.join(HERE, 'VERSION.json')).version;

const SRC = /^(params|variant|patch|clips)\.json$|^detail\/[345]\.json$|^source[\w-]*\.glb$/; const SPEC = ['id', 'schema', 'level', 'template', 'extends', 'hullFrom', 'renames', 'flags'];
// 修補程式，加上它引用的、同在 patches/ 底下的程式（隔壁資料夾的也算）：改了借來的那一支，快取一樣要失效。lib/ 的不追，那些看版號
export function programFiles(file, seen = new Set(), root = path.dirname(file)) {
  if (seen.has(file) || !file.startsWith(root + path.sep) || !fs.existsSync(file)) return seen; seen.add(file);
  for (const m of fs.readFileSync(file, 'utf8').matchAll(/(?:from\s*|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g)) programFiles(path.join(path.dirname(file), m[1]), seen, root);
  return seen;
}
// 甲板底色、材質的底色引用漆色表：那一色改了，用它的要重建
const deckPaint = (repo, e) => { const dims = [repo.json(e, 'params.json'), repo.json(e, 'variant.json')?.params].map((p) => p?.dims).filter(Boolean); const id = dims.map((d) => d.deckColor).find(Boolean); const low = dims.flatMap((d) => [d.steelColor, d.bottom?.color, d.bottom?.line?.color]).filter(Boolean); return [...[id, ...low].filter(Boolean).map((x) => repo.paint(x, e.pack).srgb), ...repo.uses(e).materials.map((m) => repo.materials.get(m)).filter((m) => m?.base).map((m) => [m.id, repo.paint(m.base, m.pack).srgb])]; };
export function keys(repo, version = libVersion()) {
  const memo = new Map(); const busy = new Set();
  const of = (kind, ref) => {
    const k = `${kind}:${ref}`; if (memo.has(k)) return memo.get(k); if (busy.has(k)) throw new Error(`引用繞成一圈：${k}`); busy.add(k); let v;
    if (kind === 'material') { const { file, pack, ...m } = repo.material(ref); v = sha(canon([version, m]), 20); } else {
      const e = kind === 'part' ? repo.parts.get(ref) : repo.models.get(ref); if (!e) throw new Error(`找不到 ${kind === 'part' ? '零件' : '模型'} ${ref}`);
      const files = walk(e.dir).map((f) => [path.relative(e.dir, f).split(path.sep).join('/'), f]).filter(([n]) => SRC.test(n)).map(([n, f]) => [n, n.endsWith('.json') ? sha(canon(readJson(f))) : sha(fs.readFileSync(f))]); const prog = path.join(repo.root, 'tools/models/patches', `${e.id}.mjs`); for (const f of programFiles(prog)) files.push([f === prog ? 'program' : `program:${path.relative(path.dirname(prog), f).split(path.sep).join('/')}`, sha(fs.readFileSync(f))]);
      const u = repo.uses(e); const spec = Object.fromEntries(SPEC.map((n) => [n, e.spec[n]])); // 材質只用代號，貼圖另外一把鑰匙；材質改了不必重建模型的網格
      v = sha(canon([e.spec.libPin || version, spec, files, u.parts.map((p) => [p, of('part', p)]), u.models.map((m) => [m, of('model', m)]), ...deckPaint(repo, e)]), 20);
    }
    busy.delete(k); memo.set(k, v); return v;
  };
  return of;
}
