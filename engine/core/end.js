// 什麼時候收場、怎麼判輸贏與星數（0-5a 第 17 題）。每一段都用同一個 `tick`、同樣七個出口；好幾段的只差在任務那一份多寫了哪幾格，由 `chain.js` 的 `taskOf` 填。
import limits from './limits.json' with { type: 'json' };
import { STEP } from './geom.js';
/** @typedef {import('../public.d.ts').RampageSetup} RampageSetup */
/** @typedef {import('../public.d.ts').SegEnd} SegEnd */
/** @typedef {import('../public.d.ts').StarResult} StarResult */
/** 換好的任務：核心在戰鬥中、收場時都只看這一份。`hold`＝贏的條件裡有要守到收場的；`partial` 每一條也有自己的 `hold`。
 * 後面幾格只有好幾段的鏈才有（`chain.js` 的 `taskOf` 填）：
 * `whole`＝這是整條鏈的任務，在最後一段判：前面做到的也算，所以條件成立不收場，等這一段自己的收場；
 * `mid`＝中間段：沒有輸贏，只收場、只記做到多少。`watch`＝整條鏈會問到的條件；`runs`＝這一段有任務要保住的，收場時連敵人已經射出去的也等它落地；`keep`＝哪幾顆星問到別人的事（保住誰、別人沒挨打、敵人沒走到）：最後一段沒打到收場就走，這幾顆不給；
 * `base`＝前面的段用掉幾秒；`cap`＝前面的段留下來的最多幾顆星；
 * `ahead`＝這一步後面還有什麼：`segs` 還有段、`steps` 只剩航程或選擇、`none` 這就是最後一步；`names`＝條件點名的合稱是哪幾隊、不在這一段的隊有幾個
 * @typedef {{ win: any, lose?: any, stars: any[], partial?: any[], hold: boolean, whole?: boolean, mid?: boolean, watch?: any[], runs?: boolean, keep?: boolean[], base?: number, cap?: 1 | 3, ahead?: 'segs' | 'steps' | 'none', names?: { sets: Record<string, string[]>, size: Record<string, number> } }} Goal */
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
 * @param {number} [base] 前面的段用掉幾秒：沒寫 `after` 的從整條鏈開打算起
 * @returns {boolean}
 */
export function holds(c, seen, winSec = null, since = () => null, base = 0) {
  const each = (/** @type {any} */ x) => holds(x, seen, winSec, since, base);
  if (c.all) return c.all.every(each);
  if (c.any) return c.any.some(each);
  if (Array.isArray(c.of)) return c.of.filter(each).length >= c.atLeast;
  if (c.not) return !each(c.not);
  if ('win' in c) {
    if (winSec === null || c.win === true) return winSec !== null;
    const from = c.win.after ? since(c.win.after) : -base;      // 有 after：從那件事發生的時刻起算；沒發生過就不成立
    return from !== null && winSec - from <= c.win.within;
  }
  return seen(c);
}
/** 場長上限到了沒 @param {RampageSetup | null} r @param {number} step */
export const timeUp = (r, step) => !!r && r.usedSec + step * STEP >= r.failAfterSec;

