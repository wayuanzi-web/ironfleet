// 把模型產物（assets/）與展示頁（preview/25-gallery/）放上公開網站。只新增和更新：assets/ 已經有的檔不覆寫，也不刪任何東西。
// 先過 npm run check:publish；主線還沒有這個指令以前，什麼都不推。
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { buildGallery } from './build.mjs';
import { readJson, walk, writeJson } from '../util.mjs';
const { pushTo } = createRequire(import.meta.url)('../../../build/push.js');
export async function stage(repo, out) { // 要推的東西先排成網站的樣子
  const dir = path.join(out, 'public'); fs.rmSync(dir, { recursive: true, force: true }); await buildGallery(repo, { out, dir: path.join(dir, 'preview/25-gallery'), assets: '../../assets/' }); const from = path.join(out, 'assets');
  // 產物的授權登記，格式和 tools/check/licenses.js 的 licenses.json 一樣（用整個檔的 SHA-256 認）。來源是各模型的 refs.json 與材質配方
  const G = readJson(path.join(dir, 'preview/25-gallery/gallery.json')); const files = {}; const copy = (n) => { const to = path.join(dir, 'assets', n); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(from, n), to); }; for (const x of [...G.materials, ...G.models]) copy(`index/${x.key}.json`); const add = (list, e) => { for (const f of list) { copy(f.file); files[createHash('sha256').update(fs.readFileSync(path.join(from, f.file))).digest('hex')] ??= { file: f.file, ...e }; } }; for (const m of G.materials) add([...Object.values(m.tex.half), ...Object.values(m.tex.full)], { by: '本專案', license: m.license, from: `共用材質 ${m.id}，用程式產生` });
  for (const m of G.models) add([...Object.values(m.index.layers).flatMap((l) => (Array.isArray(l) ? l : l?.file ? [l] : [])), ...Object.values(m.index.tex.half), ...Object.values(m.index.tex.full || {})], { by: m.source.author, license: m.source.license, from: `模型 ${m.ref}`, ...(m.source.licenseUrl && { url: m.source.licenseUrl }) }); writeJson(path.join(out, 'licenses.json'), { files }); return dir;
}
export async function publish(repo, { out, check } = {}) {
  if (!check && !readJson(path.join(repo.root, 'package.json'), {}).scripts?.['check:publish']) return { note: '主線還沒有 check:publish，先不公開' }; if (!repo.models.size) return { note: '還沒有模型，先不公開' };
  const dir = await stage(repo, out); (check || ((d) => execFileSync('npm', ['run', '-s', 'check:publish', '--', d], { cwd: repo.root, stdio: 'inherit' })))(dir); // 不過會丟錯，後面就不推
  const r = pushTo('gh-pages', '模型產物與展示頁', (to) => { for (const f of walk(dir)) { const n = path.relative(dir, f); const p = path.join(to, n); if (n.startsWith('assets') && fs.existsSync(p)) continue; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.copyFileSync(f, p); } }, { repo: repo.root, stamp: 'preview/25-gallery/from.txt' }); return { note: r.newer ? '網站上已經是更新的主線做的，這次不放' : r.changed ? '放上去了' : '沒有新東西', ...r };
}
