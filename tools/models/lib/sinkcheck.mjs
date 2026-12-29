// 沉沒驗收：約定變更動到沉沒資料時，用到這個模型的每一場、每一種兵器、無雙關與開都要重跑，新舊並排寫進 meta.json 的 sinkCheck。
// 打的人由外面接上（引擎的沉沒物理在 1-7 才有）：run({ hull, sink, campaign, scene, arms, rampage }) → { class, sec }
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { sinkHash } from './hull.mjs';
import { sha } from './util.mjs';
export const RUNNER = 'engine/ship/flood/accept.mjs'; export const SAME_SEC = 15;
export async function runner(repo) { const f = path.join(repo.root, RUNNER); return fs.existsSync(f) ? (await import(pathToFileURL(f))).run : null; }
// 哪幾格要跑：無雙關、2 倍、3 倍（照那一場的 rampage.choices）。一個模型給好幾種船用時，每一種各跑，多一格 unit
export function cells(repo, e) {
  const units = repo.unitsOf(e).map((u) => u.ref); const out = []; for (const u of units) for (const c of repo.campaigns) { if (!repo.affected(`unit:${u}`).includes(`campaign:${c.ref}`)) continue; const seen = new Set();
    for (const ch of c.data.chains || []) { const on = [...(ch.arms || []).map((a) => [a, 0]), ...(ch.rampageArms || ch.arms || []).flatMap((a) => (c.data.rampage?.choices || [2, 3]).map((n) => [a, n]))]; for (const [arms, rampage] of on) { const k = `${ch.scene}|${arms}|${rampage}`; if (!seen.has(k)) { seen.add(k); out.push({ campaign: c.data.id, ref: c.ref, scene: ch.scene, arms, rampage, ...(units.length > 1 && { unit: u }) }); } } } }
  return out.sort((a, b) => (a.campaign + a.scene + a.arms + a.rampage < b.campaign + b.scene + b.arms + b.rampage ? -1 : 1));
}
// before、after：一份 { hull, sink }，或每一種船各一份的清單（帶 ref）
export async function sinkRuns(repo, e, before, after, run) {
  const of = (x, u) => (Array.isArray(x) ? x.find((y) => !u || y.ref === u) : x); const runs = []; for (const c of cells(repo, e)) { const { ref, ...q } = c; const [x, y] = [of(before, c.unit), of(after, c.unit)]; const a = x?.sink ? await run({ ...q, hull: x.hull, sink: x.sink }) : null; const b = await run({ ...q, hull: y.hull, sink: y.sink }); const lock = repo.campaigns.find((k) => k.ref === ref).locked; runs.push({ ...q, ...(lock && { campaign: repo.label(`campaign:${ref}`), scene: '—' }), before: a, after: b, same: Boolean(a) && a.class === b.class && Math.abs(a.sec - b.sec) <= SAME_SEC }); }
  return { sinkHash: hashOf([after].flat()), runs };
}
// 同一個模型給好幾種船用時，全部船的沉沒資料合成一個雜湊
export const hashOf = (units) => { const l = units.filter((u) => u.sink).map((u) => sinkHash(u.hull, u.sink)); return l.length > 1 ? sha(l.sort().join(), 16) : l[0] ?? null; };
// 登記的結果還算不算數。沉沒資料或分區（耐久、裝甲也算）和當時不同就是舊的；was＝合併前登記的，拿掉不算數
export function stale(repo, e, meta, units, { must = false, was = null } = {}) {
  const now = hashOf(units); if (!now) return { bad: [], warn: [] }; const c = meta?.sinkCheck; if (!c) return { bad: must || was ? [`沒有沉沒驗收的結果（sinkCheck）${was ? '：合併前有登記，不能拿掉' : ''}`] : [], warn: [] }; if (c.sinkHash !== now) return { bad: [`沉沒驗收是舊的：當時 ${c.sinkHash}，現在 ${now}（改到沉沒資料、分區、耐久或裝甲都要重跑）`], warn: [] };
  const key = (x) => `${x.campaign}|${x.scene}|${x.arms}|${x.rampage}|${x.unit || ''}`; const have = c.runs.map(key); const want = cells(repo, e).map((x) => (repo.campaigns.find((y) => y.ref === x.ref).locked ? key({ ...x, campaign: repo.label(`campaign:${x.ref}`), scene: '—' }) : key(x))); const miss = want.filter((k) => !have.includes(k)); if (!miss.length) return { bad: [], warn: [] };
  const say = `沉沒驗收少了 ${miss.length} 格：${miss.slice(0, 6).join('、')}`; return must ? { bad: [say], warn: [] } : { bad: [], warn: [`${say}（新加的場不擋，下次重跑時補）`] };
}
