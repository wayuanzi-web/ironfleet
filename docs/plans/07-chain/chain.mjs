// 一條路線怎麼收尾（0-5e，**定案**）：好幾段的、和打完還有航程或選擇的鏈，誰輸誰贏、什麼時候往下走、累計怎麼疊。
//
// 每一段都用 `engine/core/end.js` 的同一個 `tick`、同樣七個出口，這裡只多三件事：
//   一、每一段拿到哪一份任務（`taskOf`）：中間段沒有輸贏；整條鏈的任務只在最後判一次。
//   二、好幾段加起來是多少（`tallyOf`）：戰鬥中、段與段之間、結算，都問這一支，所以不會對不上。
//   三、接下來走哪一步（`nextStep`）、還有沒有希望（`outlook`）、重來（`redo`）、整條鏈的輸贏（`settleChain`）。
// 設計書的參考，不是引擎：1-3a、1-9 照它寫，把 check.mjs 改成正式測試，然後刪掉這個資料夾。核對：
//   tsc --noEmit --allowJs --checkJs --strict --target es2023 --module nodenext docs/plans/07-chain/chain.mjs
//
import { leaves, holds, settleOne, reached, guarded } from '../../../engine/core/end.js';
import { resolve, goalOf, picks, STEP_SEC } from '../../../test/core/goal-of.mjs';
/** @typedef {import('../../../engine/public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../../../engine/public.d.ts').RunStep} RunStep */
/** @typedef {import('../../../engine/public.d.ts').NextStep} NextStep */
/** @typedef {import('../../../engine/public.d.ts').ChainState} ChainState */
/** @typedef {import('../../../engine/public.d.ts').ChainResult} ChainResult */
/** @typedef {import('../../../engine/public.d.ts').BattleResult} BattleResult */
/** @typedef {import('../../../engine/public.d.ts').UnitResult} UnitResult */
/** @typedef {import('../../../engine/public.d.ts').StarResult} StarResult */
/** @typedef {import('../../../engine/public.d.ts').Tally} Tally */
/** @typedef {import('../../../engine/core/end.js').Goal} Goal */
/** @typedef {import('../../../engine/core/end.js').State} State */
/** @typedef {Extract<RunStep, {kind: 'seg'}>} SegStep */
/** 打包好的戰役檔與它用到的資料：`file`＝戰役檔原文，`swap`＝把 `@接點` 這些換成內容，`kinds`＝條件表 @typedef {{ file: any, swap: (name: string) => any, kinds: import('../../../engine/core/end.js').Kinds }} Pack */

const clone = (/** @type {any} */ x) => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const isObj = (/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v);
/** 步驟代號 @param {any} s @returns {string} */
export const stepId = s => s.id ?? s.seg ?? s.choices ?? s.transit;
/** @param {any[]} l @param {string} id */
const byId = (l, id) => l?.find(x => x.id === id);
const nameOf = (/** @type {any} */ c) => Object.keys(c)[0];
const argsOf = (/** @type {any} */ c) => { const a = c[nameOf(c)]; return isObj(a) ? a : {}; };
const partsOf = (/** @type {any} */ c) => c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);

/** @type {WeakMap<object, Map<string, any>>} */ const memo = new WeakMap();
/** 同一份輸入只算一次；純粹為了測試跑得快 @template T @param {Pack} P @param {string} tag @param {ChainRun} run @param {() => T} make @returns {T} */
function once(P, tag, run, make) {
  let m = memo.get(P); if (!m) memo.set(P, m = new Map());
  const key = JSON.stringify([tag, run.chain, run.arms, run.rampage, run.difficulty, run.challenges, run.variants, run.pickedOrder, picks(run, P.file)]);
  if (!m.has(key)) m.set(key, make()); return m.get(key);
}
/** 套好每一層的戰役檔（`test/core/goal-of.mjs` 的 `resolve`）。段間、結算、開打前都拿這一份 @param {ChainRun} run @param {Pack} P @returns {any} */
export const resolved = (run, P) => once(P, 'file', run, () => resolve(run, P.file));
/** @param {ChainRun} run @param {any} B */
export const chainOf = (run, B) => byId(B.chains, run.chain);
/** 打完的段，照先後 @param {ChainRun} run @returns {SegStep[]} */
const fought = run => /** @type {SegStep[]} */ (run.path.filter(s => s.kind === 'seg' && s.result));
/** 前面的段一共用掉幾秒 @param {ChainRun} run */
const usedSec = run => fought(run).reduce((n, s) => n + /** @type {BattleResult} */ (s.result).step * STEP_SEC, 0);
const capOf = (/** @type {ChainRun} */ run) => /** @type {1 | 3} */ (Math.min(3, ...fought(run).map(s => s.result?.starCap ?? 3)));

// ════════ 一、每一段拿到哪一份任務 ════════

/** 「保住誰」：玩家走了，結果還會變壞的。中間段收場時連敵人已經射出去的也等 */
const RUNS = ['protect', 'protect-failed', 'escort', 'usable', 'deny-arrival'];

/** 整條鏈有沒有一套任務；沒有就是每一段各自的 @param {ChainRun} run @param {any} B */
const chainGoal = (run, B) => { const g = chainOf(run, B).goal; return !!(g && (g[run.rampage ? 'rampage' : run.arms] || g.common?.win)); };
/** 這個角色在這一段有沒有自己的任務 @param {any} S @param {string | null} role @param {ChainRun} run @returns {boolean} */
export function ownGoal(S, role, run) {
  const R = role ? S.roles[role] : null; if (!R) return false;
  if (typeof R.goal === 'string') return ownGoal(S, R.goal.slice(1), run);
  if (!R.goal) return !!R.shareWith && ownGoal(S, R.shareWith, run);
  return !!(R.goal[run.rampage ? 'rampage' : run.arms] || R.goal.common?.win);
}
/** 整條鏈的任務，換好的那一份。戰鬥中、段間、結算都是這一份 @param {ChainRun} run @param {Pack} P @returns {any} */
export const wholeGoal = (run, P) => once(P, 'goal', run, () => { const seg = byId(P.file.chains, run.chain).steps.findLast((/** @type {any} */ s) => s.seg); return goalOf({ ...run, path: [...run.path, /** @type {any} */ ({ kind: 'seg', step: stepId(seg), seg: seg.seg, role: seg.roles?.[0] })] }, P.file, P.swap, P.kinds); });

/**
 * 最後一筆（還沒打）這一段的任務，放進 `BattleSetup.goal`。三種：
 *   整條鏈有任務，而且這一段就是最後一步 → 整條鏈的任務，前面做到的也算（`whole`）
 *   整條鏈沒有任務，這個角色在這一段有 → 他自己的，只看這一段
 *   其他 → 中間段（`mid`）：沒有輸贏，只收場。整條鏈有任務時，段自己的 `goal` 不看
 * @param {ChainRun} run @param {Pack} P @returns {Goal}
 */
