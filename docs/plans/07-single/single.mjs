// 只有一段的戰役怎麼判輸贏與星數（0-5d 第 7 輪定案；0-5e 補了「最後一段／中間段」用的幾格，判法不變），和整場無雙換進核心的那一格。
//
// 分界：一條鏈只有一個 `seg` 步驟，而且它是最後一步（前面可以有出擊前的選擇）＝「只有一段」。擊沉大和的穿越與兩種無雙就是；它的史實是三波，不是。
// 後面還有航程、選擇或別的段的，看 07-chain/：它**引用這一支**，每一段都用同一個 `tick`、同樣七個出口，差別只在任務那一份（`Goal`）多寫了哪幾格。
// 設計書的參考，不是引擎：1-1、1-2 照它寫，把 check.mjs 改成正式測試，然後刪掉這個資料夾。核對：
//   tsc --noEmit --allowJs --checkJs --strict --target es2023 --module nodenext docs/plans/07-single/single.mjs
//
/** @typedef {import('../../../engine/public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../../../engine/public.d.ts').RampageSetup} RampageSetup */
/** @typedef {import('../../../engine/public.d.ts').SegEnd} SegEnd */
/** @typedef {import('../../../engine/public.d.ts').NextStep} NextStep */
/** @typedef {import('../../../engine/public.d.ts').ChainState} ChainState */
/** @typedef {import('../../../engine/public.d.ts').StarResult} StarResult */
/** 戰役檔。檢查工具查過才走到這裡 @typedef {any} Campaign */
/** 換好的任務：核心在戰鬥中、收場時都只看這一份。`hold`＝贏的條件裡有要守到收場的；`partial` 每一條也有自己的 `hold`。
 * 後面幾格只有好幾段的鏈才有（07-chain/ 填）：
 * `whole`＝這是整條鏈的任務，在最後一段判：前面做到的也算，所以條件成立不收場，等這一段自己的收場；
 * `mid`＝中間段：沒有輸贏，只收場、只記做到多少。`watch`＝整條鏈會問到的條件；`runs`＝這一段有任務要保住的，收場時連敵人已經射出去的也等它落地；`keep`＝哪幾顆星問到別人的事（保住誰、別人沒挨打、敵人沒走到）：最後一段沒打到收場就走，這幾顆不給；
 * `base`＝前面的段用掉幾秒；`cap`＝前面的段留下來的最多幾顆星
 * @typedef {{ win: any, lose?: any, stars: any[], partial?: any[], hold: boolean, whole?: boolean, mid?: boolean, watch?: any[], runs?: boolean, keep?: boolean[], base?: number, cap?: 1 | 3 }} Goal */
/** 條件表：0-5b 產生的 `docs/plans/08-conditions.json` @typedef {Record<string, 'yes' | 'atMost' | 'no'>} Kinds */
/** 核心對一個條件的判定 @typedef {(leaf: any) => boolean} Seen */

const clone = (/** @type {any} */ x) => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const isObj = (/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v);
const byId = (/** @type {any[]} */ l, /** @type {string} */ id) => l?.find(x => x.id === id);
const nameOf = (/** @type {any} */ c) => Object.keys(c)[0];
const parts = (/** @type {any} */ c) => c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);
export const STEP_SEC = 1 / 60;

/** 是不是「只有一段」：剛好一個 `seg`，而且它是最後一步 @param {any} ch */
export const isSingle = ch => ch.steps.filter((/** @type {any} */ s) => s.seg).length === 1 && !!ch.steps.at(-1).seg;

// ════════ 一、schema/：換成核心看的那一份 ════════

