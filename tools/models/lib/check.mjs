// npm run check:models 做的事：規則 → 重建受影響的 → 比對提交的資料 → 判定三種變更並把關 → 寫一張表。
import fs from 'node:fs';
import path from 'node:path';
import { Repo } from './repo.mjs';
import { repoRules } from './rules.mjs';
import { buildModel, buildMaterials } from './build.mjs';
import { classify, codeOf, dangling, find, NAME } from './classify.mjs';
import { sameMeta } from './meta.mjs';
import { stale, cells, runner, RUNNER } from './sinkcheck.mjs';
import { keys, libVersion, codeHash } from './key.mjs';
import { libAt, mergeBase, packsAt } from './history.mjs';
import { canon, readJson, r, sha, writeJson } from './util.mjs';
// 合併請求內文裡主控的簽收：「主控看過：C-xxxxxxxx」。代碼跟著這次的改動算出來，改動再變就要重看
export const approved = (body, code) => new RegExp(`主控看過：[^\\n]*${code}`).test(body || '');
export async function buildAny(repo, e, opt) { // 鎖版的模型用它那一版的工具建
  const pin = e.spec.libPin; if (!pin || pin === (opt.version || libVersion())) return buildModel(repo, e, opt); const old = await libAt(repo, pin, opt.out); const R = new old.repo.Repo(repo.root); const res = await old.build.buildModel(R, R.models.get(e.ref), { ...opt, version: pin }); return { ...res, pinned: pin };
}
// 工具升版以後，成品沒變的模型不必重寫 meta.json：拿說明檔寫的那一版工具在同一台機器再建一次，每個檔都一模一樣才算沒變。
// 找不到那一版、舊工具建不出來、任何一個檔不同，都算變了，照樣擋。結果記在 out/，同一組不重算
const filesOf = (x) => ({ ...Object.fromEntries(Object.entries(x.layers).map(([k, l]) => [k, (Array.isArray(l) ? l : l?.file ? [l] : []).map((f) => f.file)])), ...Object.fromEntries(['half', 'full'].map((k) => [`tex-${k}`, Object.entries(x.tex[k] || {}).map(([n, f]) => `${n}:${f.file}`).sort()])) });
export async function sameProduct(repo, e, from, res, { out, version }) {
  const memo = path.join(out, 'models/same', `${e.ref}.json`); const id = sha(canon([from, res.stamp, res.index]), 20); const had = readJson(memo, null); if (had?.id === id) return had; const dir = path.join(out, 'was', e.ref); const parts = (a, b) => Object.keys({ ...a, ...b }).filter((k) => canon(a[k] || []) !== canon(b[k] || [])); let diff; let why = null;
  try {
    const old = await libAt(repo, from, out); const R = new old.repo.Repo(repo.root); const was = filesOf((await old.build.buildModel(R, R.models.get(e.ref), { out: dir, version: from })).index); diff = parts(was, filesOf(res.index));
    if (diff.length && res.cached) diff = parts(was, filesOf((await buildModel(repo, e, { out: path.join(dir, 'now'), version })).index)); // 快取可能是別台機器建的，會差一點：在這裡重建再比一次
  } catch (x) { diff = ['all']; why = x.message.split('\n')[0]; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const got = { id, from, same: !diff.length, diff, why }; if (!why) writeJson(memo, got); return got;
}
const OLD_LIB = 'meta.json 的 libVersion 和重建的不同';
// 說明檔和重建的比。只差工具版本時，成品沒變就放行
export async function metaDiff(repo, e, meta, res, opt) {
  const bad = sameMeta(meta, res.meta); if (bad.join() !== OLD_LIB || e.spec.libPin || !meta.libVersion) return bad; const s = await sameProduct(repo, e, meta.libVersion, res, opt); return s.same ? [] : [`${OLD_LIB}：${s.why ? `沒辦法用 ${meta.libVersion} 版重做來比（${s.why}）` : `${meta.libVersion} 版和 ${res.meta.libVersion} 版做出來的成品不一樣（${s.diff.join('、')}）`}`];
}
export function committed(repo, e) { const rel = (d, n) => path.relative(repo.root, path.join(d, n)).split(path.sep).join('/'); return { meta: rel(e.dir, 'meta.json'), units: repo.unitsOf(e).map((u) => ({ ref: u.ref, hull: rel(u.dir, 'hull.json'), sink: rel(u.dir, 'sink.json') })) }; }
const bullets = (list) => list.map((x) => `　・${x}`).join('\n');
const stop = (what, users, items, block) => `${what} 是約定變更，擋下。受影響：${users.length ? users.join('、') : '目前沒有兵器用到'}\n${bullets(items)}\n　要做：\n${bullets(block)}`;
const sign = (code) => `主控看過比對結果之後，在合併請求內文加一行「主控看過：${code}」`;
export async function checkAll(root, { out, base = null, body = '', version, only = null } = {}) {
  const repo = new Repo(root); const rules = repoRules(repo); const bad = [...rules.bad]; const warn = [...rules.warn]; const rows = []; const at = base && mergeBase(repo.root, base); const v = version || libVersion(); if (!version) { const now = readJson(new URL('./VERSION.json', import.meta.url).pathname).code; if (now !== codeHash()) bad.push('建模工具的程式改過，版本沒有跟著升：跑 npm run models -- version'); }
  const of = keys(repo, v); const users = repo.index(); if (!only) try { await buildMaterials(repo, { out, version: v }); } catch (x) { bad.push(x.message); }
  const was = at && new Repo(packsAt(repo.root, at, path.join(out, 'before', at))); const now = (map, x) => { const ref = repo.full(x.ref, x.pack, map); return map.get(ref) || null; }; // 搬到別的包（pack.json 的 moved）算同一個
  const oldOf = (map, wasMap, x) => wasMap?.get(x.ref) || [...(wasMap?.values() || [])].find((o) => now(map, o) === x) || null; const seen = new Set();
  for (const e of repo.models.values()) {
    if (only && !only.has(e.ref)) continue; for (const u of repo.unitsOf(e)) seen.add(u.ref); let res; try { res = await buildAny(repo, e, { out, version: v, key: e.spec.libPin ? undefined : of('model', e.ref) }); } catch (x) { bad.push(x.message.startsWith(e.ref) ? x.message : `${e.ref}：${x.message}`); continue; }
    if (res.rules) { bad.push(...res.rules.bad); warn.push(...res.rules.warn); } // 用快取的也照樣報
    const f = committed(repo, e); const meta = readJson(path.join(repo.root, f.meta), null); const diff = (await metaDiff(repo, e, meta, res, { out, version: v })).map((x) => `${e.ref}：${x}`);
    for (const u of res.units) { const p = f.units.find((x) => x.ref === u.ref); for (const k of ['hull', 'sink']) { const have = readJson(path.join(repo.root, p[k]), null); if (u[k] ? canon(have) !== canon(u[k]) : have) diff.push(u[k] ? `${p[k]} 和重建出來的不同` : `${p[k]} 還在，產生它的來源檔不見了`); } } if (diff.length) bad.push(...diff, `　→ 跑 npm run models -- write ${e.id}，把產生的檔一起提交`);
    const row = { ref: e.ref, key: res.key, level: e.spec.level, tris: res.meta.tris, bytes: res.meta.bytes, cached: res.cached, pinned: e.spec.libPin || null, kind: 'new', items: [], users: repo.affected(`model:${e.ref}`, users).map((w) => repo.label(w)) }; rows.push(row);
    const oldE = oldOf(repo.models, was?.models, e); const oldMeta = oldE && was.json(oldE, 'meta.json'); const got = classify({ meta: oldMeta }, { meta: res.meta }, { renames: e.spec.renames }); let known = Boolean(oldMeta);
    for (const u of res.units) { const o = was && oldOf(repo.units, was.units, repo.units.get(u.ref)); if (!o) continue; const [hull, sink] = ['hull', 'sink'].map((k) => readJson(path.join(o.dir, `${k}.json`), null)); if (!hull && !sink) continue; known = true; merge(got, classify({ hull, sink, meta: oldMeta }, { hull: u.hull, sink: u.sink, meta: res.meta }, { renames: e.spec.renames })); }
    const old = stale(repo, e, meta, res.units, { must: got.sink, was: oldMeta?.sinkCheck }); warn.push(...old.warn.map((x) => `${e.ref} 的${x}`)); if (old.bad.length) old.bad.push((await runner(repo)) ? `跑 npm run models -- sinkcheck ${e.id}` : `沉沒物理還沒接上（${RUNNER}，工作 1-7），現在不能放行動到沉沒資料的改動；要重跑 ${cells(repo, e).length} 格`);
    if (known) { row.before = { tris: oldMeta?.tris, bytes: oldMeta?.bytes }; row.kind = got.kind; row.items = got.items.map((i) => i.text); row.code = got.code; }
    if (!known || got.kind !== 'contract') { if (old.bad.length) { row.blocked = old.bad; bad.push(...old.bad.map((x) => `${e.ref}：${x}`)); } continue; }
    const block = []; for (const d of dangling(repo, e, got.items)) (d.maybe ? warn : block).push(`${repo.label(d.who)} ${d.maybe ? '有部位' : '還寫著'} ${d.old}${d.maybe ? '，如果指的是分區要改' : ''}${d.to ? `（改名成 ${d.to}）` : '（已經不見，要決定改用哪個）'}：${d.at.join('、')}`);
    block.push(...old.bad); if (!approved(body, got.code)) block.push(sign(got.code)); row.blocked = block; if (block.length) bad.push(stop(e.ref, row.users, got.items.filter((i) => i.kind === 'contract').map((i) => i.text), block));
  }
  if (was && !only) for (const g of gone(repo, was, now, seen)) { const items = [{ kind: 'contract', text: g.text }]; const code = codeOf(items); const block = [...g.left]; if (!approved(body, code)) block.push(sign(code)); rows.push({ ref: g.ref, kind: 'contract', items: [g.text], users: g.users, code, blocked: block, tris: null, bytes: null, before: null, gone: true }); if (block.length) bad.push(stop(g.ref, g.users, [g.text], block)); }
  return { bad, warn: [...new Set(warn)], rows, pinned: rules.pinned, base: at };
}
// 合併前有、現在沒有的模型與兵器資料。誰用到它，看合併前的引用索引；誰還寫著它，看現在的
function gone(repo, was, now, seen) {
  const out = []; const index = was.index(); const users = (what) => was.affected(what, index).map((w) => was.label(w)); const FILES = ['unit.json', 'zones.src.json', 'sink.src.json', 'hull.json', 'sink.json'];
  const says = (c, ref) => find(c.data, (s) => (/^([a-z0-9_]+\.)?[a-z0-9-]+$/.test(s) && repo.full(s, c.pack, repo.units) === ref ? 'yes' : null)).map((x) => x.at);
  for (const o of was.models.values()) if (!now(repo.models, o)) { const left = [...repo.units.values()].filter((u) => u.unit?.model && repo.full(u.unit.model, u.pack, repo.models) === o.ref).map((u) => `${repo.label(`unit:${u.ref}`)} 的 model 還寫著 ${u.unit.model}`); out.push({ ref: o.ref, text: `模型 ${o.ref} 不見了`, users: users(`model:${o.ref}`), left }); }
  for (const o of was.units.values()) {
    const u = now(repo.units, o); const had = FILES.filter((n) => fs.existsSync(path.join(o.dir, n))); if (!had.length) continue; const lost = u ? had.filter((n) => !fs.existsSync(path.join(u.dir, n)) && !(seen.has(u.ref) && n !== 'unit.json')) : had; if (!lost.length) continue;
    const left = u ? [] : repo.campaigns.map((c) => [c, says(c, o.ref)]).filter(([, l]) => l.length).map(([c, l]) => `${repo.label(`campaign:${c.ref}`)} 還寫著 ${o.id}：${l.slice(0, 5).join('、')}`); out.push({ ref: o.ref, text: u ? `兵器資料 ${o.ref} 的 ${lost.join('、')} 不見了` : `兵器資料 ${o.ref} 整份不見了`, users: users(`unit:${o.ref}`), left });
  }
  return out;
}
function merge(a, b) { a.items = [...new Map([...a.items, ...b.items].map((i) => [i.text, i])).values()]; const order = ['look', 'minor', 'contract']; if (order.indexOf(b.kind) > order.indexOf(a.kind)) a.kind = b.kind; a.sink ||= b.sink; a.code = codeOf(a.items); }
const kb = (b) => (b ? `${r(((b.far || 0) + (b.near || 0) + (b.close || 0)) / 1024, 0)} KB` : '—'); const near = (t) => t?.LOD0 ?? '—';
export function table(res) { // 合併請求裡的那張表
  const out = ['| 模型 | 變更 | 誰用到 | 三角形（LOD0） | 模型檔大小 | 說明 |', '|---|---|---|---|---|---|']; for (const w of res.rows) out.push(`| ${w.ref}${w.pinned ? `（鎖在 ${w.pinned}）` : ''} | ${NAME[w.kind] || '新模型'}${w.blocked?.length ? '（擋下）' : ''} | ${w.users.join('、') || '—'} | ${w.before ? `${near(w.before.tris)} → ` : ''}${near(w.tris)} | ${w.before ? `${kb(w.before.bytes)} → ` : ''}${kb(w.bytes)} | ${w.items.slice(0, 6).join('；') || '—'}${w.items.length > 6 ? `；另外 ${w.items.length - 6} 項` : ''} |`); if (!res.rows.length) out.push('| （還沒有模型） | | | | | |');
  if (res.pinned.length) out.push('', `鎖在舊版工具的：${res.pinned.map((p) => `${p.ref}（${p.libPin}）`).join('、')}。共用的修改到不了它們。`); if (res.warn.length) out.push('', '提醒（不擋）：', ...res.warn.map((w) => `- ${w}`)); return out.join('\n');
}
