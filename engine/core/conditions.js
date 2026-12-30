// 條件清單：勝負、星星、時間表、收場、任務條、招牌瞬間，全部從這一份判。每個條件回三樣：成立了沒、做到多少、要多少。
// 兩種來源：`on`＝核心當場送來的一筆紀錄（命中、沉、擊落…，發生那一步就算）；`poll`＝每 6 步看一次現在的樣子。
// 每個條件的狀態是一包純資料，照編譯的先後存進存檔。
import { flat, hullGap, wrap } from './geom.js';
import { slotOf } from './roster.js';
import { heavy, above } from './shots.js';

/**
 * 核心送來的一筆。`mine`＝玩家坐著的單位打的（含自動砲手），`hand`＝玩家親手扣的
 * @typedef {object} Rec
 * @property {'hit' | 'miss' | 'kill' | 'zone' | 'doomed' | 'clear' | 'verdict' | 'deck' | 'turn' | 'flee' | 'near' | 'friendly' | 'shot'} k
 * @property {number} step
 * @property {import('./roster.js').Unit | null} who 誰碰上的
 * @property {number} by @property {number} credit @property {boolean} mine @property {boolean} hand
 * @property {import('./shots.js').Shot['rel'] | null} rel @property {import('./shots.js').Shot['ext'] | null} ext
 * @property {string} weapon @property {string} cls 武器類別 @property {string} part @property {string} kind 分區種類 @property {string} state
 * @property {number} target 那時候正在打誰（`turn` 用），沒有是 0
 * @property {string} result 命中的結果 @property {number} missM @property {string} how 怎麼沒的 @property {number[] | null} at
 */
/** @typedef {{ ok: boolean, have: number, need: number }} Read */
/** `st`＝要存的；`sum`＝這一段數到多少（只有跨段要記的才問），沒寫照 `read` 的 `have`，總數 1 @typedef {{ st: any, on?: (r: Rec) => void, poll?: (steps: number) => void, read: () => Read, sum?: () => Tally }} Leaf */
/** @typedef {import('../public.d.ts').Tally} Tally */
/** 記給跨段用的：`was`＝前面的段疊起來是多少。有這一包的只記這一段**新**發生的，帶過來時就已經那樣的不再算一次 @typedef {{ was: Tally | undefined }} Sum */
/**
 * @typedef {object} Env 條件看得到的
 * @property {import('./roster.js').Roster} R
 * @property {() => number} step
 * @property {import('../public.d.ts').World} world
 * @property {any} spec 兵器表
 * @property {() => number} me 玩家現在的單位，沒有是 0
 * @property {() => boolean} lost 玩家沒了過
 * @property {(side: string, uid: number, level: number, by?: string) => boolean} spotted 那一方的情報裡有沒有這個單位；`level` 1＝疑似以上
 * @property {(u: import('./roster.js').Unit) => boolean} lit 被照住
 * @property {{ unit: import('./roster.js').Unit | null, home: any, roles: readonly any[], passRule: any, main: any, combo: number }} role
 * @property {{ chose: Record<string, string>, restarts: Record<string, number>, seg: string }} chain
 * @property {() => Record<string, string>} chose 這一段戰鬥中選的
 * @property {(a: { kind?: string, by?: string, from?: string | string[] }) => number} inflight 還在飛的；沒寫 `by`、`from`＝玩家的
 * @property {(uid: number) => { life?: string, left?: any } | null} [carried] 這個單位是從前面的段帶過來的；不是就是 null。沒給＝沒有前面的段
 * @property {any} worldSetup
 */

const SEC = 60, DEAD = new Set(['dying', 'gone']);
/** 近身規則的預設值（08 附錄 A） */
export const PASS = { inM: 2500, outM: 4000, passes: 2, hits: 2, mainHitsBeforeSinking: 1, afterSinkSec: 90, diveCounts: true, nearMissCounts: true, strafeMounts: 3 };
/** 打飛機的「一趟」：幾公尺內開始、幾公尺外結束 */
const AIR_PASS = { inM: 800, outM: 1500 };
/** 纏鬥：兩邊都在轉（每秒幾度以上）、相距幾公尺內 */
const TURN_FIGHT = { deg: 8, withinM: 1000 };
const isObj = (/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v);
/** 幾成算出小數一律進位；先抹掉浮點的零頭，0.7 × 10 才不會變成 8 */
export const ceil = (/** @type {number} */ v) => Math.ceil(Math.round(v * 1e6) / 1e6);

/** 要幾個：`atLeast`（可以寫 "all"）、`atLeastFrac`、`atMost`；都沒寫用 def @param {any} a @param {number} total @param {number | 'all'} [def] */
function want(a, total, def = 1) {
  const n = a.atLeast ?? (a.atLeastFrac !== undefined ? ceil(a.atLeastFrac * total) : a.atMost === undefined ? def : null);
  return { min: n === 'all' ? total : n, max: a.atMost ?? null };
}
/** @param {number} have @param {{ min: number | null, max: number | null }} w @returns {Read} */
const count = (have, w) => ({ ok: (w.min === null || have >= w.min) && (w.max === null || have <= w.max), have, need: w.min ?? w.max ?? 0 });

