// npm run check:models 做的事：規則 → 重建受影響的 → 比對提交的資料 → 判定三種變更並把關 → 寫一張表。
import fs from 'node:fs';
import path from 'node:path';
import { Repo } from './repo.mjs';
import { repoRules } from './rules.mjs';
import { buildModel, buildMaterials } from './build.mjs';
import { classify, codeOf, dangling, find, NAME } from './classify.mjs';
import { sameMeta } from './meta.mjs';
import { stale, cells, changes, physics, recheck, sinkRuns, summary, RUNNER } from './sinkcheck.mjs';
import { keys, libVersion, codeHash } from './key.mjs';
import { hasAt, libAt, mergeBase, packsAt } from './history.mjs';
import { canon, readJson, r } from './util.mjs';
// 合併請求內文裡主控的簽收：「主控看過：C-xxxxxxxx」。代碼跟著這次的改動算出來，改動再變就要重看
export const approved = (body, code) => new RegExp(`主控看過：[^\\n]*${code}`).test(body || '');
export async function buildAny(repo, e, opt) { // 鎖版的模型用它那一版的工具建
  const pin = e.spec.libPin; if (!pin || pin === (opt.version || libVersion())) return buildModel(repo, e, opt); const old = await libAt(repo, pin, opt.out); const R = new old.repo.Repo(repo.root); const res = await old.build.buildModel(R, R.models.get(e.ref), { ...opt, version: pin }); return { ...res, pinned: pin };
}
export function committed(repo, e) { const rel = (d, n) => path.relative(repo.root, path.join(d, n)).split(path.sep).join('/'); return { meta: rel(e.dir, 'meta.json'), units: repo.unitsOf(e).map((u) => ({ ref: u.ref, hull: rel(u.dir, 'hull.json'), sink: rel(u.dir, 'sink.json') })) }; }
// 新船進來那一筆就要登記。沉沒物理還沒接上的不查。已經在主線的每一艘有沒有登記，由 sink-physics.test.mjs 查
const unsigned = (repo, meta, units, { at, isNew }) => !meta?.sinkCheck && Boolean(at) && isNew && units.some((u) => u.sink) && fs.existsSync(path.join(repo.root, RUNNER));
// 沉沒驗收什麼時候重跑：①這一筆新登記的，一字不差才算 ②沉沒物理改了，每一艘船都跑，資料沒改也跑 ③以前登記的是別版物理跑的。
// 看結果、不看字：物理只改註解或排版，跑出來相同就過，不用重新登記、不用簽。登記過的只差一點也要重新登記（不用簽），不然下一筆不相干的合併請求會被擋。列給主控看、算進代碼的都是重跑出來的那一份，不是登記的
async function proveSink(repo, e, { meta, oldMeta, got, old, before, after, was, at, phys }) {
  const c = meta?.sinkCheck; const ships = after.filter((u) => u.sink); if (!ships.length || old.bad.length) return; const fresh = Boolean(c) && (got.sink || canon(c) !== canon(oldMeta?.sinkCheck ?? null)); let now = null; let P = null;
  try { P = await phys(); const behind = c && P.run && c.physics !== P.now; if (!fresh && !P.moved && !behind) return; if (P.run) { now = await sinkRuns(repo, e, before, ships, P.run, was, P.old, oldMeta?.sinkCheck); if (fresh) old.bad.push(...recheck(c, now)); else if (behind) { const odd = recheck(c, now, { after: true }); if (odd.length) old.bad.push(`登記的是別版沉沒物理跑的，${odd[0]}`); } } else if (!fresh) return; else if (at && hasAt(repo.root, at, RUNNER)) old.bad.push(`合併前有沉沒物理（${RUNNER}），現在不見了，沒辦法重跑`); else old.warn.push('沉沒驗收沒有重跑：沉沒物理還沒接上，登記的結果沒有核對'); } catch (x) { old.bad.push(`沉沒驗收跑不完：${x.message}`); }
  const extra = changes(now || (fresh ? c : null)).map((text) => ({ kind: 'contract', what: '沉沒驗收', text, sink: true })); if (extra.length) { got.items.unshift(...extra); got.kind = 'contract'; got.sink = true; got.code = codeOf(got.items); if (!fresh) old.bad.push('沉沒物理改了，結果和改前或登記時不同，還沒有登記'); }
  if (now && !old.bad.length) old.warn.push(`${summary(now)}${P.moved ? '。沉沒物理這一筆改過，改前用合併前的物理' : ''}${c && c.physics !== P.now ? `。登記的是別版物理跑的，結果相同，不擋；跑 npm run models -- sinkcheck ${e.id} 會更新` : ''}`);
}
// 同一個東西改前改後怎麼對：搬到別的包（pack.json 的 moved）算同一個
function pairs(repo) { const now = (map, x) => map.get(repo.full(x.ref, x.pack, map)) || null; return { now, oldOf: (map, wasMap, x) => wasMap?.get(x.ref) || [...(wasMap?.values() || [])].find((o) => now(map, o) === x) || null }; }
export const metaBefore = (repo, was, e) => { const o = was && pairs(repo).oldOf(repo.models, was.models, e); return o ? was.json(o, 'meta.json') : null; };
export function shipsBefore(repo, was, units) {
  if (!was) return []; const { oldOf } = pairs(repo); return units.flatMap((u) => { const o = oldOf(repo.units, was.units, repo.units.get(u.ref)); if (!o) return []; const [hull, sink] = ['hull', 'sink'].map((k) => readJson(path.join(o.dir, `${k}.json`), null)); return hull || sink ? [{ ref: u.ref, old: o.ref, hull, sink }] : []; });
}
const bullets = (list) => list.map((x) => `　・${x}`).join('\n');
const stop = (what, users, items, block) => `${what} 是約定變更，擋下。受影響：${users.length ? users.join('、') : '目前沒有兵器用到'}\n${bullets(items)}\n　要做：\n${bullets(block)}`;
const sign = (code) => `主控看過比對結果之後，在合併請求內文加一行「主控看過：${code}」`;
export async function checkAll(root, { out, base = null, body = '', version, only = null, inspect = false } = {}) {
  const looks = inspect && (await import('./inspect/checks.mjs')); const seenBy = []; const repo = new Repo(root); const rules = repoRules(repo); const bad = [...rules.bad]; const warn = [...rules.warn]; const rows = []; const at = base && mergeBase(repo.root, base); const v = version || libVersion(); if (!version) { const now = readJson(new URL('./VERSION.json', import.meta.url).pathname).code; if (now !== codeHash()) bad.push('建模工具的程式改過，版本沒有跟著升：跑 npm run models -- version'); }
  const of = keys(repo, v); const users = repo.index(); if (!only) try { await buildMaterials(repo, { out, version: v }); } catch (x) { bad.push(x.message); }
  const was = at && new Repo(packsAt(repo.root, at, path.join(out, 'before', at))); const { now, oldOf } = pairs(repo); const seen = new Set(); let engine = null; const phys = () => (engine ||= physics(repo, at, out));
  for (const e of repo.models.values()) {
    if (only && !only.has(e.ref)) continue; for (const u of repo.unitsOf(e)) seen.add(u.ref); let res; try { res = await buildAny(repo, e, { out, version: v, key: e.spec.libPin ? undefined : of('model', e.ref) }); } catch (x) { bad.push(x.message.startsWith(e.ref) ? x.message : `${e.ref}：${x.message}`); continue; }
    if (res.rules) { bad.push(...res.rules.bad); warn.push(...res.rules.warn); } // 用快取的也照樣報
    const f = committed(repo, e); const meta = readJson(path.join(repo.root, f.meta), null); const diff = sameMeta(meta, res.meta).map((x) => `${e.ref}：${x}`);
    for (const u of res.units) { const p = f.units.find((x) => x.ref === u.ref); for (const k of ['hull', 'sink']) { const have = readJson(path.join(repo.root, p[k]), null); if (u[k] ? canon(have) !== canon(u[k]) : have) diff.push(u[k] ? `${p[k]} 和重建出來的不同` : `${p[k]} 還在，產生它的來源檔不見了`); } } if (diff.length) bad.push(...diff, `　→ 跑 npm run models -- write ${e.id}，把產生的檔一起提交`);
    const row = { ref: e.ref, key: res.key, level: e.spec.level, tris: res.meta.tris, bytes: res.meta.bytes, cached: res.cached, pinned: e.spec.libPin || null, kind: 'new', items: [], users: repo.affected(`model:${e.ref}`, users).map((w) => repo.label(w)) }; rows.push(row); if (looks) { const x = await looks.inspect(repo, e, res, { out }); row.look = x; seenBy.push({ e, res }); bad.push(...x.bad.map((b) => `${e.ref}：${b}`)); if (x.reached !== null && x.reached < e.spec.level) warn.push(`${e.ref} 登記 ${e.spec.level} 級，照清單只做到 ${x.reached} 級；少一項就記低一級`); }
    const oldE = oldOf(repo.models, was?.models, e); const oldMeta = oldE && was.json(oldE, 'meta.json'); const got = classify({ meta: oldMeta }, { meta: res.meta }, { renames: e.spec.renames }); let known = Boolean(oldMeta); const oldShips = shipsBefore(repo, was, res.units);
    for (const u of res.units) { const o = oldShips.find((x) => x.ref === u.ref); if (!o) continue; known = true; merge(got, classify({ hull: o.hull, sink: o.sink, meta: oldMeta }, { hull: u.hull, sink: u.sink, meta: res.meta }, { renames: e.spec.renames })); }
    const old = stale(repo, e, meta, res.units, { must: got.sink, was: oldMeta?.sinkCheck }); await proveSink(repo, e, { meta, oldMeta, got, old, before: oldShips, after: res.units, was, at, phys }); if (unsigned(repo, meta, res.units, { at, isNew: !oldMeta })) old.bad.push('這艘船還沒有登記沉沒驗收：沒有起點，以後慢慢變掉看不出來'); warn.push(...old.warn.map((x) => `${e.ref} 的${x}`)); if (old.bad.length) old.bad.push(fs.existsSync(path.join(repo.root, RUNNER)) ? `跑 npm run models -- sinkcheck ${e.id}` : `沉沒物理還沒接上（${RUNNER}，工作 1-7），現在不能放行動到沉沒資料的改動；要重跑 ${cells(repo, e).length} 格`);
    if (known) { row.before = { tris: oldMeta?.tris, bytes: oldMeta?.bytes }; row.kind = got.kind; row.items = got.items.map((i) => i.text); row.code = got.code; }
    if (!known || got.kind !== 'contract') { if (old.bad.length) { row.blocked = old.bad; bad.push(...old.bad.map((x) => `${e.ref}：${x}`)); } continue; }
    const block = []; for (const d of dangling(repo, e, got.items)) (d.maybe ? warn : block).push(`${repo.label(d.who)} ${d.maybe ? '有部位' : '還寫著'} ${d.old}${d.maybe ? '，如果指的是分區要改' : ''}${d.to ? `（改名成 ${d.to}）` : '（已經不見，要決定改用哪個）'}：${d.at.join('、')}`);
    block.push(...old.bad); if (!approved(body, got.code)) block.push(sign(got.code)); row.blocked = block; if (block.length) bad.push(stop(e.ref, row.users, got.items.filter((i) => i.kind === 'contract').map((i) => i.text), block));
  }
  if (was && !only) for (const g of gone(repo, was, now, seen)) { const items = [{ kind: 'contract', text: g.text }]; const code = codeOf(items); const block = [...g.left]; if (!approved(body, code)) block.push(sign(code)); rows.push({ ref: g.ref, kind: 'contract', items: [g.text], users: g.users, code, blocked: block, tris: null, bytes: null, before: null, gone: true }); if (block.length) bad.push(stop(g.ref, g.users, [g.text], block)); }
  if (looks) { const g = await looks.sharedGuns(repo, seenBy, { out }); bad.push(...g.bad); warn.push(...g.list); }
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