export function taskOf(run, P) {
  const cur = /** @type {SegStep} */ (run.path.at(-1)), B = resolved(run, P), ch = chainOf(run, B), before = { ...run, path: run.path.slice(0, -1) }, whole = chainGoal(run, B), extra = { base: usedSec(before), cap: capOf(before) }, guards = (/** @type {any} */ c) => RUNS.includes(nameOf(c)) && seenIn(c, cur.seg, run, P);
  if (whole && stepId(ch.steps.at(-1)) === cur.step) return { ...wholeGoal(run, P), ...(ch.steps.filter((/** @type {any} */ s) => s.seg).length > 1 ? { whole: true, keep: wholeGoal(run, P).stars.map((/** @type {any} */ c) => onOthers(c, cur, run, P)), ...extra } : {}) };
  if (!whole && ownGoal(byId(B.segments, cur.seg), cur.role, run)) return { ...goalOf(run, P.file, P.swap, P.kinds), cap: extra.cap };
  const asked = whole ? inGoal(wholeGoal(run, P)) : [];
  return { mid: true, win: null, stars: [], hold: false, watch: watchList(run, P), runs: asked.some(guards), ...extra };
}
/**
 * 這顆星問的是不是「別人的事」，而且玩家走了以後還會變壞：最後一段沒打到自己的收場就走，這種星不給。三種都算：
 *   `RUNS` 那五種，和 `hold`（佔住：守在那裡的是別人）
 *   條件表算要守的、或包在 `not` 裡的，而且問的是玩家以外的隊：友艦挨打最多幾次、友艦沒沉、敵機沒投彈、敵人沒到
 * 不算的：問玩家自己的（沒寫 `group`，或就是他那一架）、點名玩家親手做的（`by: "player"`）：走的那一刻就定了
 * @param {any} c @param {SegStep} cur @param {ChainRun} run @param {Pack} P @param {boolean} [not] @returns {boolean}
 */
function onOthers(c, cur, run, P, not = false) {
  const l = partsOf(c); if (l) return l.some((/** @type {any} */ x) => onOthers(x, cur, run, P, not)); if (c.not) return onOthers(c.not, cur, run, P, true);
  const a = argsOf(c), k = nameOf(c); if (!seenIn(c, cur.seg, run, P)) return false; if (RUNS.includes(k) || k === 'hold') return true;
  const me = ['player', unitOf(byId(resolved(run, P).segments, cur.seg), cur.role ?? '')];
  return !!a.group && a.by !== 'player' && (not || guarded(c, P.kinds)) && groupsOf(c, run, P).some(g => !me.includes(g));
}
/** 這個條件會不會在這一段數到：沒點名別的段，而且那一隊在這一段 @param {any} c @param {string} seg @param {ChainRun} run @param {Pack} P */
function seenIn(c, seg, run, P) {
  const a = argsOf(c), S = byId(resolved(run, P).segments, seg); if (a.segment && a.segment !== seg) return false;
  return !a.group || groupsOf(c, run, P).some(g => g === 'player' || inSeg(S, g));
}
/** 這一段有沒有這一隊：角色、分隊、無雙分批進場的 @param {any} S @param {string} g @returns {boolean} */
const inSeg = (S, g) => !!S.roles[g] || !!byId(S.groups, g) || [S.rampage?.scale, S.rampage?.byArms?.historic?.scale].flat().some((/** @type {any} */ x) => x && (x.id ?? x.group) === g);
/** 一份任務會問到的每一條 @param {any} g @returns {any[]} */
const inGoal = g => [g.win, g.lose, g.hopeless, ...g.stars, ...(g.partial ?? []).map((/** @type {any} */ p) => p.when)].flatMap(c => leaves(c));
/** 整條鏈會問到的條件，核心打每一段都一起數（`BattleSetup.watch`）：鏈的任務、步驟的 `when`、選項的 `showIf`、帶入的 `count.when`、這次的題目、次要戰果（徽章） @param {ChainRun} run @param {Pack} P @returns {any[]} */
export const watchList = (run, P) => once(P, 'watch', run, () => {
  const B = resolved(run, P), ch = chainOf(run, B), out = new Map(), put = (/** @type {any} */ c) => { for (const x of leaves(c)) if (!('chose' in x || 'restarts' in x || 'win' in x)) out.set(JSON.stringify(x), x); };
  if (chainGoal(run, B)) for (const c of inGoal(wholeGoal(run, P))) put(c);
  put(named(byId(ch.goal?.[run.arms]?.orders, run.pickedOrder ?? '')?.when, P));
  for (const b of B.badges ?? []) if ((!b.scene || b.scene === ch.scene) && (!b.arms || b.arms.includes(run.arms)) && (!b.rampage || b.rampage.includes(run.rampage))) put(named(b.when, P));
  for (const s of ch.steps) {
    put(named(s.when, P)); const q = s.choices ?? (s.transit && byId(B.transits, s.transit)?.options);
    if (q) for (const o of byId(B.choices, q).options) put(named(o.showIf, P));
    if (s.seg) for (const c of byId(B.segments, s.seg).carry ?? []) put(named(c.count?.when, P));
  }
  return [...out.values()];
});
/** 條件裡的 `@接點` 換掉，和任務那一份同一種換法 @param {any} v @param {Pack} P @returns {any} */
const named = (v, P) => typeof v === 'string' && v[0] === '@' ? P.swap(v) : Array.isArray(v) ? v.map(x => named(x, P)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, named(x, P)])) : v;

// ════════ 二、好幾段加起來是多少 ════════
// 每一段的結果只寫自己數到的（`tally`）。跨段一律從各段的 `tally` 疊，不另外存累計，所以疊幾次都一樣。

const ASK = ['atLeast', 'atMost', 'atLeastFrac', 'atMostFrac'], WHERE = ['segment', 'eachSegment'];
/** 會變回去的：看最後記到的那一段 */
export const LAST = ['heel', 'protect', 'protect-failed', 'usable', 'hull', 'survive', 'returned', 'escape', 'hold', 'fuel', 'inflight', 'coverage', 'hit-rate', 'procedure'];
/** 從頭到尾都要守住的：取最差的一段 */
export const EVERY = ['undetected', 'escort', 'cease-fire', 'deny-arrival'];
/** 要在同一段裡做到的：取數字最大的一段，不相加。連殺；和帶這幾格篩選的（一次齊射、同一趟、不同目標、夾擊）。`maxRun`（最長一次幾秒）也是取最大，可是它是上限：最久的那一段超過就不成立 */
export const ONE_SEG = ['sameSalvo', 'samePass', 'distinct', 'pincer'];
const best = (/** @type {any} */ c) => nameOf(c) === 'streak' || ONE_SEG.some(k => argsOf(c)[k]) || argsOf(c).maxRun !== undefined;
/** 一隊一隊分開數的：同一條件問好幾隊，各隊可能在不同段，要各看各的。其他的整條一起數 */
export const BY_GROUP = ['sink', 'destroy', 'cleared', 'doomed', 'disabled', 'flightdeck-out', 'sink-class', 'hit', 'dive', 'shoot-down', 'protect', 'protect-failed', 'enemy-withdraw', 'forced-turn', 'reach', 'released', 'tonnage', 'damage-taken', 'fire-spread'];
// 其他的一旦成立就鎖住：每一段加起來