/** 停手以後等船傷、等彈落地最多幾秒、最後一次命中之後先看幾秒、整段的時間保底、「看結算」沒按幾秒就自己收（都是預設值，放 `Limits.guard`） */
const GUARD = limits.guard;
/** 這一步核心看到的 @typedef {object} Now
 * @property {number} sec
 * @property {Seen} seen
 * @property {(after: string) => number | null} [since]
 * @property {'end' | 'ask' | 'script-win' | 'script-lose' | null} [own] 這一段自己的收場成立了：`endWhen` 與 `end: true` 是 `end`，`end` 帶 `ask` 是 `ask`，寫死的是另外兩個
 * @property {'leave' | 'now' | 'retry' | null} [key] 玩家按了哪一顆：離開（「返航」「結算」「看結算」、暫停頁的「結束這一場」，都是同一件事）；離開以後在等結果，又按了「現在結算」；重來
 * @property {'end' | 'ai-takeover' | 'trip' | null} [lost] 玩家沒了，而且這一段不再換：`end` 與命用完是 `end`；`next-seg` 還有命是 `trip`（這一趟結束，剩下的由模擬跑完）
 * @property {boolean} [needs] 玩家沒了那一刻，`needs` 做到了沒
 * @property {boolean} [timeUp] 無雙的場長上限到了
 * @property {number} [segSec] 這一段自己寫了時間（`endWhen` 或時間表 `end` 的 `t`）就用最晚的那個，代替整段的時間保底
 * @property {boolean} [enemies] 還有能動的敵人，或時間表、進場表還會放；沒寫當有。**只決定「快轉」鍵給不給，不決定收場**
 * @property {boolean} [inflight] 玩家射出去的還有沒落地的
 * @property {boolean} [away] 玩家那架在等結果的時候飛出戰場了：不是玩家沒了，只是到不了、回不來
 * @property {boolean} [foe] 敵人射出去的還有沒落地的
 * @property {string} [seg] 現在是哪一段；只有好幾段的鏈要給
 * @property {number} [hitAgo] 玩家最後一次命中是幾秒以前；沒中過不寫
 * @property {(group: any) => boolean} [sinking] 這幾隊裡有沒有受了致命傷還沒沉、或正在沉而沉法還沒定的
 */
/** 到底拿到什麼、或最多還拿得到什麼 @typedef {{ win: boolean, stars: boolean[], part: number }} Hope */
/**
 * 收場走到哪。`stopAt`＝第幾秒開始停手等結果；`can`＝停手那一步最多還拿得到什麼，之後贏與星星不會再變多；`due`＝這一段自己的收場到了，`dueAt`＝第幾秒到的；`gone`＝玩家沒了；`out`＝沒贏就沒了，之後不會再贏；`spent`＝進這一段的時候輸的條件就已經成立
 * @typedef {{ wonAt: number | null, stopAt: number | null, why: SegEnd | null, can: Hope | null, due: boolean, dueAt?: number | null, gone: boolean, out: boolean, spent: boolean | null, cap: 1 | 3, ask: number | null, ended: SegEnd | null }} State
 */
/** @param {Goal} [goal] @returns {State} */
export const begin = goal => ({ wonAt: null, stopAt: null, why: null, can: null, due: false, dueAt: null, gone: false, out: false, spent: null, cap: goal?.cap ?? 3, ask: null, ended: null });

/** 打到這一段自己的收場了沒：時間到了，或「看結算」已經出來（之後按不按、那 90 秒裡有沒有沉，都不收回） @param {State} st */
export const reached = st => st.due || st.ask !== null;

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

/**
 * 這一段的 `endWhen` 成不成立（`Now.own` 的 `end`）。裡面的 `{"win": true}`＝已經贏了，而且補戰果的時間（`afterWin`）也用完 @param {any} endWhen @param {State} st @param {number} sec @param {Seen} seen @param {number} [afterWin]
 */
export const closes = (endWhen, st, sec, seen, afterWin = 0) => !!endWhen && holds(endWhen, seen, st.wonAt !== null && sec - st.wonAt >= afterWin ? st.wonAt : null);

