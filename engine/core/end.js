// 什麼時候收場、怎麼判輸贏與星數（只有一段的戰役，0-5a 第 17 題）。好幾段的（中間段不分輸贏、整條鏈只判一次）等 0-5e 定案後接在這裡。
import limits from './limits.json' with { type: 'json' };
import { STEP } from './geom.js';
/** @typedef {import('../public.d.ts').RampageSetup} RampageSetup */
/** @typedef {import('../public.d.ts').SegEnd} SegEnd */
/** @typedef {import('../public.d.ts').StarResult} StarResult */
/** 換好的任務：核心在戰鬥中、收場時都只看這一份。`hold`＝贏的條件裡有要守到收場的；`partial` 每一條也有自己的 `hold` @typedef {{ win: any, lose?: any, stars: any[], partial?: any[], hold: boolean }} Goal */
/** 條件表：每一種條件要不要守到收場 @typedef {Record<string, 'yes' | 'atMost' | 'no'>} Kinds */
/** 核心對一個條件的判定 @typedef {(leaf: any) => boolean} Seen */

const isObj = (/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v);
const nameOf = (/** @type {any} */ c) => Object.keys(c)[0];
const parts = (/** @type {any} */ c) => c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);
// 分兩種任務，`goal.hold` 由 schema/ 算好，核心只讀：
//   打得到就贏的（false）：條件成立那一步就贏。收場時先**停手**：玩家不再出手，只等已經打出去的、已經打中的、和飛回去的有結果。
//   要守到收場的（true）：只在這一段自己的收場那一步才會贏；提早離開＝沒守到。
// 出口只有七個（tick 裡 1 到 7）。彈藥打光、敵人清光都不是出口：只決定畫面給哪一顆鍵。

/** @param {any} c @param {any[]} [out] @returns {any[]} */
export function leaves(c, out = []) { if (!c) return out; const l = parts(c); if (l) for (const x of l) leaves(x, out); else if (c.not) leaves(c.not, out); else out.push(c); return out; }
/** 有沒有要守到收場的。每一種條件是哪一類，只讀條件表（現在是 `docs/plans/08-conditions.json`，`engine/schema/` 做好後在那裡）：`yes` 要守；`atMost` 只寫「最多」才算；`no` 不算。`not` 一律算 @param {any} c @param {Kinds} kinds @returns {boolean} */
export function guarded(c, kinds) {
  const l = parts(c); if (l) return l.some((/** @type {any} */ x) => guarded(x, kinds)); if (c.not) return true;
  const k = nameOf(c), a = c[k], most = isObj(a) && ('atMost' in a || 'atMostFrac' in a || 'maxRun' in a) && !('atLeast' in a || 'atLeastFrac' in a);
  if (!kinds[k]) throw Error('條件表沒有 ' + k);
  return kinds[k] === 'yes' || (kinds[k] === 'atMost' && most);
}
/**
 * 條件成不成立；`seen` 是核心每一種條件的判定。
 * @param {any} c @param {Seen} seen @param {number | null} [winSec] 贏的那一刻是第幾秒，判星星才有
 * @param {(after: string) => number | null} [since] 到贏的那一刻為止，`after` 那件事是第幾秒發生的；沒發生過是 null
 * @returns {boolean}
 */
export function holds(c, seen, winSec = null, since = () => null) {
  const each = (/** @type {any} */ x) => holds(x, seen, winSec, since);
  if (c.all) return c.all.every(each);
  if (c.any) return c.any.some(each);
  if (Array.isArray(c.of)) return c.of.filter(each).length >= c.atLeast;
  if (c.not) return !each(c.not);
  if ('win' in c) {
    if (winSec === null || c.win === true) return winSec !== null;
    const from = c.win.after ? since(c.win.after) : 0;       // 有 after：從那件事發生的時刻起算；沒發生過就不成立
    return from !== null && winSec - from <= c.win.within;
  }
  return seen(c);
}
/** 場長上限到了沒 @param {RampageSetup | null} r @param {number} step */
export const timeUp = (r, step) => !!r && r.usedSec + step * STEP >= r.failAfterSec;

/** 停手以後等船傷有結果最多幾秒、最後一次命中之後先看幾秒、整段的時間保底、「看結算」沒按幾秒就自己收（都是預設值，放 `Limits.guard`） */
const GUARD = limits.guard;
/** 這一步核心看到的 @typedef {object} Now
 * @property {number} sec
 * @property {Seen} seen
 * @property {(after: string) => number | null} [since]
 * @property {'end' | 'ask' | 'script-win' | 'script-lose' | null} [own] 這一段自己的收場成立了：`endWhen` 與 `end: true` 是 `end`，`end` 帶 `ask` 是 `ask`，寫死的是另外兩個
 * @property {'leave' | 'retry' | null} [key] 玩家按了哪一顆：離開（「返航」「結算」「看結算」、暫停頁的「結束這一場」，都是同一件事）、重來
 * @property {'end' | 'ai-takeover' | null} [lost] 玩家沒了，而且不再換：命用完、`next-seg` 而後面沒有段，都是 `end`
 * @property {boolean} [needs] 玩家沒了那一刻，`needs` 做到了沒
 * @property {boolean} [timeUp] 無雙的場長上限到了
 * @property {number} [segSec] 這一段自己寫了時間（`endWhen` 或時間表 `end` 的 `t`）就用最晚的那個，代替整段的時間保底
 * @property {boolean} [enemies] 還有能動的敵人，或時間表、進場表還會放；沒寫當有。**只決定「快轉」鍵給不給，不決定收場**
 * @property {boolean} [inflight] 玩家射出去的還有沒落地的
 * @property {number} [hitAgo] 玩家最後一次命中是幾秒以前；沒中過不寫
 * @property {(group: any) => boolean} [sinking] 這幾隊裡有沒有受了致命傷還沒沉、或正在沉而沉法還沒定的
 */