/** 打中的篩選（手冊4 3.5）。沒寫就不看 @param {any} a @param {Env} E */
function filter(a, E) {
  const parts = a.part === undefined ? null : [a.part].flat(), faces = a.aspect === undefined ? null : [a.aspect].flat(), slot = a.of === undefined ? -1 : E.role.roles.indexOf(a.of);
  /** @param {Rec} r */
  return r => {
    const { rel, ext } = r;
    if (a.by === 'player' && !r.mine) return false;
    if (a.by === 'ally' && (r.mine || !r.credit || E.R.hostile(E.R.by(r.credit).side))) return false;
    const m = slot >= 0 ? ext?.of[slot] ?? Infinity : rel?.rangeM ?? Infinity;
    if (a.withinM !== undefined && !(m <= a.withinM)) return false;
    if (a.beyondM !== undefined && !(rel && m >= a.beyondM)) return false;
    if (a.aboveM !== undefined && !(rel && rel.aboveM >= a.aboveM)) return false;
    if (a.angleDeg && !(rel && Math.abs(rel.aspectDeg) >= a.angleDeg[0] && Math.abs(rel.aspectDeg) <= a.angleDeg[1])) return false;
    if (faces && !(rel && faces.some(f => { const d = rel.aspectDeg, n = Math.abs(d); return f === 'above' ? above(rel) : f === 'front' ? n <= 45 : f === 'rear' ? n >= 135 : f === 'side' ? n > 45 && n < 135 : f === 'port' ? d < 0 : d > 0; }))) return false;
    if (parts && !parts.includes(r.part) && !parts.includes(r.kind)) return false;
    if (a.missMaxM !== undefined && !(r.missM <= a.missMaxM)) return false;
    if (a.clean && !rel?.clean) return false;
    if (a.pincer && !ext?.pincer) return false;
    if (a.friendsBeyondM !== undefined && r.who && friendGap(r.who, E) < a.friendsBeyondM) return false;
    if (a.playerState && !(ext && (a.playerState === 'afloat' ? ext.afloat : a.playerState === 'moving' ? ext.speed > 0.5 : ext.speed <= 0.5))) return false;
    if (a.aim && rel?.aim !== a.aim) return false;
    if (a.how && r.how !== a.how) return false;
    if (a.weapon && r.weapon !== a.weapon && r.cls !== a.weapon) return false;
    if (a.store && r.weapon !== a.store) return false;
    return true;
  };
}
/** @param {import('./roster.js').Unit} u @param {Env} E */
function friendGap(u, E) { let d = Infinity; for (const f of E.R.units) if (E.R.able(f) && f.id !== E.me() && !E.R.hostile(f.side)) d = Math.min(d, hullGap(u.body, f.body)); return d; }

/** @param {number} i @param {Env} E */
const brought = (i, E) => E.carried?.(i) ?? null;
/** 帶過來的時候已經沉了、墜了的 @param {number} i @param {Env} E */
const lostBefore = (i, E) => DEAD.has(brought(i, E)?.life ?? '');
/** 這幾個裡面，這一段還碰得到的有幾個：帶過來時已經沒了、已經撤走的扣掉，「全部」才做得到 @param {readonly number[]} ids @param {Env} E */
const left = (ids, E) => ids.filter(i => !lostBefore(i, E) && brought(i, E)?.left !== 'withdrawn').length;
/**
 * 會數的那一類：一筆一筆收，照同一次齊射、同一趟、不同目標分堆
 * @param {any} a @param {Env} E @param {(r: Rec) => boolean} pick 收哪一種紀錄 @param {{ weigh?: (r: Rec) => number }} [o] @returns {Leaf}
 */
function tally(a, E, pick, o = {}) {
  const ids = E.R.ids(a.group), ok = filter(a, E), one = a.sameSalvo ? 'salvo' : a.samePass ? 'pass' : null;
  const st = { n: 0, best: 0, key: -1, seen: /** @type {number[]} */ ([]), shots: 0, hits: 0, bad: false }, w = want(a, left(ids, E));
  return { st,
    on(r) {
      if (r.k === 'shot' && r.mine && (!a.weapon || r.weapon === a.weapon || r.cls === a.weapon)) st.shots++;
      if (r.k === 'hit' && r.mine && (!a.weapon || r.weapon === a.weapon || r.cls === a.weapon)) st.hits++;
      if (!pick(r) || !r.who || !ids.includes(r.who.id) || !ok(r)) return;
      if ((a.maxShots !== undefined && st.shots > a.maxShots) || (a.maxHits !== undefined && st.hits > a.maxHits)) return;
      if (one) { const k = r.rel?.[one]; if (k === undefined) return; if (k !== st.key) { st.key = k; st.n = 0; st.seen = []; } }
      if (a.distinct || o.weigh) { if (st.seen.includes(r.who.id)) return; st.seen.push(r.who.id); }
      st.n += o.weigh ? o.weigh(r) : 1; st.best = Math.max(st.best, st.n);
    },
    read: () => count(one ? st.best : st.n, w), sum: () => ({ have: one ? st.best : st.n, of: ids.length }) };
}
/** 每個單位各看一次、做到就鎖住的那一類。`from` 以後才進入那個樣子的才算 @param {any} a @param {Env} E @param {(u: import('./roster.js').Unit) => boolean} is @param {string} [none] @param {Sum} [sum] @returns {Leaf} */
function latch(a, E, is, none, sum) {
  const ids = E.R.ids(a.group, none), st = { got: /** @type {number[]} */ ([]), was: /** @type {number[]} */ ([]), first: true }, w = want(a, left(ids, E));
  return { st,
    poll() { for (const i of ids) { const now = is(E.R.by(i)); if (!now) { const k = st.was.indexOf(i); if (k >= 0) st.was.splice(k, 1); } else if (st.first && (st0(st) || (sum && brought(i, E)))) st.was.push(i); else if (!st.was.includes(i) && !st.got.includes(i)) st.got.push(i); } st.first = false; },
    read: () => count(st.got.length, w), sum: () => ({ have: st.got.length, of: ids.length }) };
}
/** 中途才開始看的（有順序的第二步以後）：一開始就是那個樣子的不算，要離開再來一次 @param {any} st */
const st0 = st => st.late === true;
/** 只看現在 @param {() => Read} read @returns {Leaf} */
const now = read => ({ st: {}, read });
const yes = (/** @type {boolean} */ ok) => ({ ok, have: ok ? 1 : 0, need: 1 });