/** 現在不成立、可是停手以後也可能成立的 @param {any} c @param {State} st @param {Now} w @returns {boolean} */
export function may(c, st, w) {
  const k = nameOf(c), a = c[k], kind = AFTER[k];
  if (!kind && k !== 'sequence') return false;
  if (w.seg && a?.segment && a.segment !== w.seg) return false;                                 // 問的是別的段
  if (k === 'sequence') return a.steps.some((/** @type {any} */ x) => leaves(x).some(y => !w.seen(y) && may(y, st, w)));
  if (kind === 'travel') return !st.gone && !st.due && !(w.away && k !== 'escape');                                             // 路上：那架還在，而且這一段的時間還沒到。不另訂上限（訂了，走得慢的會因為先按離開而輸）；玩家不想等，隨時按「現在結算」
  if (st.stopAt !== null && w.sec - st.stopAt >= GUARD.settleSec) return false;
  return !!w.inflight || (kind === 'harm' && ((w.hitAgo ?? Infinity) < GUARD.quietSec || !!w.sinking?.(a?.group)));
}
/** 拿得到什麼。`best`＝把 `may` 的都當成會成立（`not` 不當，它不在 `AFTER` 裡） @param {Goal} goal @param {State} st @param {Now} w @param {boolean} best @returns {Hope} */
export function hope(goal, st, w, best) {
  /** @param {any} c @param {number | null} at @returns {boolean} */
  const ok = (c, at) => { const l = parts(c); if (l) { const n = l.filter((/** @type {any} */ x) => ok(x, at)).length; return c.all ? n === l.length : n >= (c.any ? 1 : c.atLeast); }
    return holds(c, w.seen, at, w.since, goal.base) || (best && may(c, st, w)); };
  const can = st.can, at = st.wonAt ?? ((can?.win ?? true) && !(st.spent && goal.lose && holds(goal.lose, w.seen)) && ok(goal.win, null) ? w.sec : null);
  // 已經贏了就不看部分達成：不然贏了還會為了用不到的那一條空等
  return { win: at !== null, stars: goal.stars.map((s, i) => at !== null && i < st.cap && (reached(st) || !goal.keep?.[i]) && (can?.stars[i] ?? true) && ok(s, at)),
    part: at !== null ? 0 : Math.min(st.cap, Math.max(0, ...(goal.partial ?? []).filter(p => ok(p.when, null)).map(p => p.stars))) };
}
/** 中間段停手以後，還有沒有會改變「做到多少」的：打出去的、剛打中的；要保住誰的，再加敵人還沒落地的。受了致命傷還沒沉的不等（收場那一刻就算沉）。飛過去的只等任務點名「這一段」要到的 @param {Goal} goal @param {State} st @param {Now} w */
const still = (goal, st, w) => (goal.watch ?? []).some(c => { const k = nameOf(c); return (AFTER[k] !== 'travel' || (c[k]?.segment === w.seg && !w.seen(c))) && may(c, st, { ...w, sinking: undefined }); })
  || (!!goal.runs && !!w.foe && w.sec - /** @type {number} */ (st.stopAt) < GUARD.settleSec);
/** 停手以後還在往哪裡去（回家、到哪裡、甩掉）：打出去的、打中的都不算 @param {Goal} goal @param {State} st @param {Now} w */
const going = (goal, st, w) => [goal.win, ...goal.stars, ...(goal.partial ?? []).map(p => p.when)].flatMap(c => leaves(c)).some(c => !w.seen(c) && may(c, st, { ...w, inflight: false, hitAgo: undefined, sinking: undefined }));
/** 「重來」鍵現在給不給：還沒贏，而且打出去的不會自己贏；中間段隨時都給 @param {Goal} goal @param {State} st @param {Now} w */
export const canRetry = (goal, st, w) => st.wonAt === null && (goal.mid || goal.hold || !hope(goal, st, w, true).win);
/** 「快轉」鍵給不給。**快轉只是跑得快：判法一條都不變**，所以下面的 `tick` 沒有它。這幾種時候玩家不在座位上，「敵人有動作」也不把快轉收回 1 倍 @param {State} st @param {Now} w */
export const canFast = (st, w) => w.enemies === false || st.gone || st.why !== null;

/**
 * 每一次判定叫一次（0.1 秒）；回傳新的狀態，`ended` 有值就收場。`afterWin`＝贏了以後還能打幾秒（`mode.json` 的 `afterWinSec`）
 * @param {State} s0 @param {Goal} goal @param {Now} w @param {number} [afterWin] @returns {State}
 */
