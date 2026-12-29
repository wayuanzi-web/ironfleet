// 走一條鏈：接下來走哪一步、出擊前的條件、累計、最後的輸贏。全是純函式，不用零件。**只有一段的才走得動**；好幾段的要先換好內容，用 `chain.js` 的 `makeRoute(零件)`，直接叫這裡的丟例外，不猜。
import { holds } from './end.js';
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../public.d.ts').NextStep} NextStep */
/** @typedef {import('../public.d.ts').ChainState} ChainState */
/** @typedef {import('../public.d.ts').ChainResult} ChainResult */
/** 打包好的戰役檔；檢查工具查過才走到這裡 @typedef {any} Campaign */

const byId = (/** @type {any[]} */ l, /** @type {string} */ id) => l?.find(x => x.id === id);
const nameOf = (/** @type {any} */ c) => Object.keys(c)[0];
/** 是不是「只有一段」：剛好一個 `seg`，而且它是最後一步 @param {any} ch */
export const isSingle = ch => ch.steps.filter((/** @type {any} */ s) => s.seg).length === 1 && !!ch.steps.at(-1).seg;

/** @param {ChainRun} run @param {Campaign} B */
const only = (run, B) => { const ch = byId(B.chains, run.chain); if (!isSingle(ch)) throw Error('好幾段的鏈要用 makeRoute(零件) 給的那一支：' + run.chain); return ch; };
/**
 * 接下來走哪一步：開場照順序問出擊前的選擇（`when` 不成立的跳過，選項有 `goto` 就跳到那一步），再來是那一段；那一段有結果了就是 `end`。
 * 按「重來」叫 `redo`，不叫這個函式 @param {ChainRun} run @param {Campaign} B @returns {NextStep}
 */
export function nextStep(run, B) {
  const ch = only(run, B), id = (/** @type {any} */ s) => s.id ?? s.seg ?? s.choices, last = run.path.at(-1);
  if (last?.kind === 'seg') { if (!last.result) throw Error('這一段還沒有結果'); return { kind: 'end' }; }
  const go = last?.kind === 'choice' ? byId(byId(B.choices, last.choice).options, last.picked).effect?.find((/** @type {any} */ e) => e.goto)?.goto : null;
  const at = go ?? last?.step, i = ch.steps.findIndex((/** @type {any} */ s) => id(s) === at) + (last && !go ? 1 : 0);
  const s = ch.steps.slice(Math.max(0, i)).find((/** @type {any} */ x) => x.seg || judge(x.when, run, B));
  return s.seg ? { kind: 'seg', step: id(s), seg: s.seg, roles: s.roles } : { kind: 'choice', step: id(s), choice: s.choices, options: byId(B.choices, s.choices).options.filter((/** @type {any} */ o) => judge(o.showIf, run, B)).map((/** @type {any} */ o) => o.id) };
}
/** 出擊前的條件（步驟的 `when`、選項的 `showIf`）：還沒開打，所以只問得到 `chose`；問別的，檢查工具先擋。沒寫＝成立 @param {any} when @param {ChainRun} run @param {Campaign} B @returns {boolean} */
export function judge(when, run, B) {
  const { chose } = chainState(run, B);
  return !when || holds(when, c => { if (!c.chose) throw Error('出擊前只問得到 chose：' + nameOf(c)); return chose[c.chose.choice] === c.chose.option; });
}
/** 選過什麼、這一段重來過幾次。沒有前面的段，所以沒有累計，也沒有跨段的命 @param {ChainRun} run @param {Campaign} B @returns {ChainState} */
export function chainState(run, B) {
  only(run, B);
  return { livesLeft: null, counts: {},
    chose: Object.fromEntries(run.path.flatMap(s => s.kind === 'choice' ? [[s.choice, s.picked]] : [])),
    restarts: Object.fromEntries(run.path.flatMap(s => s.kind === 'seg' ? [[s.seg, s.restarts]] : [])) };
}
/** 整條鏈的輸贏與星數。只有一段的照抄那一段的結果，不重判 @param {ChainRun} run @param {Campaign} B @returns {ChainResult} */
export function settleChain(run, B) {
  only(run, B); const last = run.path.at(-1);
  if (last?.kind !== 'seg' || !last.result) throw Error('還沒打完，不能結算');
  const { outcome, because, stars, partialStars } = last.result;
  if (outcome === 'done' || !stars) throw Error('只有一段的鏈，那一段一定要分輸贏');
  return { outcome, because, stars, partialStars, total: /** @type {0 | 1 | 2 | 3} */ (outcome === 'win' ? stars.filter(s => s.ok).length : outcome === 'partial' ? partialStars : 0), at: last.step };
}
/** 一段打完、結果填進去以後先問：整條鏈還贏不贏得了。只有一段的後面沒有段了，一律 `open`（什麼都不用問玩家） @param {ChainRun} run @param {Campaign} B @returns {'open' | 'lost'} */
export function outlook(run, B) { only(run, B); return 'open'; }
/** 重來：那一段的結果清掉、`restarts` 加 1，前面的選擇不動。給新的一份，不改原本的；接著組開場，不叫 `nextStep` @param {ChainRun} run @param {string} step 步驟代號 @returns {ChainRun} */
export function redo(run, step) {
  const i = run.path.findIndex(s => s.kind === 'seg' && s.step === step), s = run.path[i]; if (s?.kind !== 'seg') throw Error('沒打過這一段：' + step);
  if (i !== run.path.length - 1 || run.path.filter(x => x.kind === 'seg').length > 1) throw Error('好幾段的鏈要用 makeRoute(零件) 給的 redo：' + run.chain);
  return { ...run, path: [...run.path.slice(0, i), { ...s, restarts: s.restarts + 1, result: null }] };
}
