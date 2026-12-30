#!/usr/bin/env node
// 從經典版搬模型（單向，只讀經典版）。說明在 docs/howto/models/import.md。
//   npm run import:classic -- <模型代號> --from <經典版資料夾> [--commit 提交編號]   換原檔、記新的提交編號、重套 patch.json
//   npm run import:classic -- look <檔.glb>                                        列出節點、外框、三角形數，寫 patch.json 用
//   npm run import:classic -- look <檔.glb> --lumps <節點> [--near x,y,z,半徑]            列出那個節點裡互不相連的塊，split 的 by: "lump" 用
//   npm run import:classic -- <模型代號> --accept                                  看過差異、確認修補還對，把 expect 換成現在量到的
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { Repo } from './lib/repo.mjs';
import { programHash } from './lib/rules.mjs';
import { buildClassic, open, state } from './lib/classic.mjs';
import { find, io, nodes } from './lib/doc.mjs';
import { validate } from './lib/format.mjs';
import { lumpsOf } from './lib/lumps.mjs';
import { cm, readJson, writeJson } from './lib/util.mjs';
const KEYS = [['file', 'source'], ['close', 'source-close'], ['wreck', 'source-wreck']];
export async function importClassic(repo, e, { from, commit } = {}) {
  if (e.spec.origin !== 'classic') throw new Error(`${e.ref} 已經是自己的模型（origin 不是 classic），經典版的更新只通知、不覆蓋`); const patch = repo.json(e, 'patch.json'); if (!patch) throw new Error(e.spec.extends ? `${e.ref} 是差分，沒有自己的原檔：匯入母檔 ${e.spec.extends}` : `${e.ref} 沒有 patch.json`); const refs = repo.json(e, 'refs.json', {}); const git = (...a) => execFileSync('git', a, { cwd: from, maxBuffer: 1 << 28 });
  const full = git('rev-parse', commit || patch.from.commit).toString().trim(); const files = {}; const tmp = fs.mkdtempSync(path.join(repo.root, 'out-import-')); // 先在旁邊試，過了才換掉原檔
  try {
    const made = patch.from.make && await generate(repo, patch.from, { read: (f) => git('show', `${full}:${f}`), commit: full }); if (made) { files.source = path.join(tmp, 'source.glb'); fs.writeFileSync(files.source, await io().writeBinary(made.doc)); patch.from.made = made.hash; }
    for (const [k, n] of KEYS) if (patch.from[k] && !(made && k === 'file')) { files[n] = path.join(tmp, `${n}.glb`); fs.writeFileSync(files[n], git('show', `${full}:${patch.from[k]}`)); }
    const b = await buildClassic(repo, e, { files, quick: true }); for (const [n, f] of Object.entries(files)) fs.copyFileSync(f, path.join(e.dir, `${n}.glb`)); if (made?.clips) fs.writeFileSync(path.join(e.dir, 'clips.json'), `${JSON.stringify(made.clips)}\n`);
    patch.from.commit = full; writeJson(path.join(e.dir, 'patch.json'), patch); const src = refs.source || {}; writeJson(path.join(e.dir, 'refs.json'), { ...refs, source: { author: src.author || '同一個專案的經典版', license: src.license || '自己做的', ...src, classic: { file: patch.from.file, commit: full } } }); return { commit: full, log: [...(made?.note ? [made.note] : []), ...b.log], files: [...Object.keys(files), ...(made?.clips ? ['clips.json'] : [])] };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
// 經典版沒有模型檔、是程式算出來的（人形）：叫 tools/models/make/<代號>.mjs 產生。它拿到 read(檔名) 讀固定那個提交的檔，回傳 { doc, clips, note }
async function generate(repo, from, opt) {
  const hash = programHash(repo.root, from.make); if (!hash) throw new Error(`沒有產生程式 tools/models/make/${from.make}.mjs`); const { default: make } = await import(`${pathToFileURL(path.join(repo.root, 'tools/models/make', `${from.make}.mjs`)).href}`); const got = await make({ ...opt, with: from.with || {} }); if (!got?.doc) throw new Error(`tools/models/make/${from.make}.mjs 沒有交出 doc`);
  if (got.clips) { const bad = validate('clips', got.clips, `make/${from.make} 的 clips`); if (bad.length) throw new Error(bad.join('\n')); } return { ...got, hash };
}
// 量一步要對的節點，寫進 expect
function measure(s, names, doc, where, changed) { const now = names.map((n) => { const v = doc && state(doc, n); if (!v) throw new Error(`${where}的節點 ${n} 已經不在，這一步要人改`); return [n, v]; }); const next = now.length === 1 ? now[0][1] : Object.fromEntries(now); if (JSON.stringify(next) !== JSON.stringify(s.expect)) changed.push(`${where} ${s.do} ${names.join('、')}`); s.expect = next; }
// 一步一步套，每一步做之前量一次，量到的寫進 expect
export async function accept(repo, e, file) {
  const patch = repo.json(e, 'patch.json'); const { closeSteps = [], wreckSteps = [], ...plain } = patch; const changed = []; for (let i = 0; i < patch.steps.length; i++) { const d = await buildClassic(repo, e, { patch: { ...plain, steps: patch.steps.slice(0, i) }, files: { source: file || path.join(e.dir, 'source.glb') }, quick: true, partial: true, noClose: true }); const s = patch.steps[i]; if (s.do === 'include') continue; const names = s.nodes || s.on || (s.node ? [s.node] : s.do === 'anchors' ? ['LOD0'] : []); if (!names.length) continue; const now = names.map((n) => { const v = state(d.doc, n); if (!v) throw new Error(`第 ${i + 1} 步的節點 ${n} 已經不在，這一步要人改`); return [n, v]; }); const next = now.length === 1 ? now[0][1] : Object.fromEntries(now); if (JSON.stringify(next) !== JSON.stringify(s.expect)) changed.push(`第 ${i + 1} 步 ${s.do} ${names.join('、')}`); s.expect = next; }
  // 近景的步驟只看近景自己的網格，平常版的步驟不用套
  for (const [i, s] of closeSteps.entries()) { const names = s.nodes || (s.node ? [s.node] : []); if (!names.length) continue; const { closeDoc } = await buildClassic(repo, e, { patch: { ...plain, steps: [], closeSteps: closeSteps.slice(0, i) }, quick: true, partial: true }); measure(s, names, closeDoc, `closeSteps 第 ${i + 1} 步`, changed); }
  for (const [i, s] of wreckSteps.entries()) { const names = s.nodes || (s.node ? [s.node] : []); if (!names.length) continue; const { wreckDoc } = await buildClassic(repo, e, { patch: { ...plain, steps: [], wreckSteps: wreckSteps.slice(0, i) }, quick: true, partial: true, noClose: true }); measure(s, names, wreckDoc, `wreckSteps 第 ${i + 1} 步`, changed); }
  writeJson(path.join(e.dir, 'patch.json'), patch); return changed;
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const a = process.argv.slice(2); const flag = (n) => { const i = a.indexOf(`--${n}`); return i < 0 ? null : a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true; };
  try {
    if (a[0] === 'look' && flag('lumps')) { const n = find(await open(a[1]), flag('lumps')); if (!n?.getMesh()) throw new Error(`沒有節點 ${flag('lumps')}，或它自己沒有網格`); const near = typeof flag('near') === 'string' ? flag('near').split(',').map(Number) : null; for (const l of lumpsOf(n)) { const c = l.lo.map((x, k) => (x + l.hi[k]) / 2); if (near && Math.hypot(...c.map((x, k) => x - near[k])) > near[3]) continue; console.log(`${l.tris.length} 面　${l.lo.map(cm)} 到 ${l.hi.map(cm)}`); } } else if (a[0] === 'look') { const d = await open(a[1]); for (const { name, parent } of nodes(d)) console.log(`${parent ? '  ' : ''}${name}　${JSON.stringify(state(d, name))}`); console.log('材質：', d.getRoot().listMaterials().map((m) => m.getName()).join('、')); } else {
      const repo = new Repo(process.cwd()); const e = [...repo.models.values()].find((x) => x.id === a[0] || x.ref === a[0]); if (!e) throw new Error('用法：npm run import:classic -- <模型代號> --from <經典版資料夾> [--commit 提交編號]｜look <檔.glb>｜<模型代號> --accept');
      if (flag('accept')) console.log((await accept(repo, e)).join('\n') || '沒有要換的'); else { if (!flag('from')) throw new Error('要寫 --from <經典版資料夾>'); const r = await importClassic(repo, e, { from: path.resolve(flag('from')), commit: flag('commit') }); console.log(`${e.ref}：${r.files.join('、')} 換成 ${r.commit.slice(0, 7)}，${r.log.length} 條修補都套上了\n接著跑 npm run models -- write ${e.id}`); } }
  } catch (x) { console.error(x.message); process.exit(1); }
}
