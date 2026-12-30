#!/usr/bin/env node
// 模型工具的入口：npm run models -- <指令>。說明在 docs/howto/models/README.md。
import fs from 'node:fs';
import path from 'node:path';
import { Repo } from './repo.mjs';
import { buildMaterials, writeBack } from './build.mjs';
import { buildAny, checkAll, metaBefore, shipsBefore, table } from './check.mjs';
import { CODE, codeHash, keys, libVersion } from './key.mjs';
import { pinned } from './rules.mjs';
import { changes, closeText, notes, physics, sinkRuns, RUNNER } from './sinkcheck.mjs';
import { mergeBase, packsAt } from './history.mjs';
import { inspect, look, missing } from './inspect/checks.mjs';
import { readJson, writeJson } from './util.mjs';
const BOOL = new Set(['fake', 'shots', 'public']); const [cmd, ...rest] = process.argv.slice(2); const flag = (n) => { const i = rest.indexOf(`--${n}`); if (i < 0) return null; const v = BOOL.has(n) ? undefined : rest[i + 1]; rest.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : true; }; const root = flag('root') || process.cwd(); const out = path.resolve(root, flag('out') || 'out'); const base = flag('base'); const no = flag('practice-no'); const ids = flag('practice-ids');
const repo = new Repo(root); const pickIn = (R) => (rest.length ? rest.map((id) => { const hit = [...R.models.values()].filter((e) => e.id === id || e.ref === id); if (hit.length !== 1) throw new Error(hit.length ? `${id} 有好幾個，寫完整代號` : `沒有這個模型：${id}`); return hit[0]; }) : [...R.models.values()]); const pick = () => pickIn(repo);
const SITE = 'https://wayuanzi-web.github.io/ironfleet/assets/';
const DO = {
  async build() { for (const m of await buildMaterials(repo, { out })) if (!m.cached) console.log(`材質 ${m.id} ${m.key}`); for (const e of pick()) { const r = await buildAny(repo, e, { out }); console.log(`${e.ref} ${r.key} ${r.cached ? '沒變，用快取' : '重建'}　LOD0 ${r.meta.tris.LOD0} 面`); } },
  async write() { for (const e of pick()) { const r = await buildAny(repo, e, { out, force: true }); if (no) r.meta.practices = { no: Number(no), ids: ids ? ids.split(',') : [] }; console.log(writeBack(repo, e, r).join('\n')); if (r.rules?.bad.length) { console.error(`${e.ref} 寫好了，但規則沒過：\n${r.rules.bad.join('\n')}`); process.exitCode = 1; } } },
  async check() {
    const body = process.env.PR_BODY || ''; const res = await checkAll(root, { out, base: base === true ? 'origin/main' : base, body, inspect: true }); const t = `${table(res)}\n${look(res.rows)}`; fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'models.md'), `${t}\n${res.bad.length ? `\n沒過：\n${res.bad.map((b) => `- ${b}`).join('\n')}\n` : ''}`); fs.writeFileSync(path.join(out, 'models.json'), JSON.stringify(res)); console.log(t); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${fs.readFileSync(path.join(out, 'models.md'), 'utf8')}\n`);
    if (res.bad.length) { console.error(`\n模型檢查沒過（${res.bad.length} 項）：\n${res.bad.join('\n')}`); process.exitCode = 1; } else console.log(`\n模型檢查通過：${res.rows.length} 個模型、${repo.parts.size} 個零件、${repo.materials.size} 種材質`);
  },
  // 只看外形與資料，不比改前改後。做模型的時候用
  async inspect() { for (const e of pick()) { const r = await buildAny(repo, e, { out }); const x = await inspect(repo, e, r, { out }); console.log([`${e.ref}（${x.cls}）登記 ${e.spec.level} 級，照清單做到 ${x.reached} 級`, ...x.bad.map((b) => `  擋　${b}`), ...x.list.map((b) => `  列出　${b}`), ...missing(x).map((b) => `  ${b}`)].join('\n')); if (x.bad.length) process.exitCode = 1; } },
  // 寫代號：重跑並登記。不寫代號：每一艘都重跑，只更新以前登記過的、和結果有變的（改沉沒物理時用這個）
  async sinkcheck() {
    const at = mergeBase(root, typeof base === 'string' ? base : 'origin/main'); const P = await physics(repo, at, out); if (!P.run) throw new Error(`沉沒物理還沒接上（${RUNNER}，工作 1-7）`); const was = at && new Repo(packsAt(root, at, path.join(out, 'before', at))); if (P.moved) console.log('沉沒物理改過：改前那一邊用合併前的物理算');
    for (const e of pick()) {
      const r = await buildAny(repo, e, { out }); const ships = r.units.filter((x) => x.sink); if (!ships.length) { console.log(`${e.ref} 沒有沉沒資料，不用跑`); continue; } const m = path.join(e.dir, 'meta.json'); const had = readJson(m);
      const sinkCheck = await sinkRuns(repo, e, shipsBefore(repo, was, ships), ships, P.run, was, P.old, metaBefore(repo, was, e)?.sinkCheck); const keep = rest.length || had.sinkCheck || changes(sinkCheck).length; if (keep) writeJson(m, { ...had, sinkCheck }); console.log(`${e.ref}：重跑 ${sinkCheck.runs.length} 格，結果和改前不同 ${sinkCheck.runs.filter((x) => x.changed).length} 格${notes(sinkCheck)}${closeText(sinkCheck)}${keep ? '' : '；以前沒有登記，不用補'}${changes(sinkCheck).map((x) => `\n  ${x}`).join('')}`);
    }
  },
  // 展示頁放 out/25-gallery/；--base 另外建一份改之前的樣子；--shots 拍圖放 out/shots-models/（有改前的才拍，或寫代號指定）；--public 用公開網站的產物；--fake 用測試的假船
  async gallery() {
    const [fake, shots, pub] = ['fake', 'shots', 'public'].map(flag); let R = repo; let to = out; if (fake) { to = path.join(out, 'fake'); const dir = path.join(to, 'repo'); fs.rmSync(dir, { recursive: true, force: true }); for (const d of ['tools/check/models/fixtures/packs', 'packs']) fs.cpSync(path.join(root, d), path.join(dir, 'packs'), { recursive: true }); R = new Repo(dir); }
    const { buildGallery, buildBefore } = await import('./gallery/build.mjs'); const before = base && !fake ? await buildBefore(R, mergeBase(root, base === true ? 'origin/main' : base), to) : null; const g = await buildGallery(R, { out: to, before, ...(pub && { assets: '../../assets/' }) }); console.log(`展示頁：${path.relative(root, g.dir)}，${g.models.length} 個模型`); if (!shots) return;
    const { shoot } = await import('./gallery/shots.mjs'); const only = rest.length ? new Set(pickIn(R).map((e) => e.ref)) : before && new Set(g.changed); const list = await shoot(g.dir, path.join(out, 'shots-models'), { only }); fs.writeFileSync(path.join(out, 'shots-models', 'shots.json'), JSON.stringify(list.map((r) => ({ ref: r.ref, diff: r.diff ?? null, crowd: r.crowd, files: [...r.files, ...r.more, ...r.layers, ...r.wear].map((f) => path.basename(f)) })))); for (const r of list) console.log(`${r.ref}：${[...r.files, ...r.more, ...r.layers, ...r.wear].map((f) => path.basename(f)).join('、')}${r.diff === undefined ? '' : `　和改前比，畫面最多差 ${(r.diff * 100).toFixed(1)}%`}　${r.crowd.n} 份一起擺，每份畫 ${r.crowd.own} 次，共 ${r.crowd.many} 次（1 份 ${r.crowd.one} 次）`); const slow = list.filter((r) => r.crowd.many > r.crowd.one); if (slow.length) throw new Error(`大量擺放：${slow.map((r) => r.ref).join('、')} 份數變多，繪製次數也跟著變多`);
  },
  async publish() { const { publish } = await import('./gallery/publish.mjs'); console.log((await publish(repo, { out })).note); },
  keys() { const of = keys(repo); for (const e of pick()) console.log(`${e.ref} ${of('model', e.ref)}`); },
  affected() { for (const w of rest) console.log(`${w} ← ${repo.affected(w).map((x) => repo.label(x)).join('、') || '沒有人用'}`); },
  pins() { const l = pinned(repo); console.log(l.length ? l.map((p) => `${p.ref} 鎖在 ${p.libPin}`).join('\n') : '沒有模型鎖版'); },
  version() { const f = new URL('./VERSION.json', import.meta.url).pathname; const now = readJson(f); const code = codeHash(); if (now.code === code) return console.log(`程式沒變，還是 ${now.version}`); const p = now.version.split('.').map(Number); const i = { major: 0, minor: 1, patch: 2 }[rest[0] || 'patch']; if (now.code) { p[i]++; for (let k = i + 1; k < 3; k++) p[k] = 0; } writeJson(f, { version: p.join('.'), code }); return console.log(`${now.version} → ${p.join('.')}（${CODE.length} 個檔）。全部模型的鑰匙都會變，接著跑 npm run models -- write`); },
  async 'assets:get'() { const of = keys(repo); const dir = path.join(out, 'assets'); fs.mkdirSync(path.join(dir, 'index'), { recursive: true }); const get = async (n) => { const f = path.join(dir, n); if (fs.existsSync(f)) return fs.readFileSync(f); const r = await fetch(SITE + n); if (!r.ok) return null; const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(f, b); return b; }; for (const e of pick()) { const n = `index/${of('model', e.ref)}.json`; const b = await get(n); if (!b) { console.log(`${e.ref} 還查不到（${n}）：等主線的 models 流程跑完，或自己跑 npm run models -- build ${e.id}`); process.exitCode = 1; continue; } const x = JSON.parse(b); const files = [...Object.values(x.layers).flatMap((l) => (Array.isArray(l) ? l : l?.file ? [l] : [])), ...Object.values(x.tex.half), ...Object.values(x.tex.full || {})]; for (const q of files) if (!(await get(q.file))) throw new Error(`少了 ${q.file}`); console.log(`${e.ref} 下載好了：${files.length} 個檔`); } },
};
if (!DO[cmd]) { console.log(`用法：npm run models -- <${Object.keys(DO).join('|')}> [模型代號…] [--base origin/main]`); process.exit(cmd ? 1 : 0); }
try { await DO[cmd](); } catch (e) { console.error(e.message); process.exit(1); }