/** 還浮著、還活著：沉沒中與已沉不算；離場的看怎麼離的，撤走了算保住 @param {import('./roster.js').Unit} u */
const alive = u => !DEAD.has(u.body.life);
/** 某一種分區全部不能用（剩下的比例 ≤ left）；沒有那一種分區的不算 @param {import('./roster.js').Unit} u @param {string[]} kinds @param {any} spec @param {number} left */
export function out(u, kinds, spec, left = 0) {
  let n = 0, ok = 0; for (const z of spec[u.unit].zones ?? []) if (kinds.includes(z.kind)) { n++; if (u.body.zones[z.zone]?.state === 'ok' && !(z.needsPower && !u.body.power)) ok++; }
  return n > 0 && ok <= n * left + 1e-9;
}
/** 橫傾到這裡飛機就放不出去（弧度）〔預設值，8 度〕 */
const DECK_HEEL = 8 * Math.PI / 180;
/** 現在放不了飛機：飛行甲板全壞、停電、歪超過 8 度。`hold.js` 放飛和條件 `flightdeck-out` 都問這一支 @param {import('./roster.js').Unit} u @param {any} spec */
export const deckShut = (u, spec) => !u.body.power || Math.abs(u.body.heel) > DECK_HEEL || out(u, ['flightdeck'], spec);
/** 有飛行甲板的 @param {import('./roster.js').Unit} u @param {any} spec @returns {boolean} */
export const hasDeck = (u, spec) => (spec[u.unit].zones ?? []).some((/** @type {any} */ z) => z.kind === 'flightdeck');
/** 船上的砲座：打掉一座，連殺也算一個 @param {import('./roster.js').Unit} u @param {string} kind */
export const isMount = (u, kind) => slotOf(u.cls) === 'ship' && (kind === 'turret' || kind === 'gun' || kind === 'aa');
const WHAT = /** @type {Record<string, string[]>} */ ({ power: ['engine', 'power'], rudder: ['rudder'], guns: ['turret', 'gun'], aa: ['aa'] });