/** 到底拿到什麼、或最多還拿得到什麼 @typedef {{ win: boolean, stars: boolean[], part: number }} Hope */
/**
 * 收場走到哪。`stopAt`＝第幾秒開始停手等結果；`can`＝停手那一步最多還拿得到什麼，之後贏與星星不會再變多；`due`＝這一段自己的收場到了；`gone`＝玩家沒了
 * @typedef {{ wonAt: number | null, stopAt: number | null, why: SegEnd | null, can: Hope | null, due: boolean, gone: boolean, cap: 1 | 3, ask: number | null, ended: SegEnd | null }} State
 */
/** @returns {State} */
export const begin = () => ({ wonAt: null, stopAt: null, why: null, can: null, due: false, gone: false, cap: 3, ask: null, ended: null });

/**
 * 停手以後，還可能自己成立的是哪幾種條件：`shot` 打出去的還沒落地；`harm` 同上，再加已經打中的傷還在發作；`travel` 飛回去、開過去；其他的都要人在場上做，停手就沒有了。
 * 每一種條件都要在這裡或在 `STAY` 裡，少一種測試就紅。
 */
export const AFTER = /** @type {Record<string, 'shot' | 'harm' | 'travel'>} */ (Object.fromEntries([
  ...['hit', 'straddle', 'close', 'dive', 'strafe-chain', 'streak', 'hit-rate', 'forced-turn', 'enemy-withdraw', 'seal', 'breach'].map(k => [k, 'shot']),
  ...['sink', 'destroy', 'cleared', 'doomed', 'disabled', 'heel', 'flightdeck-out', 'sink-class', 'tonnage', 'fire-spread', 'shoot-down'].map(k => [k, 'harm']),
  ...['escape', 'returned', 'reach'].map(k => [k, 'travel'])]));
/** 停手就沒有了的（要守的也在這裡：它們看現在成不成立） */
export const STAY = ['win', 'protect', 'protect-failed', 'damage-taken', 'state-time', 'usable', 'hull', 'restarts', 'player-lost', 'survive', 'undetected', 'released', 'chose', 'time-bought', 'deny-arrival', 'escort', 'capture', 'hold', 'survive-until', 'cease-fire', 'fuel', 'no-friendly-fire', 'no-hit-tag', 't', 'pinned', 'dodged', 'coverage', 'procedure', 'keep-in-box', 'inflight', 'sequence' /* 看裡面每一步 */];

/** 現在不成立、可是停手以後也可能成立的 @param {any} c @param {State} st @param {Now} w @returns {boolean} */
function may(c, st, w) {
  const k = nameOf(c), a = c[k], kind = AFTER[k];
  if (k === 'sequence') return a.steps.some((/** @type {any} */ x) => leaves(x).some(y => !w.seen(y) && may(y, st, w)));
  if (kind === 'travel') return !st.gone && !st.due;                                             // 路上：那架還在，而且這一段的時間還沒到
  if (!kind || (st.stopAt !== null && w.sec - st.stopAt >= GUARD.settleSec)) return false;
  return !!w.inflight || (kind === 'harm' && ((w.hitAgo ?? Infinity) < GUARD.quietSec || !!w.sinking?.(a?.group)));
}
/** 拿得到什麼。`best`＝把 `may` 的都當成會成立（`not` 不當，它不在 `AFTER` 裡） @param {Goal} goal @param {State} st @param {Now} w @param {boolean} best @returns {Hope} */
export function hope(goal, st, w, best) {
  /** @param {any} c @param {number | null} at @returns {boolean} */
  const ok = (c, at) => { const l = parts(c); if (l) { const n = l.filter((/** @type {any} */ x) => ok(x, at)).length; return c.all ? n === l.length : n >= (c.any ? 1 : c.atLeast); }
    return holds(c, w.seen, at, w.since) || (best && may(c, st, w)); };
  const can = st.can, at = st.wonAt ?? ((can?.win ?? true) && ok(goal.win, null) ? w.sec : null);
  return { win: at !== null, stars: goal.stars.map((s, i) => at !== null && i < st.cap && (can?.stars[i] ?? true) && ok(s, at)),
    part: Math.min(st.cap, Math.max(0, ...(goal.partial ?? []).filter(p => ok(p.when, null)).map(p => p.stars))) };
}
/** 「重來」鍵現在給不給：還沒贏，而且打出去的不會自己贏 @param {Goal} goal @param {State} st @param {Now} w */
export const canRetry = (goal, st, w) => st.wonAt === null && (goal.hold || !hope(goal, st, w, true).win);
/** 「快轉」鍵給不給。**快轉只是跑得快：判法一條都不變**，所以下面的 `tick` 沒有它 @param {State} st @param {Now} w */
export const canFast = (st, w) => w.enemies === false || st.gone || st.stopAt !== null;