export function tick(s0, goal, w, afterWin = 0) {
  if (s0.ended) return s0;
  const st = { ...s0 }, { sec } = w, lost = !goal.mid && !!goal.lose && holds(goal.lose, w.seen);
  st.spent ??= !!goal.whole && lost;                                                            // 進場時就已經輸定、玩家選了「繼續打完」：不因為同一件事馬上結束，也不會贏
  const won = !goal.mid && !(st.spent && lost) && (st.can?.win ?? true) && holds(goal.win, w.seen);
  const end = (/** @type {SegEnd} */ why) => ({ ...st, ended: why });
  /** 停手等結果。要守的不等：當場判 @param {SegEnd} why */
  const stop = why => { st.why ??= why; if (st.stopAt === null) { st.can = goal.mid ? null : hope(goal, st, w, true); st.stopAt = sec; } };
  const due = () => { st.due = true; st.dueAt ??= sec; };
  /** 沒有東西還會變了 */
  const quiet = () => st.stopAt !== null && (goal.mid ? !still(goal, st, w) : JSON.stringify(hope(goal, st, w, false)) === JSON.stringify(hope(goal, st, w, true)));
  if (st.out) return quiet() ? end('lost') : st;
  // 1 寫死的。已經到了這一段的收場、只在等彈落地的，不再理會：玩家這時候什麼都不能做。提早按離開的照算，不然先走就躲得掉
  if (w.own === 'script-lose' && !s0.due) return end('script-lose');
  if (w.own === 'script-win' && !s0.due) { if (!goal.mid) st.wonAt ??= sec; return end('script-win'); }
  // 2 輸贏。打得到就贏的：同一步都成立算贏。要守的：輸先看，贏等收場。中間段沒有這兩個
  if (st.wonAt === null) { if (!goal.hold && won) st.wonAt = sec; else if (lost && !st.spent) return end('failed'); }
  // 3 這一段自己的收場：`endWhen`、`end`，都沒寫就是整段的時間保底。要守的只有在這一步才會贏
  if (st.ask === null && !st.due && (w.own || sec >= (w.segSec ?? GUARD.segMaxSec))) { if (goal.hold && won) st.wonAt = sec; if (w.own === 'ask') st.ask = sec; else due(); }
  if (st.ask !== null && sec - st.ask >= GUARD.askSec) due();                           // 「看結算」沒按：90 秒後自己收
  if (st.due) { if (goal.hold) return end(st.why ?? 'over'); stop('over'); }
  // 4 場長上限到了還沒贏。這一段的收場以前就到了、只在等彈落地的，那段時間不算。提早按離開的照算：不然先走會比留下來划算
  if (w.timeUp && st.wonAt === null && !s0.due) return end('timeout');
  // 5 玩家沒了。離開以後那架還是玩家的，一樣算；中間段已經到了自己的收場、只在等東西落地的，之後的事不算
  if (w.lost && !st.gone && !(goal.mid && s0.due)) {
    st.gone = true;
    if (st.wonAt !== null) { if (goal.hold) return end('lost'); stop('lost'); }
    else if (w.lost === 'end') { st.out = true; st.why = 'lost'; stop('lost'); if (st.can) st.can = { win: false, stars: [false, false, false], part: 0 }; return quiet() ? end('lost') : st; }   // 不會再贏；已經射出去的還會落地，只影響部分達成與做到多少
    else if (w.lost === 'trip') { st.why ??= 'trip'; if (!goal.hold && !goal.mid) stop('trip'); }  // 這一趟結束：中間段、要守的，模擬接著跑到收場；其他的等已經射出去的
    else if (!w.needs) st.cap = 1;
  }
  // 6 玩家自己走：重來；離開。要守的還沒到收場就走＝沒守到；中間段一律由模擬接著跑到這一段的收場，玩家那架還在場上、被打沉照樣算，所以早走不會比留下來好；「看結算」已經出來才按的，就是到了這一段的收場，馬上停手。離開以後在等結果，還可以按「現在結算」
  if (w.key === 'retry' && canRetry(goal, st, w)) return end('failed');
  if (w.key === 'now' && st.stopAt !== null && !goal.mid) return end(/** @type {SegEnd} */ (st.why));
  if (w.key === 'leave') { if (goal.mid) { if (st.ask !== null) { due(); stop('over'); } else st.why ??= 'trip'; } else { const why = st.wonAt !== null ? 'won' : 'over'; if (goal.hold) return end(why); stop(why); } }
  // 7 贏了，補戰果的時間用完；玩家已經不在座位上就不用再給。整條鏈的任務不走這裡：前面就做到了也要把這一段演完
  if (st.wonAt !== null && !goal.hold && !goal.whole && st.ask === null && (st.gone || sec - st.wonAt >= afterWin)) stop('won');
  // 「看結算」出來了、人也停手了，只剩彈還沒落地：和 `endWhen` 到了一樣，算是到了這一段自己的收場。還在往回飛的不算，照舊等它到
  if (st.ask !== null && st.stopAt !== null && !st.due && !goal.mid && !going(goal, st, w)) due();
  // 停手以後：沒有東西還會變，就收
  return quiet() ? end(/** @type {SegEnd} */ (st.why)) : st;
}
/**
 * 收場那一步：輸贏、三顆星、部分達成（中間段是 `done`）。**贏不贏只看 `wonAt`**，由 `tick` 定，這裡不再猜。
 * @param {Goal} goal @param {SegEnd} ended @param {Seen} seen @param {{ wonAt: number | null, cap?: 1 | 3, can?: Hope | null, due?: boolean, since?: (after: string) => number | null }} at `cap`＝最多幾顆星；`can`＝停手那一步最多還拿得到什麼；`due`＝打到這一段自己的收場了（`reached`）
 */