/** @param {any} v @returns {any} */
const sorted = v => Array.isArray(v) ? v.map(sorted) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
/** 條件的鍵：換好的條件，參數照字母排，拿掉要多少與看哪一段。同一件事問不同數量，只數一次 @param {any} c @returns {string} */
export function condKey(c) {
  const k = nameOf(c), v = c[k]; if (!isObj(v)) return JSON.stringify({ [k]: v });
  return JSON.stringify({ [k]: sorted(Object.fromEntries(Object.entries(v).filter(([q]) => !ASK.includes(q) && !WHERE.includes(q)))) });
}
/** 問的是哪幾隊；`sets` 的名字拆開 @param {any} c @param {ChainRun} run @param {Pack} P @returns {string[]} */
function groupsOf(c, run, P) {
  const B = resolved(run, P), a = argsOf(c), segs = chainOf(run, B).steps.filter((/** @type {any} */ s) => s.seg && (!a.segment || s.seg === a.segment)).map((/** @type {any} */ s) => byId(B.segments, s.seg));
  return [...new Set([a.group].flat().flatMap(g => segs.find((/** @type {any} */ S) => S.sets?.[g])?.sets[g] ?? [g]))];
}
/** 一條條件要數的那幾格：一隊一格 @param {any} c @param {ChainRun} run @param {Pack} P @returns {{ key: string, leaf: any, group: string | null }[]} */
export function cells(c, run, P) {
  const k = nameOf(c), a = argsOf(c);
  if (!a.group || !BY_GROUP.includes(k) || best(c)) return [{ key: condKey(c), leaf: c, group: null }];
  return groupsOf(c, run, P).map(group => { const leaf = { [k]: { ...a, group } }; return { key: condKey(leaf), leaf, group }; });
}
/** 那一隊一共幾個：還沒走到的段也算得出來（珍珠港第一段就知道四艘裡還有一艘在後面） @param {string} g @param {ChainRun} run @param {Pack} P */
function sizeOf(g, run, P) {
  const B = resolved(run, P);
  for (const s of chainOf(run, B).steps) if (s.seg) { const n = byId(byId(B.segments, s.seg).groups, g)?.count; if (n !== undefined) return isObj(n) ? Math.max(...n.table.map((/** @type {number[]} */ r) => r[1])) : n; }
  return 1;
}
/** 幾段疊成一個數 @param {any} c @param {(Tally | undefined)[]} l @returns {Tally | undefined} */
export function pile(c, l) {
  const name = nameOf(c), has = /** @type {Tally[]} */ (l.filter(Boolean)); if (!has.length) return undefined;
  if (LAST.includes(name)) return has[has.length - 1];
  if (EVERY.includes(name)) return has.reduce((a, b) => b.have < a.have ? b : a);
  if (best(c)) return has.reduce((a, b) => b.have > a.have ? b : a);
  const add = (/** @type {'have' | 'of'} */ k) => has.reduce((n, t) => n + t[k], 0);
  return { have: add('have'), of: name === 'state-time' ? add('of') : Math.max(...has.map(t => t.of)) };
}
/** @typedef {{ seg: string, tally: Readonly<Record<string, Tally>> }} Count 一段數到的 */
/** 一個條件做到多少。一隊一隊各自疊，再加起來；整條鏈都沒數過是 undefined @param {any} c @param {Count[]} segs @param {ChainRun} run @param {Pack} P @returns {Tally | undefined} */
export function tallyOf(c, segs, run, P) {
  const list = cells(c, run, P).map(x => ({ ...x, t: pile(x.leaf, segs.map(s => s.tally[x.key])) }));
  if (!list.some(x => x.t)) return undefined;
  return list.map(x => x.t ?? { have: 0, of: sizeOf(/** @type {string} */ (x.group), run, P) }).reduce((a, b) => ({ have: a.have + b.have, of: a.of + b.of }));
}
/** 不該發生的：沒寫 `atMost` 就是一次都不准 */
export const NONE = ['no-hit-tag', 'no-friendly-fire', 'damage-taken'];
/** 有上限的：超過了就回不來 @param {any} c */
const capped = c => NONE.includes(nameOf(c)) || 'atMost' in argsOf(c) || 'maxRun' in argsOf(c);
/** 數到的夠不夠 @param {any} c @param {Tally | undefined} t */
export function enough(c, t) {
  const a = argsOf(c); if (!t) return false;              // 那一段沒走過、或沒有那一隊：不成立
  const frac = (/** @type {number} */ f) => t.of > 1 ? Math.ceil(f * t.of - 1e-9) : f * t.of;
  if (c['protect-failed']) return t.of - t.have < (a.atLeast === 'all' ? t.of : a.atLeast ?? (a.atLeastFrac ? frac(a.atLeastFrac) : t.of));   // 剩下的不到要保住的數量
  if (NONE.includes(nameOf(c))) return t.have <= (a.atMost ?? 0);
  if (typeof a.maxRun === 'number') return t.have <= a.maxRun;     // 記的是「最長一次」，和累計幾秒是兩件事，不能寫在同一條
  if (a.atLeast === 'all' && t.have < t.of) return false;
  if (typeof a.atLeast === 'number' && t.have < a.atLeast) return false;
  if (typeof a.atLeastFrac === 'number' && t.have < frac(a.atLeastFrac)) return false;
  if (typeof a.atMost === 'number' && t.have > a.atMost) return false;
  if (typeof a.atMostFrac === 'number' && t.have > a.atMostFrac * t.of) return false;
  return ASK.some(q => q in a) || t.have >= 1;
}
/** 各段數到的 @param {ChainRun} run @returns {Count[]} */
const counts = run => fought(run).map(s => ({ seg: s.seg, tally: /** @type {BattleResult} */ (s.result).tally }));
/**
 * 核心在這一段戰鬥中看一個條件成不成立（`tick` 的 `seen`）。整條鏈的任務：前面各段加上現在這一段；段自己的任務：只看現在這一段。
 * `live`＝現在這一段數到多少，鍵和 `tally` 一樣 @param {ChainRun} run @param {Pack} P @param {Readonly<Record<string, Tally>>} live @returns {(leaf: any) => boolean}
 */
