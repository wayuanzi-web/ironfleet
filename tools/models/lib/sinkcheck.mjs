// 沉沒驗收：約定變更動到沉沒資料時，用到這個模型的每一場、每一種兵器、無雙關與開都要重跑，新舊並排寫進 meta.json 的 sinkCheck。
// 打的人由外面接上（引擎的沉沒物理在 1-7 才有）：run({ hull, sink, campaign, scene, arms, rampage }) → { class, sec }
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { sinkHash } from './hull.mjs';
export const RUNNER = 'engine/ship/flood/accept.mjs'; export const SAME_SEC = 15;
export async function runner(repo) { const f = path.join(repo.root, RUNNER); return fs.existsSync(f) ? (await import(pathToFileURL(f))).run : null; }
// 哪幾格要跑：無雙關、2 倍、3 倍（照那一場的 rampage.choices）
export function cells(repo, e) {
  const units = repo.unitsOf(e).map((u) => u.ref); const out = []; for (const c of repo.campaigns) { if (!units.some((u) => repo.affected(`unit:${u}`).includes(`campaign:${c.ref}`))) continue; const seen = new Set();
    for (const ch of c.data.chains || []) { const on = [...(ch.arms || []).map((a) => [a, 0]), ...(ch.rampageArms || ch.arms || []).flatMap((a) => (c.data.rampage?.choices || [2, 3]).map((n) => [a, n]))]; for (const [arms, rampage] of on) { const k = `${ch.scene}|${arms}|${rampage}`; if (!seen.has(k)) { seen.add(k); out.push({ campaign: c.data.id, ref: c.ref, scene: ch.scene, arms, rampage }); } } } }
  return out.sort((a, b) => (a.campaign + a.scene + a.arms + a.rampage < b.campaign + b.scene + b.arms + b.rampage ? -1 : 1));
}
export async function sinkRuns(repo, e, before, after, run) {
  const runs = []; for (const c of cells(repo, e)) { const { ref, ...q } = c; const a = before?.sink ? await run({ ...q, ...before }) : null; const b = await run({ ...q, ...after }); const lock = repo.campaigns.find((x) => x.ref === ref).locked; runs.push({ ...q, ...(lock && { campaign: repo.label(`campaign:${ref}`), scene: '—' }), before: a, after: b, same: Boolean(a) && a.class === b.class && Math.abs(a.sec - b.sec) <= SAME_SEC }); }
  return { sinkHash: sinkHash(after.hull, after.sink), runs };
}
// 登記的結果是不是現在這一份資料跑出來的、一格都不少
export function stale(repo, e, meta, hull, sink) {
  if (!sink) return []; const c = meta?.sinkCheck; if (!c) return ['沒有沉沒驗收的結果（sinkCheck）']; const now = sinkHash(hull, sink); if (c.sinkHash !== now) return [`沉沒驗收是舊的：當時 ${c.sinkHash}，現在 ${now}`];
  const key = (x) => `${x.campaign}|${x.scene}|${x.arms}|${x.rampage}`; const have = c.runs.map(key); const want = cells(repo, e).map((x) => (repo.campaigns.find((y) => y.ref === x.ref).locked ? key({ ...x, campaign: repo.label(`campaign:${x.ref}`), scene: '—' }) : key(x))); const miss = want.filter((k) => !have.includes(k)); return miss.length ? [`沉沒驗收少了 ${miss.length} 格：${miss.slice(0, 6).join('、')}`] : [];
}
