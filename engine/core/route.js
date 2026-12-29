// 走一條鏈：接下來走哪一步、出擊前的條件、累計、最後的輸贏。全是純函式。**只有一段的才走得動**；好幾段的規則還沒定案（0-5e），一律丟例外，不猜。
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../public.d.ts').NextStep} NextStep */
/** @typedef {import('../public.d.ts').ChainState} ChainState */
/** @typedef {import('../public.d.ts').ChainResult} ChainResult */
/** 打包好的戰役檔；檢查工具查過才走到這裡 @typedef {any} Campaign */
import { holds } from './end.js';

const byId = (/** @type {any[]} */ l, /** @type {string} */ id) => l?.find(x => x.id === id);
const nameOf = (/** @type {any} */ c) => Object.keys(c)[0];
/** 是不是「只有一段」：剛好一個 `seg`，而且它是最後一步 @param {any} ch */
export const isSingle = ch => ch.steps.filter((/** @type {any} */ s) => s.seg).length === 1 && !!ch.steps.at(-1).seg;

/** @param {ChainRun} run @param {Campaign} B */
const only = (run, B) => { const ch = byId(B.chains, run.chain); if (!isSingle(ch)) throw Error('好幾段的鏈怎麼走還沒定案（0-5e）：' + run.chain); return ch; };
/**
 * 接下來走哪一步：開場照順序問出擊前的選擇（`when` 不成立的跳過，選項有 `goto` 就跳到那一步），再來是那一段；那一段有結果了就是 `end`。
 * 按「重來」：最後一筆的 `result` 回到 `null`、`restarts` 加 1，不叫這個函式 @param {ChainRun} run @param {Campaign} B @returns {NextStep}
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