export function seenNow(run, P, live) {
  const cur = /** @type {SegStep} */ (run.path.at(-1)), now = { seg: cur.seg, tally: live }, g = taskOf(run, P), segs = g.whole || g.mid ? [...counts(run), now] : [now];
  return c => ask(c, segs, run, P);
}
/** @param {any} c @param {Count[]} segs @param {ChainRun} run @param {Pack} P @returns {boolean} */
function ask(c, segs, run, P) {
  const name = nameOf(c), a = argsOf(c);
  if (name === 'chose') return chainState(run, P).chose[a.choice] === a.option;
  if (name === 'restarts') { const r = chainState(run, P).restarts; return (a.segment ? r[a.segment] ?? 0 : Object.values(r).reduce((x, y) => x + y, 0)) <= a.atMost; }
  const l = segs.filter(s => !a.segment || s.seg === a.segment);
  if (a.eachSegment) return l.length > 0 && l.every(s => enough(c, tallyOf(c, [s], run, P)));
  return enough(c, tallyOf(c, l, run, P));
}
/**
 * 一個條件現在成不成立，段與段之間、結算用。沒寫＝成立 @param {any} when @param {ChainRun} run @param {Pack} P @returns {boolean}
 */
export function judge(when, run, P) {
  const segs = counts(run); return !when || holds(named(when, P), c => { const t = after(c, run, P); return t ? enough(c, t) : ask(c, segs, run, P); });
}
/** 最後一段打完以後飛的航程：油看航程的；走完整條鏈、人還在、油沒用完，就算回來了 @param {any} c @param {ChainRun} run @param {Pack} P @returns {Tally | undefined} */
function after(c, run, P) {
  const name = nameOf(c), last = fought(run).at(-1), r = last?.result; if ((name !== 'fuel' && name !== 'returned') || argsOf(c).segment || argsOf(c).eachSegment || !last || !r) return undefined;
  const mine = unitOf(byId(resolved(run, P).segments, last.seg), last.role ?? ''), leg = run.path.slice(run.path.indexOf(last) + 1).filter(s => s.kind === 'transit').at(-1);
  const flown = leg?.kind === 'transit' ? /** @type {any} */ (leg.out)?.units?.find((/** @type {any} */ u) => u.group === mine) : null;
  if (name === 'fuel') return flown ? { have: flown.fuel, of: 1 } : undefined;
  const me = r.units.filter(u => u.group === mine).at(-1); if (r.tally[condKey(c)]?.have) return undefined;
  return { have: r.chain === 'next' && me?.life !== 'gone' && (flown?.fuel ?? me?.fuel ?? 0) > 0 ? 1 : 0, of: 1 };
}
/** 選過什麼、每一段重來幾次、還剩幾條命、整條鏈數到多少。只從整場紀錄疊，不另外存 @param {ChainRun} run @param {Pack} P @returns {ChainState} */
export function chainState(run, P) {
  const chose = /** @type {Record<string, string>} */ (Object.fromEntries(picks(run, P.file))), restarts = /** @type {Record<string, number>} */ ({}); /** @type {number | null} */ let livesLeft = null;
  for (const s of run.path) if (s.kind === 'seg') { restarts[s.seg] = (restarts[s.seg] ?? 0) + (s.restarts ?? 0); if (s.result) { Object.assign(chose, s.result.chose); livesLeft = s.result.livesLeft ?? livesLeft; } }
  const segs = fought(run), out = /** @type {Record<string, Tally>} */ ({});
  for (const key of new Set(segs.flatMap(s => Object.keys(s.result?.tally ?? {})))) { const t = pile(JSON.parse(key), segs.map(s => s.result?.tally[key])); if (t) out[key] = t; }
  return { restarts, livesLeft, chose, counts: out };
}

// ════════ 三、一段收場以後 ════════

/**
 * 玩家在這一段沒了、而且這一段不再換（`Now.lost`）。`next-seg`：還有命，或後面沒有段要飛了 → `trip`（這一趟結束，剩下的由模擬跑完再判）；還有段要飛、命卻用完了 → `end`
 * @param {any} loss 這個角色、這種兵器的 `onPlayerLost` @param {number | null} left 扣掉這一條以後剩幾條命 @param {ChainRun} run @param {Pack} P @returns {'end' | 'trip' | 'ai-takeover'}
 */
export function lostAs(loss, left, run, P) {
  if (loss?.do === 'ai-takeover') return 'ai-takeover'; if (loss?.when !== 'next-seg') return 'end';
  const ch = chainOf(run, P.file), i = ch.steps.findIndex((/** @type {any} */ s) => stepId(s) === run.path.at(-1)?.step); return (left ?? 1) > 0 || !ch.steps.slice(i + 1).some((/** @type {any} */ s) => s.seg) ? 'trip' : 'end';
}

/** 這幾種收場，整條鏈到此為止 */
export const STOP = ['failed', 'lost', 'timeout', 'script-lose'];
/**
 * 一段收場那一刻，核心寫進結果的：這一段的輸贏（中間段是 `done`）、整條鏈還走不走。`tally` 是這一段自己數到的。
 * 段有自己的任務而沒做到，鏈就停；例外只有 `trip`（這一趟結束、還有命）。
 * @param {State} st `tick` 收場的那一個 @param {Readonly<Record<string, Tally>>} tally @param {ChainRun} run @param {Pack} P @param {(after: string) => number | null} [since]
 * @returns {Pick<BattleResult, 'outcome' | 'ended' | 'chain' | 'stars' | 'partialStars' | 'starCap' | 'tally'> & { text: string }}
 */
export function endSegment(st, tally, run, P, since) {
  const g = taskOf(run, P), ended = /** @type {import('../../../engine/core/end.js').SegEnd} */ (st.ended), cur = run.path.at(-1), last = stepId(chainOf(run, P.file).steps.at(-1)) === cur?.step;
  const r = /** @type {any} */ (settleOne(g, ended, seenNow(run, P, tally), { wonAt: st.wonAt, cap: st.cap, can: st.can, due: reached(st), since }));
  const stop = last || STOP.includes(ended) || (!g.mid && !g.whole && r.outcome === 'lose' && ended !== 'trip');
  return { outcome: r.outcome, ended, chain: stop ? 'stop' : 'next', stars: r.stars, partialStars: r.partialStars, starCap: st.cap, tally, text: r.text };
}

/** 接下來走哪一步：從最後一步往後找第一個 `when` 成立的；選了帶 `goto` 的就從那一步找起。結果寫了 `stop` 就是走完 @param {ChainRun} run @param {Pack} P @returns {NextStep} */
export function nextStep(run, P) {
  const B = P.file, ch = chainOf(run, B), ids = ch.steps.map(stepId), last = run.path.at(-1); let i = 0;
  if (last) {
    if (last.kind === 'seg' && !last.result) throw Error('最後一段還沒有結果');
    if (last.kind === 'seg' && last.result?.chain === 'stop') return { kind: 'end' };
    i = ids.indexOf(last.step) + 1;
    const pick = last.kind === 'seg' ? null : picks({ ...run, path: [last] }, B)[0];
    const go = pick ? byId(byId(B.choices, pick[0]).options, pick[1]).effect?.find((/** @type {any} */ e) => e.goto)?.goto : null;
    if (go === 'end') return { kind: 'end' };
    if (go) i = ids.indexOf(go);
  }
  for (; i < ids.length; i++) {
    const s = ch.steps[i]; if (!judge(s.when, run, P)) continue;
    if (s.seg) return { kind: 'seg', step: ids[i], seg: s.seg, roles: s.roles };
    if (s.transit) return { kind: 'transit', step: ids[i], transit: s.transit };
    return { kind: 'choice', step: ids[i], choice: s.choices, options: byId(B.choices, s.choices).options.filter((/** @type {any} */ o) => judge(o.showIf, run, P)).map((/** @type {any} */ o) => o.id) };
  }
  return { kind: 'end' };
}

