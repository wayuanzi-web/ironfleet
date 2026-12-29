// 只有一段的戰役怎麼判輸贏與星數（0-5d 第 6 輪，**定案**），和整場無雙換進核心的那一格。
//
// 分界：一條鏈只有一個 `seg` 步驟，而且它是最後一步（前面可以有出擊前的選擇）＝「只有一段」。擊沉大和的穿越與兩種無雙就是；它的史實是三波，不是。
// 後面還有航程、選擇或別的段的，整條鏈怎麼收尾**未定案**，在 07-chain/，由 0-5e 定；這支程式不引用它。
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
/** 換好的任務：核心在戰鬥中、收場時都只看這一份。`hold`＝贏的條件裡有要守到收場的 @typedef {{ win: any, lose?: any, stars: any[], partial?: any[], hold: boolean }} Goal */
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
/** 套好每一層的戰役檔。順序照手冊4 §3.5：兵器 → 無雙 → 史實無雙 → 變化 → 出擊前選的 → 題目 → 難度 → 挑戰卡 @param {ChainRun} run @param {Campaign} B0 @returns {Campaign} */
export function resolve(run, B0) {
  const B = clone(B0), segs = new Set(byId(B.chains, run.chain).steps.map((/** @type {any} */ s) => s.seg));
  for (const S of B.segments) if (segs.has(S.id)) {
    const p = `segments.${S.id}.`; patch(B, S.byArms?.[run.arms], p);
    if (run.rampage) { patch(B, S.rampage?.patch, p); if (run.arms === 'historic') patch(B, S.rampage?.byArms?.historic?.patch, p); }
  }
  for (const v of run.variants) patch(B, byId(B.variants, v)?.patch);
  for (const s of run.path) if (s.kind === 'choice') patch(B, byId(byId(B.choices, s.choice).options, s.picked)?.effect);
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
  const done = names(out); return { ...done, hold: guarded(done.win, kinds) };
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
//   打得到就贏的（false）：條件成立那一步就贏；沒贏而要收場時，先等「還會變的」有結果。
//   要守到收場的（true）：只在這一段自己的收場那一步判，誰提早離開都不能提早贏。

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
export const timeUp = (r, step) => !!r && r.usedSec + step * STEP_SEC >= r.failAfterSec;

/** 等結果最多幾秒、最後一次命中之後先看幾秒、電腦接手最多幾秒、整段的時間保底、「看結算」沒按幾秒就自己收（都是預設值，放 `Limits.guard`） */
export const GUARD = { settleSec: 300, quietSec: 30, aiFinishSec: 180, segMaxSec: 1800, askSec: 90 };
/** 這一步核心看到的 @typedef {object} Now
 * @property {number} sec
 * @property {Seen} seen
 * @property {(after: string) => number | null} [since]
 * @property {'end' | 'ask' | 'script-win' | 'script-lose' | null} [own] 這一段自己的收場成立了：`endWhen` 與 `end: true` 是 `end`，`end` 帶 `ask` 是 `ask`，寫死的是另外兩個
 * @property {'return' | 'result' | 'retry' | null} [key] 玩家按了哪一顆：返航（自己飛到 `home` 也算、暫停頁的「結束這一場」也算）、看結算、重來
 * @property {'finish' | 'return' | 'retry' | 'next-unit' | 'other-weapon' | 'resupply' | 'none' | null} [dry] 打光了，`onDry` 輪到哪一筆。`none`＝沒有下一筆了：換機次數用完又打光、換過去的武器也打光
 * @property {'end' | 'ai-takeover' | null} [lost] 玩家沒了，而且不再換：命用完、`next-seg` 而後面沒有段，都是 `end`
 * @property {boolean} [needs] 玩家沒了那一刻，`needs` 做到了沒
 * @property {boolean} [timeUp] 無雙的場長上限到了
 * @property {number} [segSec] 這一段自己寫了時間（`endWhen` 或時間表 `end` 的 `t`）就用最晚的那個，代替整段的時間保底
 * @property {boolean} [enemies] 還有能動的敵人，或時間表、進場表還會放；沒寫當有
 * @property {boolean} [inflight] 玩家射出去的還有沒落地的
 * @property {number} [hitAgo] 玩家最後一次命中是幾秒以前；沒中過不寫
 * @property {(group: any) => boolean} [sinking] 這幾隊裡有沒有受了致命傷還沒沉、或正在沉而沉法還沒定的
 * @property {boolean} [alive] 玩家的單位還在；沒寫當在
 */
/** 收場走到哪 @typedef {{ wonAt: number | null, closing: { why: SegEnd, at: number } | null, left: number | null, cap: 1 | 3, ask: number | null, ended: SegEnd | null }} State */
/** @returns {State} */
export const begin = () => ({ wonAt: null, closing: null, left: null, cap: 3, ask: null, ended: null });

const TRAVEL = ['escape', 'returned', 'reach'], SHIP = ['sink', 'destroy', 'cleared', 'doomed', 'disabled', 'heel', 'flightdeck-out', 'sink-class', 'tonnage', 'fire-spread'];
/** 現在不成立、可是不用再出手也可能成立的 @param {any} c @param {Now} w @returns {boolean} */
function mayStill(c, w) {
  const k = nameOf(c), a = c[k];
  if (k === 'sequence') return a.steps.some((/** @type {any} */ x) => leaves(x).some(y => !w.seen(y) && mayStill(y, w)));
  if (TRAVEL.includes(k)) return w.alive !== false;
  return !!w.inflight || (SHIP.includes(k) && ((w.hitAgo ?? Infinity) < GUARD.quietSec || !!w.sinking?.(a?.group)));
}
/** 結果還會不會變：把「還可能成立的」都當成立，算出來和現在不一樣就是還會變 @param {Goal} goal @param {State} st @param {Now} w */
export function open(goal, st, w) {
  const now = (/** @type {Seen} */ seen) => { const s = st.wonAt ?? (holds(goal.win, seen) ? w.sec : null); return JSON.stringify(settleOne(goal, 'over', seen, { wonAt: s, cap: st.cap, since: w.since })); };
  return now(w.seen) !== now(c => w.seen(c) || mayStill(c, w));
}
/** 「重來」鍵現在給不給：還沒贏，而且等下去也不會變 @param {Goal} goal @param {State} st @param {Now} w */
export const canRetry = (goal, st, w) => st.wonAt === null && !open(goal, st, w);

/**
 * 每一次判定叫一次（0.1 秒）；回傳新的狀態，`ended` 有值就收場。`afterWin`＝贏了以後還能打幾秒（`mode.json` 的 `afterWinSec`）
 * @param {State} s0 @param {Goal} goal @param {Now} w @param {number} [afterWin] @returns {State}
 */
export function tick(s0, goal, w, afterWin = 0) {
  if (s0.ended) return s0;
  const st = { ...s0 }, { sec } = w, won = holds(goal.win, w.seen), lose = !!goal.lose && holds(goal.lose, w.seen);
  const end = (/** @type {SegEnd} */ why) => ({ ...st, ended: why });
  const close = (/** @type {SegEnd} */ why) => { st.closing ??= { why, at: sec }; };
  // 1 寫死的
  if (w.own === 'script-lose') return end('script-lose');
  if (w.own === 'script-win') { st.wonAt ??= sec; return end('script-win'); }
  // 2 輸贏。打得到就贏的：同一步都成立算贏。要守的：輸先看，贏等收場
  if (st.wonAt === null) { if (!goal.hold && won) st.wonAt = sec; else if (lose) return end('failed'); }
  // 3 這一段自己的收場。要守的在這一步判；沒有敵人了、到了整段的時間保底，也算自己的收場
  const mine = () => { if (goal.hold) return end('over'); close('over'); return null; };
  if (st.ask !== null) { if (w.key === 'result' || w.key === 'return' || sec - st.ask >= GUARD.askSec) { const e = mine(); if (e) return e; } }   // 沒按：90 秒後自己收
  else if (w.own || (w.enemies === false && !(goal.hold && leaves(goal.win).some(c => w.sinking?.(c[nameOf(c)]?.group)))) || sec >= (w.segSec ?? GUARD.segMaxSec)) {   // 要守的那幾隊還有船正在沉，就再等
    if (goal.hold && won) st.wonAt = sec;
    if (w.own === 'ask') st.ask = sec; else { const e = mine(); if (e) return e; }
  }
  // 4 場長上限：還沒贏就是沒贏，不等
  if (w.timeUp && st.wonAt === null) return end('timeout');
  // 5 玩家沒了。按過返航、看結算以後的不算
  if (w.lost && st.left === null) {
    if (st.wonAt !== null) close('lost');                    // 已經贏了：等星星的結果
    else if (w.lost === 'end') return end('lost');
    else { st.left = sec; if (!w.needs) st.cap = 1; }
  }
  // 6 按鍵
  if (w.key === 'retry' && canRetry(goal, st, w)) return end('failed');
  if (w.key === 'return' || w.key === 'result') { st.left ??= sec; if (!goal.hold || st.wonAt !== null) close(st.wonAt !== null ? 'won' : 'over'); }
  // 7 打光：finish、沒有下一筆了，就開始收；`return` `retry` `other-weapon` `resupply` `next-unit` 都不收，只給鍵或接著打
  if ((w.dry === 'finish' || w.dry === 'none') && !goal.hold) close(st.wonAt !== null ? 'won' : 'over');
  // 8 電腦接手：打得到就贏的最多 180 秒；要守的打到這一段自己的收場
  if (st.left !== null && !goal.hold && sec - st.left >= GUARD.aiFinishSec) close('over');
  // 9 贏了以後的時間用完；玩家已經不在座位上就不用再給
  if (st.wonAt !== null && st.ask === null && (st.left !== null || sec - st.wonAt >= afterWin)) close('won');
  // 10 收場中：結果不會再變了，或等滿了
  if (st.closing && (!open(goal, st, w) || sec - st.closing.at >= GUARD.settleSec)) return end(st.closing.why);
  return st;
}
/**
 * 收場那一步：輸贏、三顆星、部分達成。**贏不贏只看 `wonAt`**，由 `tick` 定，這裡不再猜。
 * @param {Goal} goal @param {SegEnd} ended @param {Seen} seen @param {{ wonAt: number | null, cap?: 1 | 3, since?: (after: string) => number | null }} at `cap`＝最多幾顆星
 */
export function settleOne(goal, ended, seen, at) {
  const cap = at.cap ?? 3, winSec = at.wonAt;
  const part = winSec === null ? (goal.partial ?? []).filter(p => holds(p.when, seen)).sort((a, b) => b.stars - a.stars)[0] : null;
  const stars = /** @type {[StarResult, StarResult, StarResult]} */ (goal.stars.map((s, i) => ({ ok: winSec !== null && i < cap && holds(s, seen, winSec, at.since) })));
  const partialStars = part ? Math.min(part.stars, cap) : 0;
  return { outcome: winSec !== null ? 'win' : part ? 'partial' : 'lose', stars, partialStars, total: winSec !== null ? stars.filter(s => s.ok).length : partialStars, ended };
}

// ════════ 三、core/：開打前問什麼、打完去哪裡（只有一段的） ════════
// 好幾段的在這裡丟例外：規則由 0-5e 定。1-1 照樣丟，不要自己猜一種走法。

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