/** @param {any} root @param {any[]} list @param {string} [pre] */
function patch(root, list, pre = '') {
  const at = (/** @type {any} */ o, /** @type {string} */ k) => Array.isArray(o) ? byId(o, k) ?? o[/** @type {any} */ (k)] : o?.[k];
  for (const p of list ?? []) {
    if (!p.set && !p.add && !p.remove) continue;           // 選項的 effect 裡還有別的動作
    const ks = (pre + (p.set ?? p.add ?? p.remove)).split('.'), last = /** @type {string} */ (ks.pop()); let o = root;
    for (const k of ks) { const n = at(o, k); if (n === undefined) throw Error(`補丁走不到 ${pre}${p.set ?? p.add ?? p.remove}`); o = n; }
    const i = Array.isArray(o) ? o.findIndex(x => x?.id === last) : -1;
    if (p.set) o[i < 0 ? last : i] = clone(p.to); else if (p.add) (o[last] ??= []).push(clone(p.item)); else if (i >= 0) o.splice(i, 1); else if (Array.isArray(o)) o.splice(+last, 1); else delete o[last];
  }
}
/** 選過的，照先後：出擊前、段間選的，和航程途中問的那一題 @param {ChainRun} run @param {Campaign} B @returns {[string, string][]} */
export const picks = (run, B) => run.path.flatMap(s => /** @type {[string, string][]} */ (s.kind === 'choice' ? [[s.choice, s.picked]] : s.kind === 'transit' && s.picked ? [[byId(B.transits, s.transit).options, s.picked]] : []));
/** 套好每一層的戰役檔。順序照手冊4 §3.5：兵器 → 無雙 → 史實無雙 → 變化 → 出擊前選的 → 題目 → 難度 → 挑戰卡 @param {ChainRun} run @param {Campaign} B0 @returns {Campaign} */
export function resolve(run, B0) {
  const B = clone(B0), segs = new Set(byId(B.chains, run.chain).steps.map((/** @type {any} */ s) => s.seg));
  for (const S of B.segments) if (segs.has(S.id)) {
    const p = `segments.${S.id}.`; patch(B, S.byArms?.[run.arms], p);
    if (run.rampage) { patch(B, S.rampage?.patch, p); if (run.arms === 'historic') patch(B, S.rampage?.byArms?.historic?.patch, p); }
  }
  for (const v of run.variants) patch(B, byId(B.variants, v)?.patch);
  for (const [q, o] of picks(run, B0)) patch(B, byId(byId(B.choices, q).options, o)?.effect);
  if (run.pickedOrder) for (const S of B.segments) if (segs.has(S.id)) for (const G of [byId(B.chains, run.chain).goal, ...Object.values(S.roles).map((/** @type {any} */ R) => R.goal)]) patch(B, byId(G?.[run.arms]?.orders, run.pickedOrder)?.patch, `segments.${S.id}.`);
  patch(B, B.byDifficulty?.[run.difficulty]?.patch);
  for (const c of run.challenges) patch(B, byId(B.challenges, c)?.patch);
  return B;
}

/** 時間乘數與場長上限。整條鏈一套星的讀鏈最後一段的，其他讀這一段的；段沒寫讀整場的，都沒寫用預設 @param {ChainRun} run @param {Campaign} B @param {any} S 這一段 */
export function times(run, B, S) {
  const ch = byId(B.chains, run.chain), from = ch.goal ? byId(B.segments, ch.steps.findLast((/** @type {any} */ s) => s.seg).seg) : S;
  const all = B.rampage, own = from.rampage ?? {}, hist = run.arms === 'historic', h = hist ? own.byArms?.historic ?? {} : {}, H = hist ? all.byArms?.historic ?? {} : {};
  const land = ch.steps.some((/** @type {any} */ s) => s.seg && byId(B.segments, s.seg).play === 'landing'), limit = own.failAfterSec ?? all.failAfterSec ?? (land ? 720 : 600);
  return {
    scale: (hist ? h.timeScale ?? H.timeScale ?? 1.5 : 1) * (run.rampage === 3 ? h.x3TimeScale ?? own.x3TimeScale ?? H.x3TimeScale ?? all.x3TimeScale ?? 1.5 : 1),
    cap: own.timeCapSec ?? all.timeCapSec ?? (land ? 660 : 540),
    failAfter: isObj(limit) ? limit['x' + run.rampage] : limit,
  };
}

/**
 * 這一段的任務，換好的那一份（`BattleSetup.goal`）。鏈有自己的 `goal` 就用鏈的，沒有用這個角色的。
 * @param {ChainRun} run @param {Campaign} B0 @param {(name: string) => any} swap 把 `@接點`、`@passRule` 這些換成內容 @param {Kinds} kinds @returns {Goal}
 */