/**
 * 每一次判定叫一次（0.1 秒）；回傳新的狀態，`ended` 有值就收場。`afterWin`＝贏了以後還能打幾秒（`mode.json` 的 `afterWinSec`）
 * @param {State} s0 @param {Goal} goal @param {Now} w @param {number} [afterWin] @returns {State}
 */
export function tick(s0, goal, w, afterWin = 0) {
  if (s0.ended) return s0;
  const st = { ...s0 }, { sec } = w, won = (st.can?.win ?? true) && holds(goal.win, w.seen);
  const end = (/** @type {SegEnd} */ why) => ({ ...st, ended: why });
  /** 停手等結果。要守的不等：當場判 @param {SegEnd} why */
  const stop = why => { if (st.stopAt === null) { st.can = hope(goal, st, w, true); st.stopAt = sec; st.why = why; } };
  // 1 寫死的
  if (w.own === 'script-lose') return end('script-lose');
  if (w.own === 'script-win') { st.wonAt ??= sec; return end('script-win'); }
  // 2 輸贏。打得到就贏的：同一步都成立算贏。要守的：輸先看，贏等收場
  if (st.wonAt === null) { if (!goal.hold && won) st.wonAt = sec; else if (goal.lose && holds(goal.lose, w.seen)) return end('failed'); }
  // 3 這一段自己的收場：`endWhen`、`end`，都沒寫就是整段的時間保底。要守的只有在這一步才會贏
  if (st.ask === null && !st.due && (w.own || sec >= (w.segSec ?? GUARD.segMaxSec))) { if (goal.hold && won) st.wonAt = sec; if (w.own === 'ask') st.ask = sec; else st.due = true; }
  if (st.ask !== null && sec - st.ask >= GUARD.askSec) st.due = true;                           // 「看結算」沒按：90 秒後自己收
  if (st.due) { if (goal.hold) return end('over'); stop('over'); }
  // 4 場長上限到了還沒贏
  if (w.timeUp && st.wonAt === null) return end('timeout');
  // 5 玩家沒了。離開以後那架還是玩家的，一樣算
  if (w.lost && !st.gone) { st.gone = true; if (st.wonAt !== null) { if (goal.hold) return end('lost'); stop('lost'); } else if (w.lost === 'end') return end('lost'); else if (!w.needs) st.cap = 1; }
  // 6 玩家自己走：重來；離開。要守的還沒到收場就走＝沒守到
  if (w.key === 'retry' && canRetry(goal, st, w)) return end('failed');
  if (w.key === 'leave') { const why = st.wonAt !== null ? 'won' : 'over'; if (goal.hold) return end(why); stop(why); }
  // 7 贏了，補戰果的時間用完；玩家已經不在座位上就不用再給
  if (st.wonAt !== null && !goal.hold && st.ask === null && (st.gone || sec - st.wonAt >= afterWin)) stop('won');
  // 停手以後：沒有東西還會變，就收
  if (st.stopAt !== null && JSON.stringify(hope(goal, st, w, false)) === JSON.stringify(hope(goal, st, w, true))) return end(/** @type {SegEnd} */ (st.why));
  return st;
}
/**
 * 收場那一步：輸贏、三顆星、部分達成。**贏不贏只看 `wonAt`**，由 `tick` 定，這裡不再猜。
 * @param {Goal} goal @param {SegEnd} ended @param {Seen} seen @param {{ wonAt: number | null, cap?: 1 | 3, can?: Hope | null, due?: boolean, since?: (after: string) => number | null }} at `cap`＝最多幾顆星；`can`＝停手那一步最多還拿得到什麼；`due`＝打到這一段自己的收場了
 */
export function settleOne(goal, ended, seen, at) {
  const cap = at.cap ?? 3, winSec = at.wonAt;
  // 部分達成裡有要守的，也只有打到這一段自己的收場才算，不然提早走也有星
  const part = winSec === null ? (goal.partial ?? []).filter(p => holds(p.when, seen) && (at.due || !p.hold)).sort((a, b) => b.stars - a.stars)[0] : null;
  const stars = /** @type {[StarResult, StarResult, StarResult]} */ (goal.stars.map((s, i) => ({ ok: winSec !== null && i < cap && (at.can?.stars[i] ?? true) && holds(s, seen, winSec, at.since) })));
  const partialStars = part ? Math.min(part.stars, cap) : 0;
  return { outcome: winSec !== null ? 'win' : part ? 'partial' : 'lose', stars, partialStars, total: winSec !== null ? stars.filter(s => s.ok).length : partialStars, ended };
}
