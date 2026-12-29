// 沉沒驗收：約定變更動到沉沒資料時，用到這個模型的每一場、每一種兵器、無雙關與開都要重跑，新舊並排寫進 meta.json 的 sinkCheck。
// 打的人是引擎的沉沒物理：run({ hull, sink, campaign, scene, arms, rampage, data }) → { class, sec, tuned, ways }。data＝那一場的戰役檔；ways＝每一種打法各自的沉法與秒數
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { sinkHash } from './hull.mjs';
import { canon, r, sha } from './util.mjs';
export const RUNNER = 'engine/ship/flood/accept.mjs'; export const SAME_SEC = 15;
const REDO_SEC = 0.5; // 檢查時重跑一次，和登記的差多少還算同一個結果（只留給不同電腦的小數）
const OWN = { campaign: '—', scene: '—', arms: '—', rampage: 0 }; // 還沒有戰役用到的船：用沉沒檔自己的數字跑一格
export async function runner(repo) { const f = path.join(repo.root, RUNNER); return fs.existsSync(f) ? (await import(pathToFileURL(f))).run : null; }
// 哪幾格要跑：無雙關、2 倍、3 倍（照那一場的 rampage.choices）。一個模型給好幾種船用時，每一種各跑，多一格 unit
export function cells(repo, e) {
  const units = repo.unitsOf(e).map((u) => u.ref); const out = []; for (const u of units) { const had = out.length; for (const c of repo.campaigns) { if (!repo.affected(`unit:${u}`).includes(`campaign:${c.ref}`)) continue; const seen = new Set();
    for (const ch of c.data.chains || []) { const on = [...(ch.arms || []).map((a) => [a, 0]), ...(ch.rampageArms || ch.arms || []).flatMap((a) => (c.data.rampage?.choices || [2, 3]).map((n) => [a, n]))]; for (const [arms, rampage] of on) { const k = `${ch.scene}|${arms}|${rampage}`; if (!seen.has(k)) { seen.add(k); out.push({ campaign: c.data.id, ref: c.ref, scene: ch.scene, arms, rampage, ...(units.length > 1 && { unit: u }) }); } } } } if (out.length === had) out.push({ ...OWN, ...(units.length > 1 && { unit: u }) }); }
  return out.sort((a, b) => (a.campaign + a.scene + a.arms + a.rampage < b.campaign + b.scene + b.arms + b.rampage ? -1 : 1));
}
// before、after：一份 { hull, sink }，或每一種船各一份的清單（帶 ref）
export async function sinkRuns(repo, e, before, after, run) {
  const of = (x, u) => (Array.isArray(x) ? x.find((y) => !u || y.ref === u) : x); const runs = [];
  for (const c of cells(repo, e)) {
    const { ref, ...q } = c; const x = of(before, c.unit); const y = of(after, c.unit); if (!y?.sink) continue; const from = repo.campaigns.find((k) => k.ref === ref); const go = (u) => run({ ...q, hull: u.hull, sink: u.sink, ...(from && { data: from.data }) });
    const a = x?.sink ? await go(x) : null; const b = await go(y); const changed = a ? compare(a, b) : []; runs.push({ ...q, ...(from?.locked && { campaign: repo.label(`campaign:${ref}`), scene: '—' }), before: brief(a), after: brief(b), same: Boolean(a) && !changed.length, ...(changed.length && { changed }) });
  }
  return { sinkHash: hashOf([after].flat()), runs };
}
const brief = (x) => x && { class: x.class, sec: x.sec, ...(x.tuned !== undefined && { tuned: x.tuned }) };
const said = (x) => (x ? `${x.class} ${r(x.sec, 1)} 秒` : '沒有這種打法');
// 一種打法一種打法比：沉法不同，或時間差超過 15 秒，就寫出來。不比加起來的秒數，不然一種變快、一種變慢會抵掉
function compare(a, b) {
  if (!a.ways || !b.ways) return a.class === b.class && Math.abs(a.sec - b.sec) <= SAME_SEC ? [] : [`${said(a)} → ${said(b)}`];
  const by = (l) => { const n = {}; return new Map(l.map((w) => [`${w.way}|${(n[w.way] = (n[w.way] || 0) + 1)}`, w])); }; const [A, B] = [by(a.ways), by(b.ways)];
  return [...new Set([...new Set([...A.keys(), ...B.keys()])].filter((k) => { const [x, y] = [A.get(k), B.get(k)]; return !x || !y || x.class !== y.class || Math.abs(x.sec - y.sec) > SAME_SEC; }).map((k) => `${k.split('|')[0]}：${said(A.get(k))} → ${said(B.get(k))}`))];
}
const cellName = (x) => [x.campaign, x.scene, x.arms, x.rampage ? `無雙 ${x.rampage} 倍` : '', x.unit || ''].filter((v) => v && v !== '—').join('・') || '沉沒檔自己的數字';
// 結果和改前不同的，一條一條寫出來。要進約定變更的代碼：主控簽的是這個結果，結果再變就要重看
export const changes = (check) => [...new Set((check?.runs || []).filter((x) => x.changed).map((x) => `沉沒驗收（${cellName(x)}）和改前不同：${x.changed.join('；')}`))];
// 登記的結果是不是真的跑出來的：照同一份資料重跑，逐格比
export function recheck(have, now) {
  const key = (x) => canon([x.campaign, x.scene, x.arms, x.rampage, x.unit || '']); const near = (a, b) => (a && b ? a.class === b.class && Math.abs(a.sec - b.sec) <= REDO_SEC && a.tuned === b.tuned : !a === !b); const list = (x) => (x.changed || []).length; const old = new Map(have.runs.map((x) => [key(x), x]));
  const bad = now.runs.filter((x) => { const o = old.get(key(x)); return !o || !near(o.before, x.before) || !near(o.after, x.after) || o.same !== x.same || list(o) !== list(x); }); return bad.length ? [`登記的沉沒驗收和重跑的不同：${bad.slice(0, 4).map(cellName).join('、')}${bad.length > 4 ? ` 等 ${bad.length} 格` : ''}`] : [];
}
// 同一個模型給好幾種船用時，全部船的沉沒資料合成一個雜湊
export const hashOf = (units) => { const l = units.filter((u) => u.sink).map((u) => sinkHash(u.hull, u.sink)); return l.length > 1 ? sha(l.sort().join(), 16) : l[0] ?? null; };
// 登記的結果還算不算數。沉沒資料或分區（耐久、裝甲也算）和當時不同就是舊的；was＝合併前登記的，拿掉不算數
export function stale(repo, e, meta, units, { must = false, was = null } = {}) {
  const now = hashOf(units); if (!now) return { bad: [], warn: [] }; const c = meta?.sinkCheck; if (!c) return { bad: must || was ? [`沒有沉沒驗收的結果（sinkCheck）${was ? '：合併前有登記，不能拿掉' : ''}`] : [], warn: [] }; if (c.sinkHash !== now) return { bad: [`沉沒驗收是舊的：當時 ${c.sinkHash}，現在 ${now}（改到沉沒資料、分區、耐久或裝甲都要重跑）`], warn: [] };
  const key = (x) => `${x.campaign}|${x.scene}|${x.arms}|${x.rampage}|${x.unit || ''}`; const have = c.runs.map(key); const want = cells(repo, e).filter((x) => !x.unit || units.find((u) => u.ref === x.unit)?.sink).map((x) => (repo.campaigns.find((y) => y.ref === x.ref)?.locked ? key({ ...x, campaign: repo.label(`campaign:${x.ref}`), scene: '—' }) : key(x))); const miss = want.filter((k) => !have.includes(k)); if (!miss.length) return { bad: [], warn: [] };
  const say = `沉沒驗收少了 ${miss.length} 格：${miss.slice(0, 6).join('、')}`; return must ? { bad: [say], warn: [] } : { bad: [], warn: [`${say}（新加的場不擋，下次重跑時補）`] };
}
