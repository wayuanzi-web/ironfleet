// npm run check:models 做的事：規則 → 重建受影響的 → 比對提交的資料 → 判定三種變更並把關 → 寫一張表。
import path from 'node:path';
import { Repo } from './repo.mjs';
import { repoRules, modelRules } from './rules.mjs';
import { buildModel, buildMaterials } from './build.mjs';
import { classify, codeOf, dangling, NAME } from './classify.mjs';
import { sameMeta } from './meta.mjs';
import { stale, cells, runner, RUNNER } from './sinkcheck.mjs';
import { keys, libVersion, codeHash } from './key.mjs';
import { jsonAt, libAt, mergeBase } from './history.mjs';
import { canon, readJson, r } from './util.mjs';
// 合併請求內文裡主控的簽收：「主控看過：C-xxxxxxxx」。代碼跟著這次的改動算出來，改動再變就要重看
export const approved = (body, code) => new RegExp(`主控看過：[^\\n]*${code}`).test(body || '');
export async function buildAny(repo, e, opt) { // 鎖版的模型用它那一版的工具建
  const pin = e.spec.libPin; if (!pin || pin === (opt.version || libVersion())) return buildModel(repo, e, opt); const old = await libAt(repo, pin, opt.out); const R = new old.repo.Repo(repo.root); const res = await old.build.buildModel(R, R.models.get(e.ref), { ...opt, version: pin }); return { ...res, pinned: pin };
}
export function committed(repo, e) { const rel = (d, n) => path.relative(repo.root, path.join(d, n)).split(path.sep).join('/'); return { meta: rel(e.dir, 'meta.json'), units: repo.unitsOf(e).map((u) => ({ ref: u.ref, hull: rel(u.dir, 'hull.json'), sink: rel(u.dir, 'sink.json') })) }; }
export async function checkAll(root, { out, base = null, body = '', version, only = null } = {}) {
  const repo = new Repo(root); const rules = repoRules(repo); const bad = [...rules.bad]; const warn = [...rules.warn]; const rows = []; const at = base && mergeBase(repo.root, base); const v = version || libVersion(); if (!version) { const now = readJson(new URL('./VERSION.json', import.meta.url).pathname).code; if (now !== codeHash()) bad.push('建模工具的程式改過，版本沒有跟著升：跑 npm run models -- version'); }
  const of = keys(repo, v); const users = repo.index(); if (!only) try { await buildMaterials(repo, { out, version: v }); } catch (x) { bad.push(x.message); }
  for (const e of repo.models.values()) {
    if (only && !only.has(e.ref)) continue; let res; try { res = await buildAny(repo, e, { out, version: v, key: e.spec.libPin ? undefined : of('model', e.ref) }); } catch (x) { bad.push(x.message.startsWith(e.ref) ? x.message : `${e.ref}：${x.message}`); continue; }
    if (res.doc) { const m = modelRules(repo, e, { doc: res.doc, type: res.type, params: repo.json(e, 'params.json') }, res.units[0]?.hull); bad.push(...m.bad); warn.push(...m.warn); }
    const f = committed(repo, e); const now = { meta: readJson(path.join(repo.root, f.meta), null) }; const diff = sameMeta(now.meta, res.meta).map((x) => `${e.ref}：${x}`); for (const u of res.units) { const p = f.units.find((x) => x.ref === u.ref); for (const k of ['hull', 'sink']) if (u[k] && canon(readJson(path.join(repo.root, p[k]), null)) !== canon(u[k])) diff.push(`${p[k]} 和重建出來的不同`); } if (diff.length) bad.push(...diff, `　→ 跑 npm run models -- write ${e.id}，把產生的檔一起提交`);
    const row = { ref: e.ref, key: res.key, level: e.spec.level, tris: res.meta.tris, bytes: res.meta.bytes, cached: res.cached, pinned: e.spec.libPin || null, kind: 'new', items: [], users: repo.affected(`model:${e.ref}`, users).map((w) => repo.label(w)) }; rows.push(row);
    const oldMeta = at && jsonAt(repo.root, at, f.meta); if (!oldMeta) continue; const got = classify({ meta: oldMeta }, { meta: res.meta }, { renames: e.spec.renames }); for (const u of res.units) { const p = f.units.find((x) => x.ref === u.ref); const c = classify({ hull: jsonAt(repo.root, at, p.hull), sink: jsonAt(repo.root, at, p.sink), meta: oldMeta }, { hull: u.hull, sink: u.sink, meta: res.meta }, { renames: e.spec.renames }); merge(got, c); }
    row.before = { tris: oldMeta.tris, bytes: oldMeta.bytes }; row.kind = got.kind; row.items = got.items.map((i) => i.text); row.code = got.code; if (got.kind !== 'contract') continue;
    const who = row.users.length ? row.users.join('、') : '目前沒有兵器用到'; const block = []; for (const d of dangling(repo, e, got.items)) block.push(`${repo.label(d.who)} 還寫著 ${d.old}${d.to ? `（改名成 ${d.to}）` : '（已經不見，要決定改用哪個）'}：${d.at.join('、')}`);
    if (got.sink) for (const u of res.units) { const s = stale(repo, e, now.meta, u.hull, u.sink); if (s.length) block.push(...s, (await runner(repo)) ? `跑 npm run models -- sinkcheck ${e.id}` : `沉沒物理還沒接上（${RUNNER}，工作 1-7），現在不能放行動到沉沒資料的改動；要重跑 ${cells(repo, e).length} 格`); }
    if (!approved(body, got.code)) block.push(`主控看過比對結果之後，在合併請求內文加一行「主控看過：${got.code}」`); row.blocked = block; if (block.length) bad.push(`${e.ref} 是約定變更，擋下。受影響：${who}\n${got.items.filter((i) => i.kind === 'contract').map((i) => `　・${i.text}`).join('\n')}\n　要做：\n${block.map((x) => `　・${x}`).join('\n')}`);
  }
  return { bad, warn, rows, pinned: rules.pinned, base: at };
}
function merge(a, b) { a.items = [...new Map([...a.items, ...b.items].map((i) => [i.text, i])).values()]; const order = ['look', 'minor', 'contract']; if (order.indexOf(b.kind) > order.indexOf(a.kind)) a.kind = b.kind; a.sink ||= b.sink; a.code = codeOf(a.items); }
const kb = (b) => (b ? `${r(((b.far || 0) + (b.near || 0) + (b.close || 0)) / 1024, 0)} KB` : '—'); const near = (t) => t?.LOD0 ?? '—';
export function table(res) { // 合併請求裡的那張表
  const out = ['| 模型 | 變更 | 誰用到 | 三角形（LOD0） | 模型檔大小 | 說明 |', '|---|---|---|---|---|---|']; for (const w of res.rows) out.push(`| ${w.ref}${w.pinned ? `（鎖在 ${w.pinned}）` : ''} | ${NAME[w.kind] || '新模型'}${w.blocked?.length ? '（擋下）' : ''} | ${w.users.join('、') || '—'} | ${w.before ? `${near(w.before.tris)} → ` : ''}${near(w.tris)} | ${w.before ? `${kb(w.before.bytes)} → ` : ''}${kb(w.bytes)} | ${w.items.slice(0, 6).join('；') || '—'}${w.items.length > 6 ? `；另外 ${w.items.length - 6} 項` : ''} |`); if (!res.rows.length) out.push('| （還沒有模型） | | | | | |');
  if (res.pinned.length) out.push('', `鎖在舊版工具的：${res.pinned.map((p) => `${p.ref}（${p.libPin}）`).join('、')}。共用的修改到不了它們。`); if (res.warn.length) out.push('', '提醒（不擋）：', ...res.warn.map((w) => `- ${w}`)); return out.join('\n');
}