/** 每一種條件怎麼做。沒列在這裡的＝還沒做 @type {Record<string, (a: any, E: Env, from: () => number, sum?: Sum) => Leaf>} */
export const LEAVES = {
  // —— 靠紀錄
  sink: (a, E) => tally(a, E, r => r.k === 'kill' && slotOf(r.who?.cls ?? '') === 'ship' && (!a.cargo || E.spec[r.who?.unit ?? ''].cargo === a.cargo)),
  destroy: (a, E) => tally(a, E, r => a.part !== undefined ? r.k === 'zone' && (r.state === 'destroyed' || (a.state === 'suppressed' && r.state === 'suppressed')) : r.k === 'kill'),
  'shoot-down': (a, E) => tally(a, E, r => r.k === 'kill' && r.who?.cls === 'air' && r.credit > 0),
  hit: (a, E) => tally(a, E, r => r.k === 'hit' && r.result !== 'near-miss' && (a.exploded === false || r.result !== 'dud')),
  // 收回船上又再放出來的，同一個只算一次；好幾段加起來看的，記下數過哪幾個，疊的時候同一個不算兩次（tally.js 的 `pile()`）
  cleared: (a, E) => { const l = tally(a, E, r => r.k === 'clear', { weigh: () => 1 }); return { ...l, sum: () => ({ .../** @type {() => Tally} */ (l.sum)(), who: l.st.seen.map((/** @type {number} */ i) => E.R.by(i).same) }) }; },
  doomed: (a, E) => tally(a, E, r => r.k === 'doomed'),
  'flightdeck-out': (a, E) => tally(a, E, r => r.k === 'deck'),
  'sink-class': (a, E) => tally(a, E, r => r.k === 'verdict' && !!r.who && (r.who.body.sinkClass === a.class || r.who.body.also.includes(a.class))),
  tonnage: (a, E) => { const l = tally({ ...a, atLeast: undefined }, E, r => (r.k === 'kill' || (!!a.countDoomed && r.k === 'doomed')) && slotOf(r.who?.cls ?? '') === 'ship', { weigh: r => E.spec[r.who?.unit ?? ''].tons ?? 0 }); return { ...l, read: () => count(l.st.n, { min: a.atLeast ?? 1, max: null }) }; },
  'enemy-withdraw': (a, E) => tally(a, E, r => r.k === 'flee' || (!!a.countKills && r.k === 'kill'), { weigh: () => 1 }),
  'forced-turn': (a, E) => {
    const after = a.attacking === undefined ? null : E.R.ids(a.attacking);
    return tally(a, E, r => (r.k === 'turn' && (!after || after.includes(r.target))) || (!!a.countKills && r.k === 'kill'), { weigh: () => 1 });
  },
  'no-friendly-fire': (a, E) => { const st = { n: 0 }; return { st, on(r) { if (r.k === 'friendly' && r.mine) st.n++; }, read: () => count(st.n, { min: null, max: a.atMost ?? 0 }) }; },
  // 只看第一個接觸點：直接打中的那一點、或落點；波及到的不算
  'no-hit-tag': (a, E) => { const st = { n: 0 }, tag = a.tag ?? 'forbidden'; return { st, on(r) { if ((r.k === 'miss' || (r.k === 'hit' && r.result !== 'near-miss')) && r.mine && r.at && E.world.inArea(tag, r.at[0], r.at[2])) st.n++; }, read: () => count(st.n, { min: null, max: a.atMost ?? 0 }) }; },
  'damage-taken': (a, E) => {
    const ids = E.R.ids(a.group, 'player'), kind = a.kind ?? 'any', st = { n: 0 };
    const is = (/** @type {Rec} */ r) => kind === 'fired-upon' ? r.k === 'near' : kind === 'track' ? r.k === 'zone' && r.kind === 'track' && r.state === 'destroyed' : kind === 'magazine' ? r.k === 'zone' && r.kind === 'magazine' && r.state === 'destroyed'
      : r.k === 'hit' && (kind === 'any' || (kind === 'ram' ? r.how === 'ram' : r.cls === kind));
    return { st, on(r) { if (r.who && ids.includes(r.who.id) && is(r)) st.n++; }, read: () => count(st.n, a.atLeast === undefined ? { min: null, max: a.atMost ?? 0 } : { min: a.atLeast, max: a.atMost ?? null }) };
  },
  // 近身：打中的每一發射出時都在 inM 內，分在幾趟以上；其中至少幾發是在主要目標沉沒中以前打中它
  close: (a, E) => {
    const rule = { ...PASS, ...E.role.passRule, ...(isObj(a.rule) ? a.rule : {}) }, main = E.R.ids(a.group ?? E.role.main), ok = filter({ ...a, by: undefined }, E);
    const st = { hits: 0, main: 0, passes: /** @type {number[]} */ ([]), sunk: -1, pass: -1, mounts: 0 }, hits = a.atLeast ?? rule.hits;
    const got = (/** @type {number} */ pass) => { st.hits++; if (!st.passes.includes(pass)) st.passes.push(pass); };
    return { st,
      on(r) {
        if (r.k === 'kill' && r.who && main.includes(r.who.id) && st.sunk < 0) st.sunk = r.step;
        if (!r.hand || !r.rel || !r.who || !E.R.hostile(r.who.side) || slotOf(r.who.cls) === 'air' || (st.sunk >= 0 && r.step > st.sunk + rule.afterSinkSec * SEC) || !ok(r)) return;
        const dive = rule.diveCounts && signature(E.spec, r);
        if (r.rel.rangeM > rule.inM && !dive) return;
        if (r.k === 'zone' && r.kind === 'aa' && r.state !== 'ok') { if (st.pass !== r.rel.pass) { st.pass = r.rel.pass; st.mounts = 0; } if (++st.mounts === rule.strafeMounts) got(r.rel.pass); return; }
        if (r.k !== 'hit' || !heavy(r.cls) || r.result === 'dud' || (r.result === 'near-miss' && !(rule.nearMissCounts && r.cls === 'bomb'))) return;
        if (main.includes(r.who.id) && st.sunk < 0) st.main++;
        got(r.rel.pass);
      },
      read: () => ({ ok: st.hits >= hits && st.passes.length >= rule.passes && st.main >= rule.mainHitsBeforeSinking, have: Math.min(st.hits, st.passes.length < rule.passes ? hits - 1 : hits), need: hits }),
      // 幾趟、先打中主要目標都做到了才算數；沒做到的那一段是 0，不和別段的湊
      sum: () => ({ have: st.passes.length >= rule.passes && st.main >= rule.mainHitsBeforeSinking ? st.hits : 0, of: rule.hits }) };
  },
  dive: (a, E) => {
    const own = isObj(a.rule) ? a.rule : null;
    return tally({ ...a, by: undefined, group: a.group }, E, r => r.hand && (r.k === 'hit' || r.k === 'miss') && signature(E.spec, r, own));
  },
  // 穿串：進到最近的敵機 800 公尺內算一趟開始，全部離開 1,500 公尺外結束；一趟內親手打下幾架
  'strafe-chain': (a, E) => {
    const ids = E.R.ids(a.group), st = { in: false, n: 0, times: 0 }, need = a.count ?? 2, times = a.times ?? 1, ok = filter({ ...a, by: undefined }, E);
    return { st,
      on(r) { if (r.k === 'kill' && r.hand && r.who?.cls === 'air' && ids.includes(r.who.id) && (r.rel?.rangeM ?? Infinity) <= AIR_PASS.inM && ok(r)) { st.in = true; if (++st.n === need) st.times++; } },
      poll() { const me = E.R.by(E.me()); let d = Infinity; if (me) for (const i of ids) { const u = E.R.by(i); if (u.cls === 'air' && E.R.able(u)) d = Math.min(d, hullGap(me.body, u.body)); } if (d <= AIR_PASS.inM) st.in = true; else if (d > AIR_PASS.outM && st.in) { st.in = false; st.n = 0; } },
      read: () => count(st.times, { min: times, max: null }) };
  },
  streak: (a, E) => {
    const ids = E.R.ids(a.group), st = { n: 0, best: 0, at: -1 }, win = (a.windowSec ?? E.role.combo) * SEC;
    return { st, on(r) { if ((r.k === 'clear' || (r.k === 'zone' && r.state === 'destroyed' && r.who && isMount(r.who, r.kind))) && r.hand && r.who && ids.includes(r.who.id)) { st.n = st.at >= 0 && r.step - st.at <= win ? st.n + 1 : 1; st.at = r.step; st.best = Math.max(st.best, st.n); } }, read: () => count(st.best, { min: a.count ?? 2, max: null }) };
  },
  // —— 做到就鎖住
  disabled: (a, E, _from, sum) => latch(a, E, u => u.entered && (DEAD.has(u.body.life) || out(u, WHAT[a.what] ?? [a.what], E.spec, a.leftAtMost ?? 0)), undefined, sum),
  reach: (a, E, _from, sum) => latch(a, E, u => E.R.able(u) && E.world.inArea(a.area, u.body.pos[0], u.body.pos[2]), 'player', sum),
  // 被擊落的那一步就要判，等不到下一次每 6 步的數，所以讀的時候也直接問
  'player-lost': (_a, E) => { const st = { ok: false }; return { st, poll() { st.ok ||= E.lost(); }, read: () => yes(st.ok || E.lost()) }; },
  released: (a, E, _from, sum) => {
    const mine = a.group === undefined || a.group === 'player', ids = E.R.ids(a.group, 'player'), total = (/** @type {Record<string, number>} */ m) => a.store ? m[a.store] ?? 0 : Object.entries(m).reduce((n, [w, k]) => n + (heavy(E.spec['#' + w]?.class ?? 'gun') ? k : 0), 0);
    /** 玩家的看投了幾枚；一隊的看幾架投完。還沒投就被打掉的，寫了 `countKills` 也算處理完 */
    const look = () => { let n = 0, of = 0; for (const i of ids) { const u = E.R.by(i), had = total(u.carried); if (mine) { of += had; n += had - (u.entered ? total(u.body.ammo) : had); } else if (had > 0) { of++; if (u.entered && (total(u.body.ammo) === 0 || (a.countKills && DEAD.has(u.body.life)))) n++; } } return { n, of }; };
    // 帶過來時已經投掉的，前面的段算過了
    const before = () => ids.reduce((n, i) => { const u = E.R.by(i), had = total(u.carried), has = total(u.body.ammo); return n + (!brought(i, E) || !(had > 0) ? 0 : mine ? had - has : has === 0 ? 1 : 0); }, 0);
    const st = { n: 0, of: 0, ...(sum ? { base: before() } : {}) };
    return { st, poll() { const x = look(); st.n = Math.max(st.n, x.n - (st.base ?? 0)); st.of = x.of; }, read: () => count(st.n, want(a, st.of)), sum: () => ({ have: st.n, of: st.of }) };
  },
  chose: (a, E) => now(() => yes((E.chose()[a.choice] ?? E.chain.chose[a.choice]) === a.option)),
  'state-time': (a, E) => {
    const who = a.who ?? 'player', ids = E.R.ids(who, 'player'), st = { n: 0, run: 0, max: 0, all: 0 };
    return { st,
      poll(steps) { const on = ids.some(i => { const u = E.R.by(i); return E.R.able(u) && (!a.area || E.world.inArea(a.area, u.body.pos[0], u.body.pos[2])) && inState(u, a, E); }); st.all += steps; if (on) { st.n += steps; st.run += steps; st.max = Math.max(st.max, st.run); } else st.run = 0; },
      read: () => { const s = st.n / SEC, ok = (a.atMost === undefined || s <= a.atMost) && (a.atLeast === undefined || s >= a.atLeast) && (a.atMostFrac === undefined || st.n <= a.atMostFrac * st.all) && (a.maxRun === undefined || st.max / SEC <= a.maxRun); return { ok, have: a.maxRun !== undefined && a.atMost === undefined && a.atLeast === undefined ? st.max / SEC : s, need: a.atLeast ?? a.atMost ?? a.maxRun ?? a.atMostFrac * st.all / SEC }; },
      sum: () => ({ have: (a.maxRun === undefined ? st.n : st.max) / SEC, of: st.all / SEC }) };
  },
  // 爭到的時間（艘·秒）：原本在追的敵艦被逼退的每一秒加 1。同一艘同一個原因一次最多 capSec 秒，原因消失滿 30 秒才算下一次。飛機逼它轉的不算
  'time-bought': (a, E) => {
    const ids = E.R.ids(a.group), cap = (a.capSec ?? 60) * SEC, st = { n: 0, by: /** @type {Record<string, { n: number, off: number }>} */ ({}) };
    return { st, poll(steps) {
      for (const i of ids) {
        const u = E.R.by(i); if (!E.R.able(u) || !u.press || E.R.by(u.press.credit)?.cls === 'air' || (a.by === 'player' && !u.press.helped)) continue;
        const why = { turned: Math.abs(wrap(u.body.hdg - u.press.hdg)) >= Math.PI / 6, slow: u.body.speed < 7.7, blind: out(u, ['bridge'], E.spec), drawn: u.press.drawn }; let got = false;
        for (const [k, on] of Object.entries(why)) { const s = st.by[i + k] ??= { n: 0, off: 1e9 }; if (on) { if (s.off >= 30 * SEC) s.n = 0; s.off = 0; if (s.n < (k === 'drawn' ? 20 * SEC : cap)) { s.n += steps; got = true; } } else s.off += steps; }
        if (got) st.n += steps;
      } }, read: () => count(st.n / SEC, { min: a.atLeast ?? 1, max: null }) };
  },
  capture: (a, E) => { const l = held(a, E); return { ...l, poll(n) { l.poll?.(n); if (l.st.run >= (a.sec ?? 0) * SEC && l.st.on) l.st.ok = true; }, read: () => ({ ok: l.st.ok, have: l.st.ok ? a.sec ?? 1 : l.st.run / SEC, need: a.sec ?? 1 }) }; },
  // —— 會變回去：看現在
  hold: (a, E) => { const l = held(a, E); return { ...l, read: () => ({ ok: l.st.on && l.st.run >= (a.sec ?? 0) * SEC, have: l.st.run / SEC, need: a.sec ?? 1 }) }; },
  heel: (a, E, _from, sum) => {
    const ids = E.R.ids(a.group), st = { run: 0, deg: 0, ...(sum ? { last: /** @type {number[]} */ ([]) } : {}) }, SAMPLES = 10;
    return { st, poll(n) { st.deg = Math.max(0, ...ids.map(i => Math.abs(E.R.by(i).body.heel) * 180 / Math.PI)); st.run = st.deg >= (a.atLeast ?? 1) ? st.run + n : 0; if (st.last) { st.last.push(st.deg); if (st.last.length > SAMPLES) st.last.shift(); } }, read: () => ({ ok: st.run >= SEC, have: st.deg, need: a.atLeast ?? 1 }),
      // 要斜滿一秒才算，所以記最近一秒裡最小的那個角度
      sum: () => ({ have: (st.last?.length ?? 0) < SAMPLES ? 0 : Math.min(.../** @type {number[]} */ (st.last)), of: 1 }) };
  },
  protect: (a, E, _from, sum) => { const ids = E.R.ids(a.group, 'player'), st = { bad: /** @type {number[]} */ ([]) }, gone = goneBefore(a, E, ids, sum, t => t.of - t.have), have = () => ids.length - gone - st.bad.length; return { st, on: lostIn(a, E, ids, st), read: () => count(have(), want(a, ids.length - gone, 'all')), sum: () => ({ have: have(), of: ids.length }) }; },
  // 沒守住：寫「至少幾個」＝剩下的不到那麼多就成立；寫「最多幾個」＝沒掉的不超過那麼多
  'protect-failed': (a, E, _from, sum) => {
    const ids = E.R.ids(a.group, 'player'), st = { bad: /** @type {number[]} */ ([]) }, gone = goneBefore(a, E, ids, sum, t => t.have), w = want({ atLeast: a.atLeast, atLeastFrac: a.atLeastFrac }, ids.length - gone, 'all'), have = () => ids.length - gone - st.bad.length;
    return { st, on: lostIn(a, E, ids, st), read: () => a.atMost !== undefined && a.atLeast === undefined && a.atLeastFrac === undefined ? count(st.bad.length, { min: null, max: a.atMost }) : { ok: have() < /** @type {number} */ (w.min), have: have(), need: /** @type {number} */ (w.min) }, sum: () => ({ have: gone + st.bad.length, of: ids.length }) };
  },
  survive: (a, E) => { const ids = E.R.ids(a.group, 'player'); return now(() => a.group === undefined && E.lost() ? yes(false) : count(ids.filter(i => alive(E.R.by(i))).length, { min: ids.length, max: null })); },
  hull: (a, E) => { const ids = E.R.ids(a.group, 'player'); return now(() => { const have = Math.min(1, ...ids.map(i => alive(E.R.by(i)) ? E.R.by(i).body.hull : 0)); return { ok: have >= (a.atLeastFrac ?? 1) - 1e-9, have, need: a.atLeastFrac ?? 1 }; }); },
  fuel: (a, E) => now(() => { const u = E.role.unit, have = u ? u.body.fuel : 0, need = a.atLeast ?? 0; return { ok: have >= need, have, need }; }),
  // 跑道、甲板：還通的段數比例。段＝跑道段、放飛甲板那幾種分區；都沒有就看全部分區
  usable: (a, E) => { const ids = E.R.ids(a.target, 'player'); return now(() => {
    let n = 0, ok = 0; for (const i of ids) { const u = E.R.by(i), all = E.spec[u.unit].zones ?? [], l = all.filter((/** @type {any} */ z) => ['runway', 'flightdeck', 'pier'].includes(z.kind)); for (const z of l.length ? l : all) { n++; if (alive(u) && u.body.zones[z.zone]?.state === 'ok') ok++; } }
    const have = n ? ok / n : 0, need = a.atLeastFrac ?? 1; return { ok: have >= need - 1e-9, have, need }; }); },
  restarts: (a, E) => now(() => count(E.chain.restarts[a.segment ?? E.chain.seg] ?? 0, { min: null, max: a.atMost ?? 0 })),
  // 回來了：降落了；或那架還在、還有油，而且回到 home 2 公里內；或迫降成功（可以指定要在誰旁邊）
  returned: (a, E) => now(() => {
    const u = E.role.unit; if (!u || E.lost() || !alive(u)) return yes(false); const b = u.body;
    if (b.aux.ditched > 0) return yes(!a.ditchNear || E.R.ids(a.ditchNear.group).some(i => alive(E.R.by(i)) && hullGap(b, E.R.by(i).body) <= a.ditchNear.withinM));
    if (b.aux.landed > 0) return yes(true); const h = E.role.home; if (!h) return yes(false);
    const at = typeof h === 'string' ? E.R.ids(h).map(E.R.by).find(alive)?.body.pos : h; return yes(!!at && b.fuel > 0 && flat(b.pos, at) <= 2000);
  }),
  // 甩掉：沒有敵人的情報連續幾秒。等結果時自己飛出戰場的，出去以後也算沒人看到
  escape: (a, E) => { const st = { run: 0 }, need = a.sec ?? 60; return { st, poll(n) { const u = E.role.unit; st.run = u && (E.R.able(u) ? !seenBy(u, E, null, 0) : u.left !== null && !E.lost()) ? st.run + n : 0; }, read: () => ({ ok: st.run >= need * SEC, have: st.run / SEC, need }) }; },
  // —— 一直都要：破了就回不來
  'deny-arrival': (a, E) => {
    const ids = E.R.ids(a.group), round = a.around === undefined ? null : E.R.ids(a.around), st = { run: /** @type {Record<string, number>} */ ({}), bad: false, max: 0 }, hold = (a.holdSec ?? 0) * SEC;
    return { st, poll(n) { for (const i of ids) { const u = E.R.by(i), p = u.body.pos, on = E.R.able(u) && (round ? round.some(k => alive(E.R.by(k)) && E.R.by(k).entered && hullGap(u.body, E.R.by(k).body) <= (a.withinM ?? 0)) : E.world.inArea(a.area, p[0], p[2])); st.run[i] = on ? (st.run[i] ?? 0) + n : 0; if (on && st.run[i] >= hold) st.bad = true; } }, read: () => yes(!st.bad) };
  },
  escort: (a, E) => {
    const ids = E.R.ids(a.group, 'player'), st = { n: 0 }, max = a.awaySec ?? 0;
    return { st, poll(n) { const u = E.role.unit; if (!u || !E.R.able(u)) return; let x = 0, z = 0, k = 0; for (const i of ids) { const g = E.R.by(i); if (E.R.able(g)) { x += g.body.pos[0]; z += g.body.pos[2]; k++; } } if (k && Math.hypot(u.body.pos[0] - x / k, u.body.pos[2] - z / k) > (a.maxM ?? 0)) st.n += n; }, read: () => ({ ok: st.n <= max * SEC, have: st.n / SEC, need: max }) };
  },
  // —— 時間與彈
  'survive-until': (a, E, from) => now(() => { const t = (E.step() - from()) / SEC, need = isObj(a) ? a.sec : a; return { ok: t >= need && !E.lost(), have: t, need }; }),
  inflight: (a, E) => now(() => count(E.inflight(a), want(a, 0))),
};
/** 標準俯衝：俯角、投彈高度、落點都在兵器表的 `signatureDive` 裡 @param {any} spec @param {Rec} r @param {any} [own] */
function signature(spec, r, own) { const s = own ?? spec['#' + r.weapon]?.signatureDive; return !!s && !!r.rel && r.rel.diveDeg >= (s.minDeg ?? 0) && r.rel.altM <= (s.maxM ?? Infinity) && r.rel.altM >= (s.minM ?? 0) && r.missM <= (s.missMaxM ?? 30); }
/** 帶過來時已經沒了幾個。只算沉在某一區的（`notIn`），現在看不出是在哪裡沉的，照前面的段記的 @param {any} a @param {Env} E @param {readonly number[]} ids @param {Sum | undefined} sum @param {(t: Tally) => number} bad 前面疊起來沒保住幾個 */
function goneBefore(a, E, ids, sum, bad) { const n = ids.filter(i => lostBefore(i, E)).length; return !a.notIn || !sum ? n : Math.min(n, sum.was ? bad(sum.was) : 0); }
/** 掉了幾個；`notIn`＝只算沉在那一區的 @param {any} a @param {Env} E @param {readonly number[]} ids @param {{ bad: number[] }} st */
const lostIn = (a, E, ids, st) => (/** @type {Rec} */ r) => { if (r.k === 'kill' && r.who && ids.includes(r.who.id) && !st.bad.includes(r.who.id) && (!a.notIn || E.world.inArea(a.notIn, r.who.body.pos[0], r.who.body.pos[2]))) st.bad.push(r.who.id); };
/** 佔住一區：我方有人在、敵人沒有 @param {any} a @param {Env} E */
function held(a, E) {
  const st = { run: 0, on: false, ok: false };
  return { st, poll(/** @type {number} */ n) { let us = false, them = false; for (const u of E.R.units) if (E.R.able(u) && u.cls !== 'air' && E.world.inArea(a.area, u.body.pos[0], u.body.pos[2])) { if (E.R.hostile(u.side)) them = true; else if (u.side === E.R.playerSide || E.R.playerSide === null) us = true; } st.on = us && !them; st.run = st.on ? st.run + n : 0; } };
}
/** 敵方（或指定的那幾隊）的情報裡有沒有這個單位；`level` 0＝任何、1＝疑似以上 @param {import('./roster.js').Unit} u @param {Env} E @param {readonly number[] | null} from @param {number} level @param {string} [by] */
function seenBy(u, E, from, level, by) {
  const sides = new Set((from ? from.map(E.R.by) : E.R.units).filter(x => E.R.relation(x.side, u.side) === 'enemy').map(x => x.side));
  for (const s of sides) if (E.spotted(s, u.id, level, by)) return true;
  return false;
}
/** @param {import('./roster.js').Unit} u @param {any} a @param {Env} E */
function inState(u, a, E) {
  const b = u.body, turn = (/** @type {import('./roster.js').Unit} */ x) => Math.abs(wrap(x.histHdg[0] - x.histHdg[1])) * 2 * 180 / Math.PI >= TURN_FIGHT.deg;
  switch (a.state) {
    case 'turn-fight': return turn(u) && E.R.units.some(e => e.cls === 'air' && E.R.able(e) && E.R.relation(e.side, u.side) === 'enemy' && Math.hypot(e.body.pos[0] - b.pos[0], e.body.pos[1] - b.pos[1], e.body.pos[2] - b.pos[2]) <= TURN_FIGHT.withinM && turn(e));
    case 'lit': return E.lit(u);
    case 'exposed': return seenBy(u, E, null, 0, 'radar');
    case 'stopped': return b.speed < 0.5;
    case 'bogged': return b.aux.bogged > 0;
    case 'above-alt': return b.pos[1] > a.altM;
    default: throw Error('state-time 不認得 ' + a.state);
  }
}
/** 只問有沒有的：記 0 或 1 */
const FLAGS = ['survive', 'undetected', 'returned', 'escape', 'hold', 'capture', 'escort', 'deny-arrival', 'streak', 'sequence', 't', 'survive-until', 'player-lost'];
/** 還沒做的，和跟著哪一件 */
export const NOT_YET = /** @type {Record<string, string>} */ ({ straddle: 'CAP-62', 'cease-fire': 'CAP-51', pinned: '中段之後', dodged: '中段之後', coverage: 'CAP-44', 'hit-rate': 'CAP-44', procedure: '階段 10', seal: 'CAP-71', breach: 'CAP-43', 'keep-in-box': 'CAP-84', 'fire-spread': '4-3b' });
/** 由下面的組合自己處理的 */
const BUILT_IN = ['win', 't', 'sequence', 'undetected'];
/** 做好了的全部條件 */
export const READY = [...BUILT_IN, ...Object.keys(LEAVES)];
/** 靠一筆一筆紀錄的：中途才開始看時，從那一刻以後的才算，不用另外擋 */
const ANCHORS = ['first-hit', 'last-hit', 'last-hit-underwater', 'first-shot'];
/** 這幾種寫一個值就好 */
const plain = (/** @type {any} */ a) => a === true || a === null || a === undefined ? {} : a;

