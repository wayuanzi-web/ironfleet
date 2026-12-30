// 整條鏈的結果 → 結算頁要的那幾格，和要記進戰績的那一筆。輸贏、星星是核心算好的，這裡只換成字的代號與數字，不自己判。
import { lastSeg } from './run.js';
import { starIds } from '../schema/index.js';
import { starLine } from './stars.js';
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../public.d.ts').ChainResult} ChainResult */
/** @typedef {import('../public.d.ts').BattleResult} BattleResult */
/** @typedef {import('../public.d.ts').RecordEntry} RecordEntry */
/** 分數的權重，`packs/common/rules/score.json` @typedef {{ win: number, star: number, x3?: number, standardAmmo?: number }} Weights */
/** 每秒幾步 */
const HZ = 60;

/** 打過的那幾段 @param {ChainRun} run @returns {BattleResult[]} */
const done = (run) => run.path.flatMap((s) => (s.kind === 'seg' && s.result ? [s.result] : []));
/** 一共打了幾秒，等彈落地的不算 @param {ChainRun} run */
export const seconds = (run) => done(run).reduce((n, r) => n + (r.step - r.waited) / HZ, 0);
/** 掛載是哪一套彈藥：無雙是無限，自己選了加量是加量 @param {ChainRun} run @returns {RecordEntry['ammo']} */
export function ammoOf(run) {
  if (run.rampage) return 'infinite';
  const l = lastSeg(run)?.loadout, pick = l && typeof l === 'object' && !Array.isArray(l) ? /** @type {{ ammo?: unknown }} */ (l).ammo : null; return pick === 'plus' ? 'plus' : 'standard';
}
/** 分數第一版：贏了給底分，每顆星加分，3 倍再乘。快打完的加分、連殺、近身的加分要等那幾樣做好 @param {ChainResult} chain @param {ChainRun} run @param {Weights} w */
export const scoreOf = (chain, run, w) => Math.round(((chain.outcome === 'win' ? w.win : 0) + chain.total * w.star) * (run.rampage === 3 ? w.x3 ?? 1 : 1));
/** 戰績的鍵 `戰役/場次/角色/兵器/r0/難度`，存進手機與備份碼，寫法不能改 @param {ChainRun} run */
export const keyOf = (run) => [run.campaign, run.scene, lastSeg(run)?.role ?? '-', run.arms, `r${run.rampage}`, run.difficulty].join('/');

/** @param {ChainResult} chain @param {ChainRun} run @param {{ weights: Weights, engine: string, fictional?: boolean, at?: string }} o @returns {RecordEntry} */
export const entryOf = (chain, run, { weights, engine, fictional = false, at = '' }) => ({
  key: keyOf(run), arms: run.arms, rampage: run.rampage, stars: chain.total, score: scoreOf(chain, run, weights), ammo: ammoOf(run), assists: [...(lastSeg(run)?.assists ?? [])], challenges: [...run.challenges], fictional, engine, at,
});

/** 無雙的兩行：最長連殺取各段最好的，批數各段加起來 @param {ChainRun} run @returns {{ combo?: number, waves?: readonly [number, number] }} */
function hordeFacts(run) {
  const list = run.path.flatMap((s) => (s.kind === 'seg' && s.result?.rampage ? [s.result.rampage] : [])), all = list.map((r) => r.combo).filter((n) => n !== null); if (!list.length) return {};
  return { ...(all.length && { combo: Math.max(...all) }), waves: [list.reduce((n, r) => n + r.batches[0], 0), list.reduce((n, r) => n + r.batches[1], 0)] };
}
/**
 * 結算頁要的。`has`＝語言檔有沒有這一條，拿來挑星星的說明用哪一條
 * @param {ChainResult} chain @param {ChainRun} run
 * @param {{ text: string, weights: Weights, has: (id: string) => boolean, best?: RecordEntry | null, saved?: boolean, fictional?: boolean, goal?: readonly any[], boost?: string }} o `text`＝戰役檔的 `text`；`goal`＝換好的三顆星；`boost`＝無雙加成寫好的那一句，沒有是空的
 * @returns {import('../padkit/panels/play.js').Result}
 */
export function resultOf(chain, run, o) {
  const seg = lastSeg(run), score = scoreOf(chain, run, o.weights), slot = run.rampage ? 'rampage' : run.arms, at = [`${seg?.seg}.${seg?.role}`, run.chain];
  const star = (/** @type {number} */ n) => at.flatMap((a) => [slot, 'common'].flatMap((s) => starIds(o.text, a, s, n))).find(o.has) ?? `result.star.${n}`;
  return {
    play: { arms: run.arms, rampage: run.rampage, level: run.difficulty, ...(o.fictional && { fictional: true }) }, outcome: chain.outcome, because: { text: chain.because.text, args: chain.because.args }, total: chain.total,
    stars: chain.stars.map((s, i) => ({ ok: s.ok, text: starLine(o.goal?.[i], star(i + 1), { rampage: run.rampage, level: run.difficulty }), ...(s.have !== undefined && { have: s.have }), ...(s.need !== undefined && { need: s.need }) })),
    sec: seconds(run), score, ...hordeFacts(run), ...(o.boost && { boost: { text: 'ui.as-is', args: { s: o.boost } } }), ...(o.best && { best: { score: Math.max(score, o.best.score), isNew: score > o.best.score } }), assists: seg?.assists ?? [], ...(o.saved === false && { saved: false }),
  };
}