/**
 * 一段打完、後面還有段：整條鏈還贏不贏得了。`lost`＝已經不可能，外殼立刻講，並問「重來這一段（建議）／繼續打完」。
 * 引擎自己算得出來的：輸的條件已成立；要保住的剩不夠；點名的段走過了沒做到；每一段都要的破了。算不出來的（剩一次機會卻要兩艘），戰役檔寫 `goal.hopeless`。
 * @param {ChainRun} run @param {Pack} P @returns {'open' | 'lost'}
 */
export function outlook(run, P) {
  const B = resolved(run, P), ch = chainOf(run, B), last = fought(run).at(-1); if (!last || !chainGoal(run, B) || nextStep(run, P).kind === 'end') return 'open';
  const left = ch.steps.slice(ch.steps.findIndex((/** @type {any} */ s) => stepId(s) === run.path.at(-1)?.step) + 1).filter((/** @type {any} */ s) => s.seg).map((/** @type {any} */ s) => s.seg); if (!left.length) return 'open';
  const g = wholeGoal(run, P), segs = counts(run);
  /** 還有沒有可能成立 @param {any} c @returns {boolean} */
  const can = c => {
    const l = partsOf(c); if (l) { const n = l.filter(can).length; return c.all ? n === l.length : n >= (c.any ? 1 : c.atLeast); }
    if (c.not) return !leaves(c.not).every(x => ask(x, segs, run, P) && fixed(x)) || !holds(c.not, x => ask(x, segs, run, P));
    const name = nameOf(c), a = argsOf(c); if (ask(c, segs, run, P)) return true;
    if (a.segment && !left.includes(a.segment)) return false;                                     // 點名的那一段走過了
    if (a.eachSegment && segs.some(s => (!a.segment || s.seg === a.segment) && !enough(c, tallyOf(c, [s], run, P)))) return false;
    if (EVERY.includes(name) && segs.some(s => tallyOf(c, [s], run, P))) return false;            // 有一段破了
    if (name === 'protect') { const n = cells(c, run, P).reduce((sum, x) => sum + (pile(x.leaf, segs.map(s => s.tally[x.key]))?.have ?? (left.some((/** @type {string} */ id) => byId(byId(B.segments, id).groups, x.group ?? "")) ? sizeOf(/** @type {string} */ (x.group), run, P) : 0)), 0), of = tallyOf(c, segs, run, P)?.of ?? n; return enough(c, { have: n, of }); }   // 沉了的不會回來；還在後面的先當成都在；跳過沒打的段，不算你保住
    return fixed(c) ? !capped(c) : true;
  };
  const now = (/** @type {any} */ c) => holds(c, x => ask(x, segs, run, P));
  return (g.lose && now(g.lose)) || (g.hopeless && now(g.hopeless)) || !can(g.win) ? 'lost' : 'open';
}
/** 一旦成立就不會變回去的 @param {any} c */
const fixed = c => !LAST.includes(nameOf(c)) && !['chose', 'restarts'].includes(nameOf(c));

/**
 * 重來：回到走過的那一段的開頭。那一段和**後面每一步**（結果、選擇、航程）都清掉，前面的不動。後面那幾段重來過的次數併進這一段，總次數只增不減 @param {ChainRun} run @param {string} step 步驟代號 @returns {ChainRun}
 */
export function redo(run, step) {
  const i = run.path.findIndex(s => s.kind === 'seg' && s.step === step); if (i < 0) throw Error('沒打過這一段：' + step);
  const s = /** @type {SegStep} */ (run.path[i]); return { ...run, path: [...run.path.slice(0, i), { ...s, restarts: run.path.slice(i).reduce((n, x) => n + (x.kind === 'seg' ? x.restarts : 0), 1), result: null }] };
}

// ════════ 四、整條鏈的輸贏與星數 ════════

/**
 * 只有這一個地方出。三種情形：
 *   最後一步就是段、而且打到了 → 那一段已經判過，照抄（只有一段的鏈也是這樣）
 *   整條鏈有任務，停在別的地方（中間就停、打完還有航程或選擇、後面的步都跳過）→ 走完才判這一次
 *   整條鏈沒有任務 → 看最後打的那一段自己的；`stars: "average"` 每段平均
 * @param {ChainRun} run @param {Pack} P @returns {ChainResult}
 */
export function settleChain(run, P) {
  if (nextStep(run, P).kind !== 'end') throw Error('還沒走完');
  const segs = fought(run), last = segs.at(-1), r = last?.result; if (!last || !r) throw Error('一段都沒打');
  const cap = capOf(run), none = /** @type {ChainResult['stars']} */ ([{ ok: false }, { ok: false }, { ok: false }]);
  const out = (/** @type {'win' | 'lose' | 'partial'} */ outcome, /** @type {ChainResult['stars']} */ stars, /** @type {number} */ partial, text = '') => {
    const s = /** @type {ChainResult['stars']} */ (/** @type {unknown} */ (stars.map((x, i) => ({ ...x, ok: outcome === 'win' && x.ok && i < cap })))), p = /** @type {0 | 1 | 2} */ (outcome === 'partial' ? Math.min(partial, cap) : 0);
    return { outcome, because: { text: text || (outcome === 'win' ? 'end.win' : 'end.' + r.ended), args: {} }, stars: s, partialStars: p, total: /** @type {0 | 1 | 2 | 3} */ (outcome === 'win' ? s.filter(x => x.ok).length : p), at: last.step };
  };
  if (chainGoal(run, resolved(run, P)) && r.outcome === 'done') {
    const g = wholeGoal(run, P), stopped = r.chain === 'stop', win = (!stopped || (r.ended === 'timeout' && !g.hold)) && !(g.lose && judge(g.lose, run, P)) && judge(g.win, run, P);
    // 場長上限到了，可是前面的段已經達標：到上限「沒達標」才輸，所以算贏
    const v = settleOne({ ...g, base: 0 }, r.ended, c => judge(c, run, P), { wonAt: win ? usedSec(run) : null, cap, due: !stopped });   // 半路停下來的，要守的部分達成不算
    return out(/** @type {any} */ (v.outcome), /** @type {any} */ (v.stars), v.partialStars, v.text);
  }
  if (r.outcome === 'done') { if (r.chain !== 'stop') throw Error(`走到 ${last.step} 就沒有了，可是沒有人判輸贏`); return out('lose', none, 0); }   // 還沒走到有任務的那一段就停了
  let stars = r.stars ?? none;
  if (!chainGoal(run, resolved(run, P)) && P.file.result?.stars === 'average' && r.outcome === 'win') {   // 每段各三顆，取平均、小數捨去；贏了至少一顆
    const n = Math.max(1, Math.floor(segs.reduce((x, s) => x + (s.result?.outcome === 'win' ? s.result.stars?.filter(k => k.ok).length ?? 0 : s.result?.partialStars ?? 0), 0) / segs.length)); stars = /** @type {any} */ ([0, 1, 2].map(i => ({ ok: i < n })));
  }
  return out(r.outcome, stars, r.partialStars, /** @type {any} */ (r).text);
}

