// 三顆星寫的時間要和真的判的一樣。語言檔寫的是「普通、無雙關」那一種的分鐘數；開了無雙、換了難度，時間會被乘過，這時照換好的任務寫。
import { expand, goalOf, pickOf } from '../schema/index.js';
import { choose, enter, openRun } from './run.js';
/** @typedef {import('../padkit/panels/kit.js').Line} Line */
/** 這顆星寫什麼：只比時間的，照真的秒數寫；其他照語言檔 @param {any} star 換好的那一條，沒有是 undefined @param {Line} text 語言檔那一句 @param {{ rampage: number, level: string }} at @returns {Line} */
export function starLine(star, text, { rampage, level }) {
  const w = star?.win; if ((!rampage && level === 'normal') || typeof w?.within !== 'number' || w.after !== undefined) return text;
  const sec = Math.floor(w.within + 1e-6), m = Math.floor(sec / 60), s = sec % 60; return s ? { text: 'ui.star.within-sec', args: { m, s } } : { text: 'ui.star.within', args: { m } };
}
/** 按出擊以後第一段真的判的三顆星；這種打法還沒寫任務的是空的。出擊前有題目的照預設選 @param {any} campaign @param {{ pick: import('./run.js').Pick, crew: { role: string } }} order @returns {readonly any[]} */
export function starsOf(campaign, { pick, crew }) {
  const steps = campaign.chains.find((/** @type {any} */ x) => x.id === pick.chain).steps, picked = /** @type {[string, string][]} */ ([]); let run = openRun(pick);
  const at = steps.findIndex((/** @type {any} */ s) => s.seg), id = (/** @type {any} */ s) => s.id ?? s.seg ?? s.choices;
  for (const s of steps.slice(0, at)) { const q = campaign.choices.find((/** @type {any} */ x) => x.id === s.choices); if (!q || s.when) continue; run = choose(run, { kind: 'choice', step: id(s), choice: q.id, options: [q.default] }, q.default); picked.push([q.id, q.default]); }
  const { file } = expand(campaign, pickOf(run.chain, run.arms, run.rampage, { difficulty: run.difficulty, variants: run.variants, challenges: run.challenges, choices: picked, order: run.pickedOrder }));
  run = enter(run, { kind: 'seg', step: id(steps[at]), seg: steps[at].seg, roles: steps[at].roles }, { role: crew.role, seed: 1, slots: /** @type {any} */ (null) }); // 只問任務，名額用不到
  try { return goalOf(run, file).goal.stars; } catch { return []; }
}