/** 這一場的條件表。開場把用到的全部編譯好，之後不加不減 @param {Env} E @param {{ marks: Record<string, number>, leaves: any[] }} S 存檔裡的那一塊；還原時是存著的 */
export function judge(E, S) {
  /** 存檔帶來的每一格狀態，照編譯先後 */ const saved = S.leaves; S.leaves = []; let k = 0;
  /** @type {{ on: ((r: Rec) => void)[], poll: ((n: number) => void)[] }} */ const all = { on: [], poll: [] };
  const map = new Map(), names = /** @type {Map<string, any[]>} */ (new Map()), wanted = /** @type {Set<string>} */ (new Set()), events = /** @type {Set<string>} */ (new Set());
  const mark = (/** @type {string} */ n) => { S.marks[n] ??= E.step(); };
  /** 登記一格狀態；還原時把存著的倒回去 @param {any} st */
  const keep = st => { const old = saved[k++]; if (old) { for (const x of Object.keys(st)) delete st[x]; Object.assign(st, old); } S.leaves.push(st); return st; };
  /** 從哪一步起算；沒發生過是 null @param {string | undefined} after @param {number} from */
  const since = (after, from) => after === undefined ? from : S.marks[after] !== undefined ? Math.max(from, S.marks[after]) : null;

  /**
   * 一個條件 → 看得懂的東西。`gate`＝有順序的那一步輪到了沒 @param {any} c @param {() => boolean} [gate] @param {Sum} [sum] @returns {{ read: () => Read, reset: (step: number) => void, sum?: () => Tally }}
   */
  function build(c, gate = () => true, sum) {
    const l = c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);
    if (l) { const xs = l.map((/** @type {any} */ x) => build(x, gate, sum)), need = c.all ? xs.length : c.any ? 1 : c.atLeast; return { read: () => { let n = 0; for (const x of xs) if (x.read().ok) n++; return { ok: n >= need, have: n, need }; }, reset: s => xs.forEach((/** @type {any} */ x) => x.reset(s)) }; }
    if (c.not) { const x = build(c.not, gate, sum); return { read: () => yes(!x.read().ok), reset: x.reset }; }
    const name = Object.keys(c)[0], raw = c[name], a = plain(raw), node = leaf(name, a, raw, gate, sum);
    map.set(c, node); if (!sum) names.set(name, [...(names.get(name) ?? []), node]);   // 記給跨段的不算：`after` 等的是這一段自己問的那一條
    if (isObj(a) && a.after !== undefined) wanted.add(a.after);
    return node;
  }
  /** @param {string} name @param {any} a @param {any} raw @param {() => boolean} gate @param {Sum} [sum] @returns {{ read: () => Read, reset: (step: number) => void, sum?: () => Tally }} */
  function leaf(name, a, raw, gate, sum) {
    if (name === 'win') return { read: () => yes(false), reset() {} };       // 贏了沒由收場那一支看
    if (NOT_YET[name]) throw Error(`條件 ${name} 還沒做（${NOT_YET[name]}）`);
    if (!READY.includes(name)) throw Error('不認得的條件 ' + name);
    if ((a.segment !== undefined && a.segment !== E.chain.seg)) throw Error('這裡只看得到現在這一段，條件問的是別的段 ' + a.segment);
    const T = keep({ from: 0, ok: false, ...(sum ? { top: /** @type {Tally | null} */ (null) } : {}) });
    if (name === 't') { const need = isObj(raw) ? raw.sec : raw; return { read: () => { const s = since(a.after, T.from), t = s === null ? 0 : (E.step() - s) / SEC; return { ok: s !== null && t >= need, have: t, need }; }, reset: (/** @type {number} */ s) => { T.from = s; } }; }
    if (name === 'sequence') {
      const Q = keep({ i: 0 }), xs = a.steps.map((/** @type {any} */ s, /** @type {number} */ i) => build(s, () => gate() && Q.i === i, sum));
      all.poll.push(() => { while (gate() && Q.i < xs.length && xs[Q.i].read().ok) { Q.i++; xs[Q.i]?.reset(E.step()); } });
      return { read: () => ({ ok: Q.i >= xs.length, have: Q.i, need: xs.length }), reset: (/** @type {number} */ s) => { Q.i = 0; T.from = s; xs[0].reset(s); } };
    }
    if (name === 'undetected') {
      const from = a.from === undefined ? null : E.R.ids(a.from), until = !a.until || a.until === 'end' ? null : build(a.until, gate, sum), U = keep({ bad: false, done: false });
      all.poll.push(() => { if (!gate() || U.bad || U.done) return; if (until?.read().ok) { U.done = true; return; } const u = E.role.unit; if (u && u.entered && seenBy(u, E, from, 1)) U.bad = true; });
      return { read: () => yes(!U.bad), reset: () => { U.bad = false; U.done = false; } };
    }
    const x = LEAVES[name](a, E, () => T.from, sum), blank = structuredClone(x.st), st = keep(x.st), timed = a.within !== undefined || a.after !== undefined, on = x.on, poll = x.poll;
    /** 這一刻在不在時限裡 */ const inTime = () => { const s = since(a.after, T.from); return s !== null && (a.within === undefined || E.step() - s <= a.within * SEC); };
    if (on) all.on.push(r => { if (gate() && r.step >= T.from && (!timed || inTime() || r.k === 'shot')) on(r); });
    if (poll) all.poll.push(n => { if (gate() && (!timed || inTime())) poll(n); });
    // 只看現在的，寫了時限：時限內成立過就算
    if (timed && !on && !poll) all.poll.push(() => { if (!gate() || !inTime()) return; if (x.read().ok) T.ok = true; if (sum) { const t = value(name, x); if (!T.top || t.have > T.top.have) T.top = t; } });
    return { sum: () => timed && !on && !poll ? T.top ?? { have: 0, of: 1 } : value(name, x), read: () => { const r = x.read(); if (timed && !on && !poll) r.ok = T.ok; return r; },
      reset: (/** @type {number} */ s) => { for (const f of Object.keys(st)) delete st[f]; Object.assign(st, structuredClone(blank)); if ('first' in st) st.late = s > 0; T.from = s; T.ok = false; } };
  }
  /** 這一段數到多少 @param {string} name @param {{ read: () => Read, sum?: () => Tally }} x @returns {Tally} */
  function value(name, x) { if (x.sum && !FLAGS.includes(name)) return x.sum(); const r = x.read(); return { have: FLAGS.includes(name) ? Number(r.ok) : r.have, of: 1 }; }
  return {
    /** 編譯一個條件；同一份物件之後用 `seen` 問 @param {any} c */
    add: c => build(c),
    /** 編譯一條記給跨段用的（一片葉子，沒寫要多少）；回傳「這一段數到多少」 @param {any} c @param {Tally | undefined} was 前面的段疊起來是多少 @returns {() => Tally} */
    count(c, was) { const x = build(c, undefined, { was }), name = Object.keys(c)[0]; return () => value(name, x); },
    /** `after` 指得到嗎：這一段沒有那件事的話，那一條在這一段不會發生 @param {string} n */ knows: n => ANCHORS.includes(n) || events.has(n) || READY.includes(n),
    /** 時間表的事件代號，`after` 可以指它 @param {string} id */ event: id => { events.add(id); },
    /** 全部編譯完叫一次：`after` 指到的條件沒有人在數，就補一個；指到不認得的丟例外 */
    done() {
      for (const w of [...wanted]) if (!ANCHORS.includes(w) && !events.has(w) && !names.has(w)) { if (!READY.includes(w)) throw Error('after 不認得 ' + w); build({ [w]: true }); }
      if (saved.length && saved.length !== k) throw Error('存檔的條件和這一場不同');
    },
    /** 要從哪件事起算的，在寫別的地方用到（`win` 的 `after`） @param {string} n */ need: n => { wanted.add(n); },
    /** 那個條件現在怎樣 @param {any} c @returns {Read} */ read: c => /** @type {any} */ (map.get(c)).read(),
    /** @param {any} c */ seen: c => map.get(c).read().ok,
    /** 核心送來一筆 @param {Rec} r */
    feed(r) {
      const him = !!r.who && E.R.hostile(r.who.side);
      if (r.k === 'shot' && r.mine) mark('first-shot');
      for (const f of all.on) f(r);
      if (r.k === 'hit' && r.mine && him && r.result !== 'near-miss' && r.result !== 'dud') { mark('first-hit'); S.marks['last-hit'] = r.step; if (r.cls === 'torpedo' || r.cls === 'depth') S.marks['last-hit-underwater'] = r.step; }
      note();
    },
    /** 每 6 步一次；`n`＝距離上一次幾步 @param {number} n */
    poll(n) { for (const f of all.poll) f(n); note(); },
    /** 事件發生了，`after` 從這裡起算 @param {string} id */ fired: id => mark(id),
    marks: S.marks,
  };
  /** 有人在等的條件，第一次成立的那一步記下來 */
  function note() { for (const w of wanted) if (S.marks[w] === undefined && names.get(w)?.some(x => x.read().ok)) mark(w); }
}