// ════════ 五、組開戰設定：誰開、帶入什麼（0-5d 定案，沒改） ════════

/** 角色的單位記在哪個名字底下：`shareWith` 寫被共用的那一個 @param {any} S @param {string} g */
export const unitOf = (S, g) => S.roles?.[g]?.shareWith ?? g;
/** 這一段誰開：玩家、電腦、不出場。電腦開的和玩家開的一樣有單位、一樣記進結果 @param {any} S @param {string | null} me @param {ChainRun} run @param {any} B 套好補丁的 @returns {Record<string, 'player' | 'ai' | 'absent'>} */
export function crew(S, me, run, B) {
  /** @type {Record<string, 'player' | 'ai' | 'absent'>} */ const out = {}, mine = me ? unitOf(S, me) : null;
  for (const r in S.roles) {
    const R = S.roles[r]; if (R.shareWith) continue;       // 同一個單位只算一次
    const has = (R.unit ?? '@arms') !== '@arms' || B.arms[run.arms]?.units?.[r];
    out[r] = r === mine ? 'player' : !has || R.ifNotChosen === 'absent' ? 'absent' : 'ai';
  }
  return out;
}

/**
 * 帶入：最後一步（還沒打）每個分隊、角色開場是什麼樣子，是從哪一步來的。
 * @param {ChainRun} run @param {Pack} P
 * @returns {{ init: Record<string, any>, from: Record<string, number>, world: Record<string, any>, vals: Record<string, any>, crew: Record<string, 'player' | 'ai' | 'absent'>, miss: string[] }}
 */
export function carryIn(run, P) {
  const cur = run.path.at(-1); if (cur?.kind !== 'seg' || cur.result) throw Error('最後一步不是還沒打的段');
  const B = resolved(run, P), S = byId(B.segments, cur.seg), prev = run.path.slice(0, -1), who = crew(S, cur.role, run, B);
  const miss = /** @type {string[]} */ ([]), init = /** @type {Record<string, any>} */ ({}), world = /** @type {Record<string, any>} */ ({}), vals = /** @type {Record<string, any>} */ ({});
  const from = /** @type {Record<string, number>} */ ({}), wfrom = /** @type {Record<string, number>} */ ({});
  for (const g of S.groups) init[g.id] = clone(g.initial ?? {});
  for (const r in who) if (who[r] !== 'absent') init[r] = clone(S.roles[r].initial ?? {});
  /** `from` 指的那一步：步驟代號＝那一步；段的代號＝最近走過那一段的那一次 @param {string} f */
  const src = f => prev.findLastIndex(s => s.kind === 'seg' && (s.step === f || s.seg === f));
  /** 分隊 → 找得到的來源 @type {Map<string, { i: number, us: UnitResult[], fields: string[] }[]>} */ const got = new Map();
  for (const c of S.carry ?? []) {
    const i = src(c.from), step = i < 0 ? null : /** @type {SegStep} */ (prev[i]), r = step?.result;
    if (c.group) {
      const g = unitOf(S, c.group); if (who[g] === 'absent') continue; if (!(g in init)) { miss.push(`${g}：這一段沒有這個分隊或角色`); continue; }
      if (!got.has(g)) got.set(g, []); if (!r || !step) continue;
      const there = unitOf(byId(B.segments, step.seg), c.group), us = r.units.filter(u => u.group === there);
      if (us.length) got.get(g)?.push({ i, us: who[g] ? us.slice(-1) : us, fields: c.fields }); // 角色換過機：最後那一架
    } else if (c.world) { for (const w of c.world) if (r && (wfrom[w] ?? -1) < i) { wfrom[w] = i; world[w] = /** @type {any} */ (r.worldState)[w]; } }
    else {
      const g = c.count.ammo ? unitOf(byId(B.segments, step?.seg ?? c.from) ?? S, c.count.ammo) : null, u = g ? r?.units.filter(x => x.group === g).at(-1) : null;
      if (r && (!g || u)) { if ((from['=' + c.as] ?? -1) < i) { from['=' + c.as] = i; vals[c.as] = c.count.when ? +judge(c.count.when, { ...run, path: prev }, P) : g ? u?.ammo : r.units.filter(x => x.group === c.count.group && x.life === 'ok').length; } }
      else if (!(c.as in vals)) { if (S.ifSkipped?.[c.as] === undefined) miss.push(`${c.as}：來源沒走過，ifSkipped 也沒寫`); else vals[c.as] = S.ifSkipped[c.as]; }
    }
  }
  for (const [g, l] of got) {
    if (!l.length) { const d = S.ifSkipped?.[g]; if (!d) miss.push(`${g}：來源沒走過，ifSkipped 也沒寫`); else Object.assign(init[g], clone(d)); continue; }
    const top = l.reduce((a, b) => b.i >= a.i ? b : a);
    if (who[g] && top.us[0].life === 'gone') { if (who[g] === 'ai') { who[g] = 'absent'; delete init[g]; } else from[g + '.新的'] = top.i; continue; } // 玩家換新的一架，用這一段自己的開場狀態；電腦開的沒了就不出場
    for (const { i, us, fields } of l) for (const f of fields) if ((from[g + '.' + f] ?? -1) <= i) { from[g + '.' + f] = i; init[g][f] = us.map(u => f === 'alive' ? { life: u.life, rest: u.rest, left: u.left } : /** @type {any} */ (u)[f]); }
  }
  for (const g of S.groups) if (isObj(g.count) && !(g.count.by in vals)) miss.push(`${g.id}：數量要的 ${g.count.by} 沒有`);
  // 航程：比帶入來源晚的蓋過去
  prev.forEach((s, i) => { if (s.kind === 'transit') for (const u of /** @type {any} */ (s.out).units ?? []) if (init[u.group]) for (const f of ['fuel', 'zones']) if (f in u && (from[u.group + '.' + f] ?? from[u.group + '.新的'] ?? -1) < i) { from[u.group + '.' + f] = i; init[u.group][f] = [u[f]]; } });
  for (const k in wfrom) from['世界.' + k] = wfrom[k];
  return { init, from, world, vals, crew: who, miss };
}