export function goalOf(run, B0, swap, kinds) {
  const B = resolve(run, B0), cur = /** @type {any} */ (run.path.at(-1)), S = byId(B.segments, cur.seg), key = run.rampage ? 'rampage' : run.arms;
  /** 角色的 goal；`shareWith` 與 `"@角色"` 找到真的那一份 @param {any} s @param {string} r @returns {any} */
  const ofRole = (s, r) => { const R = s.roles[r]; return typeof R.goal === 'string' ? ofRole(s, R.goal.slice(1)) : R.goal ?? (R.shareWith ? ofRole(s, R.shareWith) : null); };
  const G = byId(B.chains, run.chain).goal ?? ofRole(S, cur.role); let g = G?.[key], common = G?.common;
  if (typeof g === 'string') { const o = ofRole(byId(B.segments, g.slice(1)), cur.role); g = o?.[key]; common = o?.common; }  // "@段"：用那一段的同一格
  let out = clone({ ...common, ...g }); if (!out.win || !out.stars) throw Error('沒有任務');
  // 題目：`{"sink-class": {"class": "@order"}}` 整條換掉，不是只換字
  const order = run.pickedOrder ? byId(out.orders, run.pickedOrder) : null; if (run.pickedOrder && !order) throw Error('沒有這一題 ' + run.pickedOrder);
  delete out.orders; out = orderIn(out, order);
  if (run.rampage) { const t = times(run, B, S); for (const s of out.stars) if (s.win?.within) s.win.within = Math.min(t.cap, s.win.within * t.scale); }
  // 輸的條件沒寫數量的，讀贏的那一套 `protect`；連殺沒寫時限的，讀整場的
  const guard = leaves(out.win).find(c => c.protect)?.protect;
  for (const c of [out.win, out.lose, ...out.stars, ...(out.partial ?? []).map((/** @type {any} */ p) => p.when)].flatMap(c => leaves(c))) {
    if (c['protect-failed'] && c['protect-failed'].atLeast === undefined && guard) c['protect-failed'].atLeast = guard.atLeast;
    if (c.streak && c.streak.windowSec === undefined) c.streak.windowSec = B.rampage.comboSec ?? 10;
  }
  /** @param {any} v @returns {any} */
  const names = v => typeof v === 'string' && v[0] === '@' ? swap(v) : Array.isArray(v) ? v.map(names) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, names(x)])) : v;
  const done = names(out); for (const p of done.partial ?? []) p.hold = guarded(p.when, kinds);
  return { ...done, hold: guarded(done.win, kinds) };
}

/**
 * 把 `"@order"` 那一條換成這次的題目。只有沉法 → 看沉法；只有 `when` → 看 `when`；兩個都有 → 兩個都要；沒選題目 → 永遠不成立（最多兩顆星）。
 * 沉的是誰：題目寫了 `target` 用它的，沒寫用星星那一條自己的 `group`。
 * @param {any} v @param {any} order @returns {any}
 */
export function orderIn(v, order) {
  if (Array.isArray(v)) return v.map(x => orderIn(x, order));
  if (!isObj(v)) return v;
  const c = v['sink-class'];
  if (c?.class !== '@order') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, orderIn(x, order)]));
  if (!order) return { any: [] };
  const sink = order.class && { 'sink-class': { ...c, group: order.target ?? c.group, class: order.class } }, when = order.when && clone(order.when);
  return sink && when ? { all: [sink, when] } : sink ?? when;
}

/**
 * 整場無雙換好的設定（`BattleSetup.rampage`）；沒開是 null。
 * @param {ChainRun} run @param {Campaign} B0 @param {{ id: string, gun: boolean }[]} carried 玩家這一架帶的每一種消耗品；`gun`＝機砲、機槍 @returns {RampageSetup | null}
 */
