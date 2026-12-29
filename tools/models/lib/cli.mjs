#!/usr/bin/env node
// 模型工具的入口：npm run models -- <指令>。說明在 docs/howto/models/README.md。
import fs from 'node:fs';
import path from 'node:path';
import { Repo } from './repo.mjs';
import { buildMaterials, writeBack } from './build.mjs';
import { buildAny, checkAll, table } from './check.mjs';
import { CODE, codeHash, keys, libVersion } from './key.mjs';
import { pinned } from './rules.mjs';
import { runner, sinkRuns, RUNNER } from './sinkcheck.mjs';
import { jsonAt, mergeBase } from './history.mjs';
import { committed } from './check.mjs';
import { readJson, writeJson } from './util.mjs';
const [cmd, ...rest] = process.argv.slice(2); const flag = (n) => { const i = rest.indexOf(`--${n}`); if (i < 0) return null; const v = rest[i + 1]; rest.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : true; }; const root = flag('root') || process.cwd(); const out = path.resolve(root, flag('out') || 'out'); const base = flag('base'); const no = flag('practice-no'); const ids = flag('practice-ids');
const repo = new Repo(root); const pick = () => (rest.length ? rest.map((id) => { const hit = [...repo.models.values()].filter((e) => e.id === id || e.ref === id); if (hit.length !== 1) throw new Error(hit.length ? `${id} 有好幾個，寫完整代號` : `沒有這個模型：${id}`); return hit[0]; }) : [...repo.models.values()]);
const SITE = 'https://wayuanzi-web.github.io/ironfleet/assets/';
const DO = {
  async build() { for (const m of await buildMaterials(repo, { out })) if (!m.cached) console.log(`材質 ${m.id} ${m.key}`); for (const e of pick()) { const r = await buildAny(repo, e, { out }); console.log(`${e.ref} ${r.key} ${r.cached ? '沒變，用快取' : '重建'}　LOD0 ${r.meta.tris.LOD0} 面`); } },
  async write() { for (const e of pick()) { const r = await buildAny(repo, e, { out, force: true }); if (no) r.meta.practices = { no: Number(no), ids: ids ? ids.split(',') : [] }; console.log(writeBack(repo, e, r).join('\n')); } },
  async check() {
    const body = process.env.PR_BODY || ''; const res = await checkAll(root, { out, base: base === true ? 'origin/main' : base, body }); const t = table(res); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'models.md'), `${t}\n${res.bad.length ? `\n沒過：\n${res.bad.map((b) => `- ${b}`).join('\n')}\n` : ''}`); fs.writeFileSync(path.join(out, 'models.json'), JSON.stringify(res)); console.log(t); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${fs.readFileSync(path.join(out, 'models.md'), 'utf8')}\n`);
    if (res.bad.length) { console.error(`\n模型檢查沒過（${res.bad.length} 項）：\n${res.bad.join('\n')}`); process.exitCode = 1; } else console.log(`\n模型檢查通過：${res.rows.length} 個模型、${repo.parts.size} 個零件、${repo.materials.size} 種材質`);
  },
  async sinkcheck() { const run = await runner(repo); if (!run) throw new Error(`沉沒物理還沒接上（${RUNNER}，工作 1-7）`); const at = mergeBase(root, base || 'origin/main'); for (const e of pick()) { const f = committed(repo, e); const r = await buildAny(repo, e, { out }); const u = r.units.find((x) => x.sink); const p = f.units.find((x) => x.ref === u.ref); const sinkCheck = await sinkRuns(repo, e, { hull: jsonAt(root, at, p.hull), sink: jsonAt(root, at, p.sink) }, u, run); const m = path.join(e.dir, 'meta.json'); writeJson(m, { ...readJson(m), sinkCheck }); console.log(`${e.ref}：重跑 ${sinkCheck.runs.length} 格，結果不同 ${sinkCheck.runs.filter((x) => !x.same).length} 格`); } },
  keys() { const of = keys(repo); for (const e of pick()) console.log(`${e.ref} ${of('model', e.ref)}`); },
  affected() { for (const w of rest) console.log(`${w} ← ${repo.affected(w).map((x) => repo.label(x)).join('、') || '沒有人用'}`); },
  pins() { const l = pinned(repo); console.log(l.length ? l.map((p) => `${p.ref} 鎖在 ${p.libPin}`).join('\n') : '沒有模型鎖版'); },
  version() { const f = new URL('./VERSION.json', import.meta.url).pathname; const now = readJson(f); const code = codeHash(); if (now.code === code) return console.log(`程式沒變，還是 ${now.version}`); const p = now.version.split('.').map(Number); const i = { major: 0, minor: 1, patch: 2 }[rest[0] || 'patch']; if (now.code) { p[i]++; for (let k = i + 1; k < 3; k++) p[k] = 0; } writeJson(f, { version: p.join('.'), code }); return console.log(`${now.version} → ${p.join('.')}（${CODE.length} 個檔）。全部模型的鑰匙都會變，接著跑 npm run models -- write`); },
  async 'assets:get'() { const of = keys(repo); const dir = path.join(out, 'assets'); fs.mkdirSync(path.join(dir, 'index'), { recursive: true }); const get = async (n) => { const f = path.join(dir, n); if (fs.existsSync(f)) return fs.readFileSync(f); const r = await fetch(SITE + n); if (!r.ok) return null; const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(f, b); return b; }; for (const e of pick()) { const n = `index/${of('model', e.ref)}.json`; const b = await get(n); if (!b) { console.log(`${e.ref} 還查不到（${n}）：等主線的 models 流程跑完，或自己跑 npm run models -- build ${e.id}`); process.exitCode = 1; continue; } const x = JSON.parse(b); const files = [...Object.values(x.layers).flatMap((l) => (Array.isArray(l) ? l : l?.file ? [l] : [])), ...Object.values(x.tex.half), ...Object.values(x.tex.full || {})]; for (const q of files) if (!(await get(q.file))) throw new Error(`少了 ${q.file}`); console.log(`${e.ref} 下載好了：${files.length} 個檔`); } },
};
if (!DO[cmd]) { console.log(`用法：npm run models -- <${Object.keys(DO).join('|')}> [模型代號…] [--base origin/main]`); process.exit(cmd ? 1 : 0); }
try { await DO[cmd](); } catch (e) { console.error(e.message); process.exit(1); }