/**
 * 換版：存著的整場紀錄和這一版內容對一次。更早走過的步不在了就當成沒走過；現在這一步、它的段或角色、整條鏈不在了，回到該場開頭。
 * 升格式（`schema`）不在這裡示範。
 * @param {ChainRun} saved @param {any} B 這一版的戰役檔 @returns {{ run: ChainRun | null, dropped: string[] }}
 */
export function fitRun(saved, B) {
  const ch = byId(B.chains, saved.chain), last = saved.path.at(-1), dropped = /** @type {string[]} */ ([]); if (!ch) return { run: null, dropped };
  const ids = ch.steps.map(stepId), S = last?.kind === 'seg' ? byId(B.segments, last.seg) : null;
  if (last && (!ids.includes(last.step) || (last.kind === 'seg' && (!S || (last.role && !S.roles[last.role]))))) return { run: null, dropped };
  const path = saved.path.filter(s => { const ok = ids.includes(s.step) && (s.kind !== 'seg' || byId(B.segments, s.seg)) && (s.kind !== 'choice' || byId(byId(B.choices, s.choice)?.options, s.picked)); if (!ok) dropped.push(s.step); return ok; });
  const variants = saved.variants.filter(v => byId(B.variants, v) || (dropped.push(v), false));
  return { run: { ...saved, path, variants }, dropped };
}

// ════════ 六、開場前就要擋下的壞路線（檢查工具照這個做） ════════

/** 一條鏈用得到的兵器與無雙 @param {any} ch @returns {[string, 0 | 2 | 3][]} */
export const combosOf = ch => [...ch.arms.map((/** @type {string} */ a) => [a, 0]), ...(ch.rampageArms ?? ch.arms).flatMap((/** @type {string} */ a) => [[a, 2], [a, 3]])];
/** 開頭的整場紀錄 @param {any} B @param {any} ch @param {string} arms @param {number} rampage @param {object} [more] @returns {ChainRun} */
export const fresh = (B, ch, arms, rampage, more = {}) => /** @type {any} */ ({ schema: 1, campaign: B.id, scene: ch.scene, chain: ch.id, arms, rampage, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [], ...more });