export function settleOne(goal, ended, seen, at) {
  if (goal.mid) return { outcome: 'done', stars: null, partialStars: 0, total: 0, ended, text: '' };
  const cap = at.cap ?? 3, winSec = at.wonAt;
  // 部分達成裡有要守的，也只有打到這一段自己的收場才算，不然提早走也有星
  const part = winSec === null ? (goal.partial ?? []).filter(p => holds(p.when, seen) && (at.due || !p.hold)).sort((a, b) => b.stars - a.stars)[0] : null;
  const stars = /** @type {[StarResult, StarResult, StarResult]} */ (goal.stars.map((s, i) => ({ ok: winSec !== null && i < cap && (at.can?.stars[i] ?? true) && holds(s, seen, winSec, at.since, goal.base) })));
  const partialStars = part ? Math.min(part.stars, cap) : 0;
  // `partial` 寫 0 顆＝還是輸，只換結算那一句
  return { outcome: winSec !== null ? 'win' : partialStars ? 'partial' : 'lose', stars, partialStars, total: winSec !== null ? stars.filter(s => s.ok).length : partialStars, ended, text: part?.text ?? '' };
}
/**
 * 玩家在這一段沒了、而且這一段不再換（`Now.lost`）。`next-seg`：還有命，或後面沒有段要飛了 → `trip`（這一趟結束，剩下的由模擬跑完再判）；還有段要飛、命卻用完了 → `end`。只有一段的沒有下一段，一律 `end`
 * @param {any} loss 這個角色、這種兵器的 `onPlayerLost` @param {number | null} left 扣掉這一條以後剩幾條命；null＝不限 @param {Goal['ahead']} ahead @returns {'end' | 'trip' | 'ai-takeover'}
 */
export function lostAs(loss, left, ahead) {
  if (loss?.do === 'ai-takeover' || loss?.do === 'watch') return 'ai-takeover'; if (loss?.when !== 'next-seg' || !ahead) return 'end';
  return (left ?? 1) > 0 || ahead !== 'segs' ? 'trip' : 'end';
}
/** 這幾種收場，整條鏈到此為止 @type {readonly SegEnd[]} */
export const STOP = ['failed', 'lost', 'timeout', 'script-lose'];
/** 這一段收場以後整條鏈還走不走（`BattleResult.chain`）。段有自己的任務而沒做到，鏈就停；例外只有 `trip`（這一趟結束、還有命） @param {Goal} goal @param {SegEnd} ended @param {string} outcome @returns {'next' | 'stop'} */
export const onward = (goal, ended, outcome) => !goal.ahead || goal.ahead === 'none' || STOP.includes(ended) || (!goal.mid && !goal.whole && outcome === 'lose' && ended !== 'trip') ? 'stop' : 'next';