export function rampageOf(run, B0, carried) {
  if (!run.rampage) return null;
  const B = resolve(run, B0), R = B.rampage, S = byId(B.segments, /** @type {any} */ (run.path.at(-1)).seg), sec = R.refillSec ?? 2;
  const each = (/** @type {string} */ id) => isObj(sec) ? sec[id] ?? sec.default ?? 2 : sec;
  return {
    refillSec: Object.fromEntries(carried.filter(w => !R.exempt?.includes(w.id)).map(w => [w.id, w.gun ? 0 : each(w.id)])),
    comboSec: R.comboSec ?? 10, showCombo: R.combo ?? true, respawnSec: R.respawn?.delaySec ?? 3,
    failAfterSec: times(run, B, S).failAfter,
    // 前面打完的段加起來；重來過的只算留著的那一次。段間、過場、暫停沒有跑步數，所以本來就不算
    usedSec: run.path.reduce((n, s) => n + (s.kind === 'seg' && s.result ? s.result.step * STEP_SEC : 0), 0),
  };
}

// ════════ 二、core/：什麼時候結束、怎麼判 ════════
// 分兩種任務，`goal.hold` 由 schema/ 算好，核心只讀：
//   打得到就贏的（false）：條件成立那一步就贏。收場時先**停手**：玩家不再出手，只等已經打出去的、已經打中的、和飛回去的有結果。
//   要守到收場的（true）：只在這一段自己的收場那一步才會贏；提早離開＝沒守到。
// 出口只有七個（tick 裡 1 到 7）。彈藥打光、敵人清光都不是出口：只決定畫面給哪一顆鍵。

/** @param {any} c @param {any[]} [out] @returns {any[]} */
export function leaves(c, out = []) { if (!c) return out; const l = parts(c); if (l) for (const x of l) leaves(x, out); else if (c.not) leaves(c.not, out); else out.push(c); return out; }
/** 有沒有要守到收場的。每一種條件是哪一類，只讀 0-5b 的條件表（`08-conditions.json`）：`yes` 要守；`atMost` 只寫「最多」才算；`no` 不算。`not` 一律算 @param {any} c @param {Kinds} kinds @returns {boolean} */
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
export const timeUp = (r, step) => !!r && r.usedSec + step * STEP_SEC >= r.failAfterSec;

/** 停手以後等船傷、等彈落地最多幾秒、最後一次命中之後先看幾秒、整段的時間保底、「看結算」沒按幾秒就自己收（都是預設值，放 `Limits.guard`） */
export const GUARD = { settleSec: 300, quietSec: 30, segMaxSec: 1800, askSec: 90 };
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
 * @property {boolean} [foe] 敵人射出去的還有沒落地的
 * @property {string} [seg] 現在是哪一段；只有好幾段的鏈要給
 * @property {number} [hitAgo] 玩家最後一次命中是幾秒以前；沒中過不寫
 * @property {(group: any) => boolean} [sinking] 這幾隊裡有沒有受了致命傷還沒沉、或正在沉而沉法還沒定的
 */
/** 到底拿到什麼、或最多還拿得到什麼 @typedef {{ win: boolean, stars: boolean[], part: number }} Hope */
/**
 * 收場走到哪。`stopAt`＝第幾秒開始停手等結果；`can`＝停手那一步最多還拿得到什麼，之後贏與星星不會再變多；`due`＝這一段自己的收場到了；`gone`＝玩家沒了；`out`＝沒贏就沒了，之後不會再贏；`spent`＝進這一段的時候輸的條件就已經成立
 * @typedef {{ wonAt: number | null, stopAt: number | null, why: SegEnd | null, can: Hope | null, due: boolean, gone: boolean, out: boolean, spent: boolean | null, cap: 1 | 3, ask: number | null, ended: SegEnd | null }} State
 */
/** @param {Goal} [goal] @returns {State} */
export const begin = goal => ({ wonAt: null, stopAt: null, why: null, can: null, due: false, gone: false, out: false, spent: null, cap: goal?.cap ?? 3, ask: null, ended: null });

/** 打到這一段自己的收場了沒：時間到了，或「看結算」已經出來（之後按不按、那 90 秒裡有沒有沉，都不收回） @param {State} st */
export const reached = st => st.due || st.ask !== null;