/** @param {Pack} P @returns {string[]} 每一條一句；空的＝都走得完、都有人判 */
export function checkRoutes(P) {
  const B = P.file, segs = Object.fromEntries(B.segments.map((/** @type {any} */ s) => [s.id, s])); /** @type {Set<string>} */ const bad = new Set();
  for (const ch of B.chains) {
    const ids = ch.steps.map(stepId), E = (/** @type {string} */ m) => bad.add(`chains.${ch.id}：${m}`), segSteps = ch.steps.filter((/** @type {any} */ s) => s.seg), many = segSteps.length > 1 || !ch.steps.at(-1).seg;
    if (new Set(ids).size !== ids.length) { E('步驟代號重複'); continue; }
    let stop = false; const firstSeg = ch.steps.findIndex((/** @type {any} */ s) => s.seg);
    ch.steps.forEach((/** @type {any} */ s, /** @type {number} */ i) => {
      const q = s.choices ?? (s.transit && byId(B.transits, s.transit)?.options);
      if (q && !byId(B.choices, q)) { E(`${ids[i]} 要的選擇 ${q} 不存在`); stop = true; }
      for (const o of q ? byId(B.choices, q)?.options ?? [] : []) for (const e of o.effect ?? []) {
        if (e.goto && e.goto !== 'end') { const j = ids.indexOf(e.goto); if (j < 0) E(`${ids[i]} 的選項 ${o.id} 要跳到 ${e.goto}，這條鏈沒有這一步`); else if (j <= i) E(`${ids[i]} 的選項 ${o.id} 往回跳到 ${e.goto}，會繞圈`); if (j <= i) stop = true; }
        if (i > firstSeg && hitsGoal(e, ch.id)) E(`${ids[i]} 的選項 ${o.id} 改了任務，可是前面已經打過一段：任務只能在第一段以前改`);
      }
      if (s.seg && !segs[s.seg]) { E(`沒有段 ${s.seg}`); stop = true; }
      if (s.seg && !s.roles?.length) { E(`${ids[i]} 沒有角色可以選`); stop = true; }
      for (const r of s.seg && segs[s.seg] ? s.roles ?? [] : []) if (!segs[s.seg].roles[r]) { E(`${ids[i]} 沒有角色 ${r}`); stop = true; }
    });
    for (const s of segSteps) for (const ev of segs[s.seg]?.events ?? []) for (const q of [ev.do].flat().map((/** @type {any} */ d) => d?.choice).filter(Boolean)) for (const o of byId(B.choices, q)?.options ?? []) if ((o.effect ?? []).some((/** @type {any} */ e) => hitsGoal(e, ch.id))) E(`${s.seg} 戰鬥中的選項 ${o.id} 改了任務：任務只能在第一段以前改`);
    if (stop) continue;
    // 帶入接不到：來源在這條鏈裡，可是排在後面
    ch.steps.forEach((/** @type {any} */ s, /** @type {number} */ i) => { for (const c of s.seg ? segs[s.seg].carry ?? [] : []) {
      const at = (/** @type {any} */ x) => x.steps.findIndex((/** @type {any} */ y) => stepId(y) === c.from || y.seg === c.from), to = (/** @type {any} */ x) => x.steps.findLastIndex((/** @type {any} */ y) => y.seg === s.seg);
      if (!B.chains.some((/** @type {any} */ x) => at(x) >= 0 && at(x) < to(x))) E(`${ids[i]} 要從 ${c.from} 帶 ${c.group ?? c.as ?? '世界'}，可是${at(ch) < 0 ? '沒有這一段' : '它排在後面'}`);
    } });
    for (const [arms, rampage] of combosOf(ch)) {
      const run0 = fresh(B, ch, arms, rampage), D = resolved(run0, P), whole = chainGoal(run0, D), g = whole ? wholeGoal(run0, P) : null, name = `${arms}${rampage ? ' ×' + rampage : ''}`;
      ch.steps.forEach((/** @type {any} */ s, /** @type {number} */ i) => { if (!s.seg) return; const S = byId(D.segments, s.seg);
        for (const r of s.roles) {
          if ((S.roles[r].unit ?? '@arms') === '@arms' && !B.arms[arms]?.units?.[r]) E(`${ids[i]} 的角色 ${r} 在 ${arms} 沒有機種`);
          // 打不完：好幾段的鏈，每一段都要有自己的收場。例外只有「整條鏈沒有任務、這個角色在這一段有」，照單段規則收
          if (many && !S.endWhen && (whole || !ownGoal(S, r, run0))) E(`${ids[i]}（${r}、${name}）沒有 endWhen，這一段打不完`);
          if (many && !whole && !S.endWhen && ownGoal(S, r, run0) && !(S.events ?? []).some((/** @type {any} */ e) => [e.do].flat().some((/** @type {any} */ d) => d?.end))) { const t = taskOf({ ...run0, path: [/** @type {any} */ ({ kind: 'seg', step: ids[i], seg: s.seg, role: r, restarts: 0, result: null })] }, P); if (t.hold) E(`${ids[i]}（${r}、${name}）的任務要守到收場，卻沒寫什麼時候收`); }
          for (const [k, G] of Object.entries(S.roles[r].goal ?? {})) if (G && typeof G === 'object' && 'hopeless' in G) E(`${ids[i]} 的 ${r} 把 hopeless 寫在段的任務（${k}）：只有整條鏈的任務用得到`);
          if (many && S.endWhen && !timed(S.endWhen)) E(`${ids[i]} 的 endWhen 沒有時間保底`);
          if (leaves(S.endWhen).some(x => 'win' in x)) { const t = taskOf({ ...run0, path: [/** @type {any} */ ({ kind: 'seg', step: ids[i], seg: s.seg, role: r, restarts: 0, result: null })] }, P); if (t.mid || t.hold) E(`${ids[i]}（${r}、${name}）的 endWhen 寫了 win，可是${t.mid ? '這是中間段，沒有輸贏' : '這一段的任務要守到收場才會贏'}，永遠不會成立`); }
          if (!many && [S.roles[r].onPlayerLost].flat().some((/** @type {any} */ x) => x?.when === 'next-seg')) E(`${ids[i]} 的 ${r} 寫了 next-seg，可是只有這一段`);
        } });
      // 任務要看的段：這條鏈要有，而且不能同時寫「這一段」和「每一段」
      /** @type {[string, any][]} */ const asks = [...(g ? /** @type {[string, any][]} */ ([['win', g.win], ['lose', g.lose], ['hopeless', g.hopeless], ...g.stars.map((/** @type {any} */ c, /** @type {number} */ i) => ['stars.' + i, c]), ...(g.partial ?? []).map((/** @type {any} */ p, /** @type {number} */ i) => ['partial.' + i, p.when]), ...(rampage ? [] : (chainOf(run0, D).goal[arms]?.orders ?? []).map((/** @type {any} */ o) => ['orders.' + o.id, o.when]))]) : []), ...ch.steps.map((/** @type {any} */ s) => [stepId(s) + '.when', s.when])];
      for (const [where, c] of asks) for (const x of leaves(c)) { const w = argsOf(x).segment; const none = !w && argsOf(x).group ? groupsOf(x, run0, P).filter(q => q !== 'player' && !segSteps.some((/** @type {any} */ s) => { return inSeg(byId(D.segments, s.seg), q); })) : []; if (none.length) E(`${where} 問的隊 ${none.join('、')}，這條鏈每一段都沒有`); if (w && !ch.steps.some((/** @type {any} */ s) => s.seg === w)) E(`${where} 要看 ${w} 那一段，這條鏈沒有它`); if (w && argsOf(x).eachSegment) E(`${where} 同時寫了 segment 和 eachSegment`); }
      if (whole) for (const s of segSteps) for (const r of s.roles) if (ownGoal(byId(D.segments, s.seg), r, run0) && !B.chains.some((/** @type {any} */ c) => c !== ch && c.steps.some((/** @type {any} */ x) => x.seg === s.seg))) E(`${stepId(s)} 的 ${r} 有自己的 goal，可是整條鏈有一套任務，它永遠不會用到`);
      /** 前面走過的段也有同名的隊伍：要嘛帶過來，要嘛明寫從新的開始，不准悄悄變回全新 @param {any} s @param {string[]} trail */
      const renew = (s, trail) => {
        const S = segs[s.seg], kept = new Set([...(S.carry ?? []).map((/** @type {any} */ c) => c.group && unitOf(S, c.group)), ...(S.fresh ?? [])]), names = (/** @type {any} */ X) => [...X.groups.map((/** @type {any} */ x) => x.id), ...Object.keys(X.roles).filter(r => !X.roles[r].shareWith)];
        for (const id of trail) { const b = segs[ch.steps[ids.indexOf(id)]?.seg]; const l = b ? names(S).filter(n => !kept.has(n) && names(b).includes(n)) : []; if (l.length) E(`${stepId(s)} 的 ${l.join('、')} 在 ${id} 就有了：寫 carry 帶過來，或寫進 fresh 表示故意從新的開始`); }
      };
      /** 每一條路線；條件不知道答案的兩種都走 @param {number} i @param {any} last @param {Record<string, string>} chose @param {string[]} trail */
      const go = (i, last, chose, trail) => {
        for (; i < ids.length; i++) {
          const s = ch.steps[i], w = maybe(s.when, chose); if (w === false) continue;
          if (w === null) go(i + 1, last, chose, trail);
          if (s.seg) { renew(s, trail); last = s; trail = [...trail, ids[i]]; continue; }
          const q = s.choices ?? byId(B.transits, s.transit)?.options; if (!q) continue;
          for (const o of byId(B.choices, q).options) if (maybe(o.showIf, chose) !== false) { const t = o.effect?.find((/** @type {any} */ e) => e.goto)?.goto; go(t === 'end' ? ids.length : t ? ids.indexOf(t) : i + 1, last, { ...chose, [q]: o.id }, [...trail, `${ids[i]}=${o.id}`]); }
          return;
        }
        if (!last) E(`路線 ${trail.join(' → ') || '（空的）'} 一段都沒打就結束`);
        else if (!whole) for (const r of last.roles) if (!ownGoal(byId(D.segments, last.seg), r, run0)) E(`路線 ${trail.join(' → ')} 停在 ${stepId(last)}，鏈和這一段（${r}）都沒有 goal，沒有人判輸贏`);
      };
      go(0, null, {}, []);
    }
  }
  return [...bad];
}
/** 這個補丁會不會動到這條鏈的任務：改任務裡的一格，或把包著它的整塊換掉 @param {any} e @param {string} id */
const hitsGoal = (e, id) => { const p = e.set ?? e.add ?? e.remove, g = `chains.${id}.goal`; return typeof p === 'string' && (p === g || p.startsWith(g + '.') || g.startsWith(p + '.')); };
/** 收場有沒有時間保底：最外層是 `{"t": 秒}`，或放進 `any`。從某件事起算的不算 @param {any} c @returns {boolean} */
const timed = c => 't' in c ? typeof c.t === 'number' || !c.t.after : Array.isArray(c.any) && c.any.some(timed);
/** 只知道選過什麼時，條件成不成立；不知道是 null @param {any} c @param {Record<string, string>} chose @returns {boolean | null} */
function maybe(c, chose) {
  if (!c) return true;
  if (c.not) { const v = maybe(c.not, chose); return v === null ? null : !v; }
  if (c.all) { const v = c.all.map((/** @type {any} */ x) => maybe(x, chose)); return v.includes(false) ? false : v.includes(null) ? null : true; }
  if (c.any) { const v = c.any.map((/** @type {any} */ x) => maybe(x, chose)); return v.includes(true) ? true : v.includes(null) ? null : false; }
  if (c.chose) return chose[c.chose.choice] === c.chose.option;
  return null;
}