/**
 * 停手以後，還可能自己成立的是哪幾種條件：`shot` 打出去的還沒落地；`harm` 同上，再加已經打中的傷還在發作；`travel` 飛回去、開過去；其他的都要人在場上做，停手就沒有了。
 * 每一種條件都要在這裡或在 `STAY` 裡，少一種 check.mjs 就紅。1-2 把它併進 `08-conditions.json`。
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
  if (kind === 'travel') return !st.gone && !st.due;                                             // 路上：那架還在，而且這一段的時間還沒到。不另訂上限（訂了，走得慢的會因為先按離開而輸）；玩家不想等，隨時按「現在結算」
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
  /** 沒有東西還會變了 */
  const quiet = () => st.stopAt !== null && (goal.mid ? !still(goal, st, w) : JSON.stringify(hope(goal, st, w, false)) === JSON.stringify(hope(goal, st, w, true)));
  if (st.out) return quiet() ? end('lost') : st;
  // 1 寫死的
  if (w.own === 'script-lose') return end('script-lose');
  if (w.own === 'script-win') { if (!goal.mid) st.wonAt ??= sec; return end('script-win'); }
  // 2 輸贏。打得到就贏的：同一步都成立算贏。要守的：輸先看，贏等收場。中間段沒有這兩個
  if (st.wonAt === null) { if (!goal.hold && won) st.wonAt = sec; else if (lost && !st.spent) return end('failed'); }
  // 3 這一段自己的收場：`endWhen`、`end`，都沒寫就是整段的時間保底。要守的只有在這一步才會贏
  if (st.ask === null && !st.due && (w.own || sec >= (w.segSec ?? GUARD.segMaxSec))) { if (goal.hold && won) st.wonAt = sec; if (w.own === 'ask') st.ask = sec; else st.due = true; }
  if (st.ask !== null && sec - st.ask >= GUARD.askSec) st.due = true;                           // 「看結算」沒按：90 秒後自己收
  if (st.due) { if (goal.hold) return end(st.why ?? 'over'); stop('over'); }
  // 4 場長上限到了還沒贏
  if (w.timeUp && st.wonAt === null) return end('timeout');
  // 5 玩家沒了。離開以後那架還是玩家的，一樣算
  if (w.lost && !st.gone) {
    st.gone = true;
    if (st.wonAt !== null) { if (goal.hold) return end('lost'); stop('lost'); }
    else if (w.lost === 'end') { st.out = true; st.why = 'lost'; stop('lost'); if (st.can) st.can = { win: false, stars: [false, false, false], part: 0 }; return quiet() ? end('lost') : st; }   // 不會再贏；已經射出去的還會落地，只影響部分達成與做到多少
    else if (w.lost === 'trip') { st.why ??= 'trip'; if (!goal.hold && !goal.mid) stop('trip'); }  // 這一趟結束：中間段、要守的，模擬接著跑到收場；其他的等已經射出去的
    else if (!w.needs) st.cap = 1;
  }
  // 6 玩家自己走：重來；離開。要守的還沒到收場就走＝沒守到；中間段一律由模擬接著跑到這一段的收場，玩家那架還在場上、被打沉照樣算，所以早走不會比留下來好；「看結算」已經出來才按的，就是到了這一段的收場，馬上停手。離開以後在等結果，還可以按「現在結算」
  if (w.key === 'retry' && canRetry(goal, st, w)) return end('failed');
  if (w.key === 'now' && st.stopAt !== null && !goal.mid) return end(/** @type {SegEnd} */ (st.why));
  if (w.key === 'leave') { if (goal.mid) { if (st.ask !== null) { st.due = true; stop('over'); } else st.why ??= 'trip'; } else { const why = st.wonAt !== null ? 'won' : 'over'; if (goal.hold) return end(why); stop(why); } }
  // 7 贏了，補戰果的時間用完；玩家已經不在座位上就不用再給。整條鏈的任務不走這裡：前面就做到了也要把這一段演完
  if (st.wonAt !== null && !goal.hold && !goal.whole && st.ask === null && (st.gone || sec - st.wonAt >= afterWin)) stop('won');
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

// ════════ 三、core/：開打前問什麼、打完去哪裡（只有一段的） ════════
// 這三支只管只有一段的，讀起來簡單；好幾段的在 07-chain/chain.mjs，兩邊對只有一段的鏈答案一樣（那邊的 check.mjs 會比）。

/** @param {ChainRun} run @param {Campaign} B */
const only = (run, B) => { const ch = byId(B.chains, run.chain); if (!isSingle(ch)) throw Error('好幾段的鏈看 07-chain/：' + run.chain); return ch; };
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
