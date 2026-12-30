// 一場交戰：每一步照固定的順序把各塊接起來。狀態全部在 `S`（純資料，照抄就是存檔）；這裡沒有檔案層級的變數，同一頁兩場互不影響。
import { STEP, dist, flat, hullGap, toHull, wrap, turn, unturn } from './geom.js';
import { stream, next as roll } from './rng.js';
import { eventLog } from './events.js';
import { unitViews, frozen } from './snapshot.js';
import { enlist, roster, roleUnit, slotOf } from './roster.js';
import { openWorld, closeWorld, add, setArea, dropArea, drift } from './world-state.js';
import { why as whyOrder, give, drive, spot, anew } from './commands.js';
import { magazine, stamp, around, heavy, lender, INFLIGHT } from './shots.js';
import { shaped, dueNow, mend } from './damage.js';
import { openParry, toughness } from './parry.js';
import { barrel, blankBarrel, times, mates } from './guns.js';
import { stir, calm, HEAR_M } from './alert.js';
import { openIntel, headOf } from './intel.js';
import { brush, isBait, lured, proxOf } from './seeker.js';
import { openKnown } from './known.js';
import { beginHold, openHold } from './hold.js';
import { mark, again, zoneBlame, lifeBlame, newsBlame, tagOf, press as pressed, pressTag, passBy, passIn, pushed, wound, BURN } from './credit.js';
import { judge, out as outOf, isMount, PASS, deckShut, hasDeck } from './conditions.js';
import { timeline, beginTime } from './timeline.js';
import { begin, tick, settleOne, closes, reached, holds, timeUp, canRetry, canFast, leaves, lostAs } from './end.js';
import { across, spans, taskLeaves } from './across.js';
import { behaviorOf, conditionsOf, eachLeaf, highs, notYet } from './parts.js';
import RATES from './rates.json' with { type: 'json' };
import LIMITS from './limits.json' with { type: 'json' };
/** @typedef {import('../public.d.ts').BattleSetup} BattleSetup */
/** @typedef {import('../public.d.ts').ModeRules} ModeRules */
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./shots.js').Shot} Shot */
/** @typedef {import('./parts.js').Parts} Parts */
/** @typedef {ReturnType<typeof fresh>} State 要存的全部 */

const SEC = 60;
/** 母艦在前面的段沒了，飛機一開場就在空中：離地面、海面幾公尺〔預設值〕 */
const ALOFT = 300;
/** 坐進去以後幾步內從電腦的操縱漸變過來；放手幾步後把自動的部分交還；玩家沒了再演幾步；離開邊界前再給幾步 */
export const BLEND = 60, HANDBACK = 480, LOST = 180, EDGE = 600;
/** 收場的鍵：不看有沒有坐在座位上 */
const LEAVE = ['tmp.return', 'tmp.result'], CLOSING = [...LEAVE, 'tmp.retry', 'tmp.skip'];
/** 哪些動作屬於自動分工的哪一件 */
const PART = /** @type {[string, RegExp][]} */ ([['helm', /^(steer|turn\.|power\.|cruise|sprint|sail\.|depth\.|course\.)/], ['guns', /^(fire\.|drop\.|aim\.|ammo\.|guns\.|zone\.|assign\.|battery\.)/]]);
/** `auto` 收得到的分工。其他的是駕駛方式（座位檔的參數，`off` 是關掉），清單在行為模組的 `actions`；這兩種由電腦照分隊的命令開，其他的由行為模組的 `fromActions` 看 `auto` 自己開 */
const SHARE = ['guns', 'aa', 'formation'], BY_ORDER = ['route', 'helm'];
const DOWN = new Set(['dying', 'gone']);
/** 走直線、會打到半路上自己人的；自己人在射線幾度內就不開（正切） */
const STRAIGHT = new Set(['gun', 'flak', 'shell', 'rocket', 'torpedo']), FRIEND_TAN = Math.tan(3 * Math.PI / 180);
/** 還不知道是什麼的，幾秒內就會到才先打 */
const RUSH_SEC = 20;
/** 會追的彈幾步更新一次目標在哪 */
const TRACK = 6;
/** 自己有導引頭的靠什麼看；沒列的（`semi` `wire` `coord`）自己看不到 */
const SEEKER = /** @type {Record<string, 'eye' | 'radar' | 'sound'>} */ ({ ir: 'eye', radar: 'radar', antiship: 'radar', ground: 'radar', acoustic: 'sound' });
/** 導引頭看得到離正前方幾弧度以內，沒寫的照這個 */
const FOV = 1.2;
/** 打到了等於沒打到 */
const NOTHING = new Set(['dud', 'no-pen', 'ricochet']);
/** 魚雷離船多近才算衝著它來；幾公尺內開始算 */
const TORPEDO = { passM: 150, fromM: 3000 };
/** 看得清一個地方，看的是地面、海面上幾公尺 */
const LOOK_UP = 5;
const LEVELS = ['unknown', 'suspect', 'confirmed'];

/** 開場的狀態 @param {BattleSetup} setup @param {Parts} parts */
function fresh(setup, parts) {
  /** @typedef {{ list: any[], who: Record<number, { uid: number, eye: boolean, told: string, was?: string | true }>, next: number }} Intel */
  const tables = /** @type {any} */ (setup.tables), N = enlist(setup, tables.units), env = structuredClone(/** @type {any} */ (setup.env)) ?? {};
  const role = playerRole(setup), mine = role ? N.squads.find(q => q.id === role)?.members[0] ?? 0 : 0;
  return {
    step: 0, ids: { event: 1, shot: 1, salvo: 1 }, units: N.units, squads: N.squads, live: /** @type {Shot[]} */ ([]), wait: /** @type {number[]} */ ([]), hold: beginHold(),
    intel: /** @type {Record<string, Intel>} */ (Object.fromEntries(setup.sides.map((/** @type {any} */ s) => [s.id ?? s, { list: [], who: {}, next: 1, tracks: {} }]))),
    world: openWorld(setup.worldState), env, rng: { world: stream(setup.seed, 'world'), sense: stream(setup.seed, 'sense'), spawn: stream(setup.seed, 'spawn') },
    judge: { marks: /** @type {Record<string, number>} */ ({}), leaves: /** @type {any[]} */ ([]) }, told: /** @type {Record<string, boolean>} */ ({}), time: beginTime(), end: begin(/** @type {any} */ (setup.goal)),
    /** 收場定案的那一步與結果；`at`＝第幾步發 `end` */ done: { at: -1, set: -1, got: /** @type {any} */ (null) },
    me: { unit: mine, seated: false, seat: '', preset: '', assists: /** @type {string[]} */ ([]), feel: 'arcade', since: 0, held: /** @type {Record<string, any>} */ ({}), auto: /** @type {Record<string, boolean>} */ ({}), /** 駕駛方式：`auto:level` 的 `level`；沒開是空的 */ pilot: '', hold: /** @type {Record<string, number>} */ ({}),
      target: /** @type {{ unit: number, contact: number, zone?: string } | null} */ (null), key: /** @type {'leave' | 'now' | 'retry' | null} */ (null), left: false, fast: false, lost: -1, kind: /** @type {'end' | 'ai-takeover' | 'trip' | null} */ (null), needs: true, refill: /** @type {Record<string, number>} */ ({}) },
    pass: { n: 1, on: false, shot: /** @type {number[]} */ ([]), hits: 0 }, dry: false, combo: { n: 0, at: -1 }, high: /** @type {Record<string, number>} */ ({ highlight: 0, second: 0 }),
    bounds: { at: [0, 0, 0], level: 0, since: -1 }, key: /** @type {number[]} */ ([]), mode: /** @type {any} */ (null),
  };
}
/** 玩家坐的是哪一隊 @param {BattleSetup} setup */
export const playerRole = setup => setup.player ? roleUnit(/** @type {any[]} */ (setup.roles), setup.player.role) : null;

/**
 * @param {Parts} parts @param {BattleSetup} setup @param {ModeRules} rules @param {State | null} saved
 * @param {{ rate: (contact: boolean) => void }} host 敵人有動作時通知時鐘；不影響模擬
 */
export function openSim(parts, setup, rules, saved, host) {
  const L = parts.limits ?? LIMITS, tables = /** @type {any} */ (setup.tables), mode = tables.mode?.[setup.play] ?? {}, S = saved ?? fresh(setup, parts), R = roster(setup, S);
  const role = /** @type {any} */ (setup.roles.find((/** @type {any} */ r) => r.id === setup.player?.role)) ?? null, base = role?.shareWith ? { .../** @type {any} */ (setup.roles.find((/** @type {any} */ r) => r.id === R.playerGroup)), ...role } : role;
  const lacks = notYet(setup, parts, base, mode);
  if (!saved) for (const q of S.squads) for (const c of [q.standing, q.order]) if (c && whyOrder({ ...c, to: q.id }, R) === 'order-no-target') lacks.push(`${q.id}：命令 ${c.do} 指到這一場沒有的隊`);
  if (lacks.length) throw Error('這一場用到還沒做的：' + lacks.join('；'));
  const spec = /** @type {Record<string, any>} */ ({ ...tables.units }); for (const [k, w] of Object.entries(tables.weapons ?? {})) spec['#' + k] = w;
  const act = S.units.map(u => behaviorOf(parts, spec[u.unit])), world = parts.world.create({ setup, live: S.world, env: S.env, step: () => S.step }), Wd = /** @type {any} */ (setup.world) ?? {};
  const mag = magazine(S, L.slots.pools, setup.slots.inflight), log = eventLog(L.guard.showEventsPerStep), ids = { get event() { return S.ids.event; }, set event(v) { S.ids.event = v; }, outside: 1 }, goal = /** @type {any} */ (setup.goal);
  const sides = Object.keys(S.intel), skill = (/** @type {string} */ side) => R.hostile(side) ? setup.difficulty.enemy : setup.difficulty.ally;
  if (!saved) enlistMinds();

  // ── 條件：先後固定，存檔靠它
  /** 這一段有沒有這一隊；好幾段的任務會問到別段的 @param {any} n @returns {boolean} */
  const there = n => { try { return R.ids(n).length > 0; } catch { return false; } };
  const asked = conditionsOf(setup, base, mode), ofs = new Set(); for (const c of [...asked, ...setup.watch, ...taskLeaves(goal)]) eachLeaf(c, (_k, a) => { if (typeof a?.of === 'string' && there(a.of)) ofs.add(a.of); });
  const roles = /** @type {string[]} */ ([...ofs]), mainName = base?.main ?? (() => { let m = 'any'; for (const l of goal?.mid ? [...goal.watch ?? []].reverse() : leaves(goal?.win).reverse()) { const a = l[Object.keys(l)[0]]; if (typeof a?.group === 'string' && there(a.group) && R.ids(a.group).some(i => R.hostile(R.by(i).side))) m = a.group; } return m; })();
  const J = judge({ R, step: () => S.step, world, spec, me: () => S.me.unit, lost: () => S.me.lost >= 0, lit: u => world.light(u.body.pos[0], u.body.pos[1], u.body.pos[2]) >= 0.5, worldSetup: Wd,
    inflight: a => { if (a.from === undefined && (a.by ?? 'player') === 'player') return mag.mine(a.kind); const from = a.from === undefined ? null : R.ids(a.from); let n = 0; for (const s of S.live) if (s.on && (from ? from.includes(s.by) : !s.mine && !R.hostile(s.side)) && (a.kind ? INFLIGHT[s.cls] === a.kind || s.cls === a.kind : INFLIGHT[s.cls])) n++; return n; },
    carried: uid => { const u = R.by(uid), q = S.squads[u.group]; return q.more?.carried?.[q.members.indexOf(uid)] ?? null; },
    spotted: (side, uid, level, by) => { const I = S.intel[side]; for (const c of I.list) if (I.who[c.id]?.uid === uid && (level === 0 || c.level !== 'unknown') && (!by || c.by.includes(by))) return true; return false; },
    role: { get unit() { return R.by(S.me.unit) ?? null; }, home: base?.home ?? null, roles, passRule: base?.passRule ?? mode.passRule, main: mainName, combo: setup.rampage?.comboSec ?? 10 },
    chain: { chose: /** @type {any} */ (setup.chainState?.chose ?? {}), restarts: /** @type {any} */ (setup.chainState?.restarts ?? {}), seg: setup.run.path.at(-1)?.kind === 'seg' ? /** @type {any} */ (setup.run.path.at(-1)).seg : '' }, chose: () => S.time.chose }, S.judge);
  for (const e of setup.events) J.event(/** @type {any} */ (e).id);
  for (const s of goal?.stars ?? []) for (const l of leaves(s)) if (l.win?.after && (!goal.whole || J.knows(l.win.after))) J.need(l.win.after);
  for (const c of asked) J.add(c); const A = across({ setup, J, R, picked: () => S.time.chose }); J.done();
  const H = openHold(S.hold, { R, spec, world: Wd, slots: setup.slots, step: () => S.step, order: c => order(c), say: (q, state, w) => told(q, state, w), truce: () => truce(), deckOut: u => deckShut(u, spec), deckDead: u => { const dead = (/** @type {string[]} */ kinds) => { const l = (spec[u.unit].zones ?? []).filter((/** @type {any} */ z) => kinds.includes(z.kind)).map((/** @type {any} */ z) => /** @type {any} */ (u.body.zones[z.zone])); return l.length > 0 && l.every((/** @type {any} */ z) => z?.state === 'destroyed' && !(z.until > 0)); }; return dead(['flightdeck']) || (!u.body.power && dead(['engine', 'power'])); }, manned: u => u.id === S.me.unit && (S.me.seated || S.me.left),
    release(u, d) { const q = S.squads[u.group]; born(u, q.members.indexOf(u.id), q, d); u.entered = u.came = true; u.since = S.step; emit('spawn', { from: d.by }, { who: u.id }); },
    stow(u) { keep(u); u.entered = false; emit('leave', { why: 'aboard' }, { who: u.id, ...pressTag(u, S.step) }); fled(u); const q = S.squads[u.group]; if (q.order?.do === 'withdraw' && !q.members.some(i => R.able(R.by(i)) && R.by(i).entered)) { q.order = null; told(q, 'done', 'aboard'); } },
    sink(u, by) { const l = { ...lifeBlame(by, S.step), how: 'lost-with-carrier' }; u.last = u.doom = l; u.body.life = u.was.life = 'gone'; u.body.cause = l.how; emit('life', { life: 'gone', rest: null }, tagOf(u, l)); swept(u, l); },
    grounded(u, by) { swept(u, { ...(by.deckBy ?? lifeBlame(by, S.step)), how: 'grounded' }); },
    away(u, by) { u.left = 'withdrawn'; u.outWhy = by.outWhy; emit('leave', { why: /** @type {any} */ (by.outWhy) }, { who: u.id }); fled(u, by.press && { ...by.press, hand: false }); },
    hangar(u, v) { u.body.hangar = /** @type {any} */ (v); act[u.id - 1].set?.(u.mind, 'hangar', v, S.step); } });
  /** 整條鏈的任務連前面的段一起看；其他的只看這一段 */
  const seen = (/** @type {any} */ c) => A.has(c) ? A.seen(c) : J.seen(c), when = (/** @type {any} */ c) => holds(c, seen), passRule = { ...PASS, ...mode.passRule, ...base?.passRule };
  /** 這一段自己寫的時間保底，最晚的那一個 */
  const segSec = (() => { let m = -1; for (const c of [setup.endWhen, ...setup.events.filter((/** @type {any} */ e) => [e.do].flat().some((/** @type {any} */ a) => a.end)).map((/** @type {any} */ e) => e.when)]) for (const x of leaves(c)) if (x.t !== undefined && x.t?.after === undefined) m = Math.max(m, typeof x.t === 'number' ? x.t : x.t.sec); return m < 0 ? undefined : m; })();
  /** 現在這一段的代號 */ const here = setup.run.path.at(-1)?.kind === 'seg' ? /** @type {any} */ (setup.run.path.at(-1)).seg : '';
  const since = (/** @type {string} */ a) => J.marks[a] === undefined ? null : J.marks[a] * STEP;

  const T = timeline(/** @type {any[]} */ (setup.events), /** @type {any[]} */ (setup.choices), S.time, {
    seen: when, fired: J.fired, env: S.env, enter: g => enter(g), order: c => order(c), area: a => setArea(S.world, a, S.step, L.slots.world.areas), areaOff: id => dropArea(S.world, id),
    set: (g, what, v) => { for (const i of R.ids(g)) { const u = R.by(i); u.script = S.step; act[i - 1].set?.(u.mind, what, v, u.entered ? S.step : 0); act[i - 1].pose(u.mind, u.body); if (u.kept) keep(u); } },
    report: a => { emit('report', { text: a.report, args: a.args ?? {}, priority: a.priority ?? 'report' }, a.about ? { target: R.ids(a.about)[0] } : {}); if (a.alert) contact(); },
    blast: a => boom(a), ask: () => {}, emit: (k, d) => emit(k, d),
  });
  // 這幾個在步進裡重複用，不每步新建
  const edges = /** @type {{ a: string, v?: any, up?: true }[]} */ ([]), touches = /** @type {import('./shots.js').Touch[]} */ ([]), ray = { hit: false, t: 1, prop: -1 }, orders = S.squads.map(q => ({ id: q.id, index: 0, of: q.members.length, alert: q.alert, goal: { ...q.goal }, more: q.more, mates: /** @type {import('./guns.js').Mate[]} */ ([]) })), always = setup.rules.friendlyId !== 'by-sensor', I = openIntel({ S, R, spec, always }), K = openKnown({ R, I, sides, ship: H.ship });
  const none = Object.freeze({ move: null, aim: Object.freeze([]), fire: Object.freeze([]) }), urgent = { on: false };
  if (!saved) for (const g of S.squads) { const to = g.more?.aboard; if (!to) continue; const q = R.squad(to); if (!q) throw Error(`${g.id}：aboard 寫的 ${to} 這一場沒有`); const over = H.board(q, g); if (!over.length) continue; if (q.members.every(i => R.by(i).left === null && !DOWN.has(R.by(i).body.life))) throw Error(`${g.id}：${to} 載不下 ${g.unit}，多了 ${over.length} 個`); over.forEach(i => aloft(R.by(i), g)); }
  if (!saved) { for (const u of S.units) { const g = setup.groups.find(x => x.id === u.name); if ((!g || g.enter === 'start') && u.body.life !== 'gone' && !H.aboard(u.id)) queue(u); } for (const a of Wd.areas ?? []) setArea(S.world, a, 0, L.slots.world.areas); admit(true); center(); K.start(); }

  // ════════ 小工具 ════════
  /** @param {import('../public.d.ts').EventKind} kind @param {any} data @param {any} [more] @param {boolean} [mine] */
  function emit(kind, data, more, mine) { return log.emit(ids, S.step, kind, data, more, mine); }
  function contact() { if (S.me.seated) host.rate(true); }

  /** 兵器表寫的最高速 @param {Unit} u */
  function vmax(u) { const p = spec[u.unit].move?.[0]?.params ?? {}; return p.maxSpeed ?? p.vMax ?? p.speed ?? Math.max(1, u.body.speed); }
  /** 記住分區現在的樣子，再放出來時帶著 @param {Unit} u */
  function keep(u) { u.kept = { zones: structuredClone(Object.fromEntries(Object.entries(u.body.zones).map(([k, z]) => [k, { state: z.state, hp: z.hp }]))) }; }
  function enlistMinds() {
    for (const q of S.squads) q.members.forEach((id, i) => born(S.units[id - 1], i, q));
  }
  /** 配齊一個單位：開場每個一次；從船上放出來的，放出來那一刻在那裡再配一次（分區帶著上次回來的樣子，彈和油補滿） @param {Unit} u @param {number} i 這一隊的第幾個 @param {import('./roster.js').Squad} q @param {{ pos: number[], hdg: number, speed: number, exit: string }} [from] */
  function born(u, i, q, from) {
      const id = u.id, sp = spec[u.unit], more = q.more ?? {}, c = u.kept ?? more.carried?.[i] ?? null, cap = c?.cap ?? {}, own = more.initial ?? {}, bad = own.members ?? {};
      // 帶入時 `worst` 壓的，和這一段自己的開場狀態取比較糟的
      const { ammo: capAmmo = 1, ...capped } = cap, initial = { ...own, ...capped, ...(cap.speedFrac === undefined ? {} : { speedFrac: Math.min(cap.speedFrac, own.speedFrac ?? 1) }) }, speed = from?.speed ?? c?.speed ?? u.speed0, at = from?.pos ?? u.at, hdg = from?.hdg ?? u.hdg0;
      const ammo = /** @type {Record<string, number>} */ ({ ...more.ammo });
      if (!more.ammo) { const l = sp.loadouts?.[more.loadout ?? 'default'], stores = Array.isArray(l) ? l : l?.stores ?? []; for (const s of stores) ammo[s.store] = (ammo[s.store] ?? 0) + s.count; for (const m of sp.mounts ?? []) { const w = m.weapon ?? m.part; ammo[w] = (ammo[w] ?? 0) + (m.rounds ?? Infinity); } }
      u.carried = { ...ammo };
      const have = c?.ammo ?? (typeof initial.ammo === 'object' ? { ...ammo, ...initial.ammo } : ammo), k = typeof initial.ammo === 'number' && !c?.ammo ? initial.ammo : 1;
      // 用不完的（無限大）乘 0 是 0：這一段打不出去，帶到下一段還是 0
      const part = (/** @type {number} */ n, /** @type {number} */ f) => f > 0 ? Math.floor(n * f) : 0;
      u.body.ammo = Object.fromEntries(Object.entries(ammo).map(([w, n]) => [w, k === 1 ? have[w] ?? n : part(have[w] ?? n, k)]).map(([w, n]) => [w, capAmmo < 1 ? Math.min(n, part(ammo[w], capAmmo)) : n]));
      const start = i < (bad.destroyed ?? 0) ? 'destroyed' : i < (bad.destroyed ?? 0) + (bad.suppressed ?? 0) ? 'suppressed' : null;
      u.mind = act[id - 1].create({ spec: sp, at, hdg, speed: initial.speedFrac === undefined ? speed : Math.min(speed, initial.speedFrac * vmax(u)), initial: { ...initial, ...(from ? { exit: from.exit } : {}), ...(start ? { all: start } : {}), ...(c?.fuel === undefined ? {} : { fuel: c.fuel }) }, carried: c, tables, rng: u.dice, step: S.step, id, more });
      stock(u); act[id - 1].pose(u.mind, u.body); u.body.prevPos = [...u.body.pos]; u.body.prevRot = [...u.body.rot];
      if (c?.life) u.body.life = /** @type {any} */ (c.life); if (c?.rest !== undefined) u.body.rest = c.rest; if (c?.cause) u.body.cause = c.cause; if (c?.left === 'withdrawn') u.left = 'withdrawn';
      u.histAlt.fill(u.body.pos[1]); u.histHdg.fill(u.body.hdg); u.histDive.fill(0); u.plan = null; u.ctl = null; u.cool = {}; u.body.news.length = 0;
      u.was.life = u.body.life; u.was.rest = u.body.rest; u.was.sink = u.body.sinkClass; u.was.also = u.body.also.length; for (const z in u.body.zones) { u.was.zones[z] = u.body.zones[z].state; u.was.fires[z] = u.body.zones[z].fire; }
      u.cleared = DOWN.has(u.body.life);                                          // 再放出來的又是一個要對付的
      if (c && !u.kept) { u.deckOut = noFly(u); u.cleared ||= u.left !== null || beaten(u); }   // 帶過來就已經這樣的，前面的段算過了
  }

  // ════════ ② 進場 ════════
  /** 母艦在前面的段沒了、自己還活著的：一開場就在外面，沒有母艦，也不佔別艘的位置。飛機從空中開始，寫的高度太低（本來擺在船上）就拉到 ALOFT 公尺 @param {Unit} u @param {import('./roster.js').Squad} q */
  function aloft(u, q) {
    if (u.cls === 'air') { const top = Math.max(0, world.height(u.at[0], u.at[2])); if (u.at[1] < top + ALOFT / 2) u.at[1] = top + ALOFT; u.speed0 ||= vmax(u) * 0.6; }
    born(u, q.members.indexOf(u.id), q); queue(u);
  }
  /** @param {string} g */
  function enter(g) { for (const i of R.ids(g)) queue(R.by(i)); }
  /** @param {Unit} u */
  function queue(u) { if (H.aboard(u.id)) return H.go(u); if (!u.entered && u.left === null && u.body.life !== 'gone' && !u.wait) { u.wait = true; S.wait.push(u.id); } }
  /** 有名額的進場；同一類滿了就在外面等，空出來的下一步才進 @param {boolean} [first] */
  function admit(first) {
    if (!S.wait.length) return;
    const n = R.used(), max = /** @type {any} */ (setup.slots); let k = 0;
    // 玩家自己那一架先算進去，不會因為名額滿了開不了場
    if (first) S.wait.sort((a, b) => Number(b === S.me.unit) - Number(a === S.me.unit) || a - b);
    for (const i of S.wait) {
      const u = R.by(i), slot = slotOf(u.cls);
      if (u.presence === 'full' && n[slot] >= max[slot] && i !== S.me.unit) { S.wait[k++] = i; const q = S.squads[u.group]; if (!S.told['wait ' + q.id]) { S.told['wait ' + q.id] = true; emit('wave', { group: q.id, state: 'standby', sec: 0 }); } continue; }
      if (u.presence === 'full') n[slot]++; u.wait = false; u.entered = u.came = true; u.since = S.step; /** 讀檔後 `body` 和行為模組各有一份分區，先接回同一份再加時間 */ act[i - 1].pose(u.mind, u.body); for (const z in u.body.zones) { const s = /** @type {any} */ (u.body.zones[z]); if (s.until > 0) s.until += S.step; } if (!first) emit('spawn', {}, { who: i });
    }
    S.wait.length = k;
  }

  // ════════ 命令 ════════
  /** @param {import('./roster.js').Squad} q @param {string} state @param {string} why */
  function told(q, state, why) { emit('order-state', { state, why }, { who: q.members[0] }); }
  /** @param {any} c */
  function order(c) {
    const w = whyOrder(c, R);
    // 放飛不佔這一隊現在的命令：一邊照走，一邊放
    if (!w && c.do === 'launch') { for (const g of [c.to].flat()) { const q = /** @type {import('./roster.js').Squad} */ (R.squad(g)); told(q, 'active', 'given'); const no = H.launch(q, c); if (no) told(q, 'failed', no); } return ''; }
    if (w) { for (const g of [c.to].flat()) { const q = R.squad(g); if (q) told(q, 'failed', w); } return w; } give(c, R, S.step, told); if (c.target && c.target !== 'any') for (const g of [c.to].flat()) K.asked(/** @type {import('./roster.js').Squad} */ (R.squad(g)).side, R.ids(c.target)); return '';
  }
  /** 這一隊這一次把命令裡的單位當成情報的哪一筆 */
  const chosen = Object.assign(/** @type {Map<number, any>} */ (new Map()), { q: S.squads[0] });
  /** 命令說的那一個單位，在這一隊的情報裡最像的是哪一筆：認不出來的只挑近的，不會準準地找到真的那一個 @param {number} id */
  function pickFor(id) { if (!chosen.has(id)) { const me = chosen.q.members.map(R.by).find(R.able); chosen.set(id, me ? I.find(chosen.q, [id], me.body.pos) : null); } return chosen.get(id); }
  /** 開打前就知道在場上的隊：一開始就進場、不在船上 */
  const OPEN = new Set(S.squads.filter(q => { const g = setup.groups.find(g => g.id === q.id); return !q.more?.aboard && (!g || g.enter === 'start'); }).map(q => q.id));
  /** 情報裡的這一筆，記成那個單位；沒有是 0 @param {any} c */
  const pin = c => { if (!c) return 0; const id = S.intel[chosen.q.side].who[c.id].uid; chosen.set(id, c); return id; };
  /** 肉眼看不看得清那裡：扣掉天候、煙、地形、亮度以後，看得到的距離的幾成以內 @param {Unit} u @param {number} px @param {number} pz @param {number} part */
  function clearly(u, px, pz, part) {
    const far = Math.max(0, ...(spec[u.unit].sensors ?? []).map((/** @type {any} */ k) => (k.kind === 'eye' ? k.rangeM : 0))) * part, a = u.body.pos, d = flat(a, [px, 0, pz]); if (d > far) return false;
    const y = Math.max(0, world.height(px, pz)) + LOOK_UP; return d <= far * Math.min(1, world.light(px, y, pz)) * world.sight([a[0], a[1] + (u.body.aux.top ?? u.body.box.hi[1]), a[2]], [px, y, pz], 'eye');
  }
  /** @type {Parameters<typeof drive>[1]} */
  const driving = {
    R, step: 0, world: Wd, center: S.bounds.at, say: told, vmax, launch: H.launch, unload: H.unload, home: H.home, near: H.near, loading: H.loading, views: clearly, knows: K.gone, vague: K.vague, open: s => OPEN.has(s.id),
    seen: (_side, id) => pickFor(id)?.pos ?? null, nearest: (_side, from) => pin(I.nearest(chosen.q, from)), other: (_side, from) => pin(I.nearest(chosen.q, from, true)),
    about: (_side, id) => { const c = pickFor(id); return c ? { id: c.id, grade: I.grade(chosen.q, c, [id]), clear: I.plain(chosen.q, c) } : null; },
    still: (side, contact, ids) => { const c = I.byId(side, contact); return c ? { pos: c.pos, grade: I.grade(chosen.q, c, ids), level: LEVELS.indexOf(c.level), dead: I.spent(chosen.q, c) } : null; },
    course: (_side, id) => { const v = pickFor(id)?.vel; return v && Math.hypot(v[0], v[2]) > 0.5 ? Math.atan2(v[0], -v[2]) : NaN; },
  };
  /** @param {import('./roster.js').Squad} q */
  function steerSquad(q) {
    driving.step = S.step; chosen.clear(); chosen.q = q; drive(q, driving); const g = q.goal; g.contact = g.target ? chosen.get(g.target)?.id ?? 0 : 0;
    const c = q.order ?? q.standing; if (c?.speedFrac !== undefined && c.speed === undefined && q.members.length) g.speed = c.speedFrac * driving.vmax(R.by(q.members[0]));
    // 出了邊界的電腦自己回頭；要離場的照走
    if (!g.away && R.by(q.members[0]).warned >= 2) { g.x = S.bounds.at[0]; g.z = S.bounds.at[2]; }
  }

  // ════════ ① 玩家 ════════
  const mine = () => R.by(S.me.unit) ?? null, stopped = () => S.end.stopAt !== null || S.me.left || S.done.set >= 0;
  /** 中間段停手以後全場停火、不再放新的進場：只讓已經射出去的落地，等的時候不會多沉一艘 */
  const truce = () => !!goal?.mid && S.end.stopAt !== null;
  /** 這一刻的樣子，收場那一支看的 */
  function nowIs() {
    const m = J.marks['last-hit'], u = S.me;
    return { sec: S.step * STEP, seen, since, own: S.time.end ?? (closes(setup.endWhen, S.end, S.step * STEP, seen, mode.afterWinSec ?? 0) || (u.lost >= 0 && base?.onPlayerLost?.until && base.onPlayerLost.until !== 'end' && when(base.onPlayerLost.until)) ? /** @type {const} */ ('end') : null), key: u.key, lost: u.kind, needs: u.needs,
      timeUp: timeUp(setup.rampage, S.step), segSec, enemies: foes(), inflight: mag.mine() > 0, away: !!mine()?.left, seg: here, foe: !!goal?.runs && S.live.some(s => s.on && R.hostile(s.side) && heavy(s.cls)), hitAgo: m === undefined ? undefined : (S.step - m) * STEP, sinking };
  }
  /** 還有能動、能開火的敵人，或還會再來 */
  function foes() {
    for (const u of S.units) { if (!R.hostile(u.side) || u.presence !== 'full') continue; if (u.wait) return true; if (R.able(u) && !(u.cleared && u.body.speed < 0.5)) { const sp = spec[u.unit]; if ((sp.weapons ?? sp.mounts ?? []).length || u.cls !== 'fixed') return true; } }
    return T.more() || H.coming(R.hostile);
  }
  /** 致命傷還沒沉，或沉法還沒定 @param {any} group */
  function sinking(group) { for (const i of !spans(goal) ? R.ids(group) : [group].flat().flatMap(g => there(g) ? R.ids(g) : [])) { const b = R.by(i).body; if (b.life === 'doomed' || (b.life === 'dying' && (slotOf(R.by(i).cls) !== 'ship' || b.sinkClass === null))) return true; } return false; }
  /** 離開以後在等結果：再按一次「看結算」就照現在的判。還沒按過離開就在等的，先按一次是離開。已經沒了、不會再贏的只能等落地 */
  const now = () => !goal?.mid && S.me.left && S.end.stopAt !== null && !S.end.out;
  const keyOut = { why: 'none', store: '', contact: 0 };
  const actions = () => { const u = mine(); return S.me.seated && u ? act[u.id - 1].actions ?? [] : []; };
  /** 這個寫法歸哪一筆：清單上有就是它；只寫動作的，帶參數問也是那一筆；清單上只有別的參數，這個座位就沒有這一種。沒帶參數問的是第一個輪得到的 @param {string} a @returns {string | null} */
  function entry(a) {
    const l = actions(), id = a.split(':', 1)[0]; if (l.includes(a) || l.includes(id)) return l.includes(a) ? a : id;
    const own = l.filter(x => x.startsWith(id + ':')); return !own.length ? id : a !== id ? null : own.find(x => why(x) !== 'none') ?? null;
  }
  /** 這個動作現在能不能用；`動作:參數` 問的是那一種 @param {string} a @returns {string} */
  function why(a) {
    if (S.done.set >= 0) return CLOSING.includes(a) ? 'ended' : 'none';
    if (a === 'tmp.result' && now()) return '';
    // 中間段離開（或這一趟結束）以後才出現的「看結算」照樣按得動：那就是到了這一段的收場
    if (a === 'tmp.result' && goal?.mid && S.end.ask !== null && S.end.stopAt === null) return '';
    if (LEAVE.includes(a)) return S.me.left || S.end.out || (goal?.mid && S.me.kind === 'trip') ? 'leaving' : '';
    if (a === 'tmp.retry') return goal && canRetry(goal, S.end, nowIs()) ? '' : 'none';
    if (a === 'tmp.skip') return canFast(S.end, nowIs()) ? '' : 'none';
    const u = mine(); if (!S.me.seated || !u) return 'none';
    if (a === 'target.main') return mainContact(u) ? '' : 'no-target'; if (a === 'target.next' || a === 'target.pick') return S.intel[u.side].list.some(c => I.foe(S.squads[u.group], c)) ? '' : 'no-target';
    if (a.startsWith('auto') && !actions().includes(a)) { const v = a.slice(5); if (a === 'auto') return whyAuto(); if (v === 'off' || SHARE.includes(v)) return ''; if (!actions().includes('auto')) return v === 'helm' && !pilots().length ? '' : 'none'; }
    const at = entry(a); if (at === null) return 'none';
    if (stopped() && /^(fire|drop)\./.test(a)) return 'ended';
    keyOut.why = 'none'; keyOut.store = ''; keyOut.contact = 0; act[u.id - 1].keys?.(u.mind, at, keyOut); return keyOut.why || (keyOut.contact && !I.byId(u.side, keyOut.contact) ? 'no-target' : '') || (keyOut.store && !(u.body.ammo[keyOut.store] > 0) ? 'empty' : '');
  }
  /** 主要目標在情報裡最像的那一筆：認不出來的只挑近的，不會準準地跳到真的那一個 @param {Unit} u */
  function mainContact(u) { const q = S.squads[u.group]; return mainName === 'any' ? I.nearest(q, u.body.pos) : I.find(q, R.ids(mainName), u.body.pos); }
  /** 清單上的駕駛方式 */
  const pilots = () => actions().filter(x => x.startsWith('auto:'));
  /** 沒帶值的 `auto`：開著就是關；沒開就看有沒有一種開得起來，都不行就說第一個輪得到的為什麼 */
  function whyAuto() { if (S.me.pilot) return ''; const l = (pilots().length ? pilots() : ['auto:helm']).map(why); return l.includes('') ? '' : l.find(w => w !== 'none') ?? 'none'; }
  /** 換目標：照情報裡的距離一個一個輪 */
  function nextTarget() {
    const u = /** @type {Unit} */ (mine()), q = S.squads[u.group], { who, list } = S.intel[u.side], l = list.filter(c => I.foe(q, c) && !I.spent(q, c)).map(c => ({ c, id: who[c.id].uid })).sort((a, b) => (a.c.threat?.etaSec ?? Infinity) - (b.c.threat?.etaSec ?? Infinity) || flat(u.body.pos, a.c.pos) - flat(u.body.pos, b.c.pos) || a.c.id - b.c.id);
    if (l.length) { const n = l[(l.findIndex(x => x.id === S.me.target?.unit) + 1) % l.length]; S.me.target = { unit: n.id, contact: n.c.id }; }
  }
  /** 選到的是情報的哪一筆：那一筆過期就當作沒選，再出現也不會自己認出來。點模型選的，正看得到才對得上 */
  function keepTarget() {
    const t = S.me.target, side = R.playerSide; if (!t || !side) return;
    if (t.contact) { if (!I.byId(side, t.contact)) S.me.target = null; } else { const c = I.about(side, t.unit); if (c && I.eyed(side, c)) t.contact = c.id; }
  }
  /** 把一筆輸入放進這一步 @param {any} e */
  function input(e) {
    const me = S.me, u = mine();
    if (e.kind === 'command') order(e.c);
    else if (e.kind === 'choice') T.pick(e.id, e.picked, S.step);
    else if (e.kind === 'leave') rise();
    else if (e.kind === 'seat' && e.who) {
      if (whySit(e.who)) return; if (me.seated) rise();
      const n = R.by(e.who.unit); Object.assign(me, { unit: n.id, seated: true, seat: e.who.seat, preset: e.who.preset, assists: [...e.who.assists], feel: e.who.turnFeel, since: S.step, held: {}, hold: {}, auto: {}, pilot: '', target: null, fast: false });
      n.fine = true; act[n.id - 1].toFine?.(n.mind); emit('seat-in', { seat: me.seat, preset: me.preset }, { who: n.id });
    } else if (e.kind === 'action') {
      const { a, v } = e;
      if (LEAVE.includes(a)) { if (a === 'tmp.result' && now()) me.key = 'now'; else me.key ??= 'leave'; urgent.on = true; return; }
      if (a === 'tmp.retry') { me.key = 'retry'; urgent.on = true; return; }
      if (a === 'tmp.skip') { me.fast = true; rise(); host.rate(false); return; }
      if (!me.seated || !u) return;
      if (a === 'auto') return pilot(typeof v === 'string' ? v : me.pilot ? 'off' : (pilots().find(x => !why(x)) ?? (pilots().length || why('auto:helm') ? '' : 'auto:helm')).slice(5));
      if (a === 'target.next') return nextTarget();
      if (a === 'target.main') { const c = mainContact(u); if (c) me.target = { unit: S.intel[u.side].who[c.id].uid, contact: c.id }; return; }
      // 點光點的給 `contact`，點模型的給 `unit`
      if (a === 'target.pick') { const id = v?.contact ? S.intel[u.side].who[v.contact]?.uid ?? 0 : v?.unit; if (id && R.by(id)) { me.target = { unit: id, contact: v.contact ?? 0, ...(v.zone ? { zone: v.zone } : {}) }; keepTarget(); } return; }
      for (const [p, is] of PART) if (me.auto[p] && !e.up && is.test(a)) { if (p === 'helm') pilot('off'); else me.hold[p] = S.step + HANDBACK; }
      if (e.up) delete me.held[a]; else me.held[a] = v ?? true;
      edges.push(e.up ? { a, v, up: true } : { a, v });
    }
  }
  /** 自動：照送來的值設定，不是反過來切 @param {string | undefined} v */
  function pilot(v) { const me = S.me; if (!v) return; if (SHARE.includes(v)) { me.auto[v] = true; delete me.hold[v]; } else { me.pilot = v === 'off' ? '' : v; me.auto.helm = !!me.pilot; } }
  /** 能不能坐 @param {import('../public.d.ts').SitRequest} r */
  function whySit(r) {
    const u = R.by(r.unit); if (S.done.set >= 0) return 'ended'; if (!u || !R.able(u)) return 'gone';
    if (u.side !== R.playerSide) return 'not-ours';
    const st = (spec[u.unit].seats ?? []).find((/** @type {any} */ s) => (s.seat ?? s) === r.seat); if (!st || !act[u.id - 1].fromActions) return 'no-seat';
    return u.name !== R.playerGroup && !st.takeover ? 'no-takeover' : stopped() ? 'ended' : '';
  }
  /** 離開座位：電腦接手，沿用這一隊的命令 */
  function rise() { const me = S.me, u = mine(); if (!me.seated) return; me.seated = false; me.held = {}; me.hold = {}; me.auto = {}; me.pilot = ''; if (u) { u.fine = false; act[u.id - 1].toCoarse?.(u.mind); u.plan = null; emit('seat-out', { seat: me.seat }, { who: u.id }); } }
  /** 這一條是玩家自己在這一段要做的 @param {any} c */
  function toMe(c) { const a = c[Object.keys(c)[0]] ?? {}; return (a.segment === undefined || a.segment === here) && (a.group === undefined || a.group === 'player' || a.group === R.playerGroup); }
  /** 按了離開、或開始等結果：停手，電腦把它開去還沒做到的地方（家、終點、甩掉敵人）。先做贏還差的，贏了再看星星 @param {boolean} [again] 等結果時才贏的：星星沒有要去的地方就照原來的 */
  function goHome(again) {
    const u = mine(); rise(); if (!u || !R.able(u)) return; const span = spans(goal), q = S.squads[u.group], to = (/** @type {any} */ o) => { q.order = { to: q.id, ...o }; anew(q, S.step); };
    /** 這幾條要去哪；沒有要去的是 null。`keep`＝已經甩掉了也要守著，別的還沒做到以前不能又被看到 @param {any[]} l @param {boolean} keep */
    const trip = (l, keep) => {
      const todo = l.flatMap(c => leaves(c)).filter((/** @type {any} */ c) => !span || toMe(c)), has = (/** @type {string} */ k) => todo.find((/** @type {any} */ c) => c[k] && (k === 'returned' || (keep && k === 'escape') || !seen(c))), area = has('reach')?.reach.area;
      if (area && spot(area, Wd)) return { do: 'goto', at: area }; if (has('returned') && base?.home) { const at = spot(base.home, Wd); return at ? { do: 'goto', at: at.at } : { do: 'follow', target: base.home }; } return has('escape') ? { do: 'retreat' } : null;
    };
    if (goal.mid) { const o = trip(goal.watch ?? [], false); if (o) to(o); return; }   // 中間段還沒打完：沒有要去的地方就沿用這一隊的命令，沒有命令的在原地繞，留在場上
    const o = (S.end.wonAt === null && trip([goal.win], true)) || trip(goal.stars, false); if (o || !again) to(o ?? { do: 'withdraw' });
  }

  // ════════ ③④ 想、操縱、動 ════════
  /** 玩家與電腦的操縱量併起來：自動的部分用電腦的，剛坐進去的第一秒漸變 @param {Unit} u @param {import('./parts.js').Ctl} ai */
  function mixed(u, ai) {
    const me = S.me, B = act[u.id - 1], p = /** @type {any} */ (B.fromActions)(u.mind, { held: me.held, edges, target: me.target, auto: me.pilot }, me.assists, world), auto = (/** @type {string} */ k) => !!me.auto[k] && !(me.hold[k] > S.step), move = (auto('helm') && BY_ORDER.includes(me.pilot)) || (u.warned >= 2 && me.held.steer === undefined) ? ai.move : p.move, k = (S.step - me.since + 1) / BLEND;
    const c = { move: k < 1 && u.ctl?.move && move ? blend(u.ctl.move, move, k) : move, aim: auto('guns') ? ai.aim : p.aim, fire: auto('guns') ? ai.fire : auto('aa') ? [...p.fire, ...ai.fire.filter((/** @type {any} */ f) => spec['#' + f.weapon].class === 'flak').map((/** @type {any} */ f) => ({ ...f, auto: true }))] : p.fire, hand: !auto('guns'), jettison: p.jettison };
    return c;
  }
  /** @param {any} a @param {any} b @param {number} k */
  function blend(a, b, k) { const o = { ...b }; for (const f in o) if (typeof o[f] === 'number' && typeof a[f] === 'number' && Number.isFinite(a[f])) o[f] = a[f] + (o[f] - a[f]) * k; return o; }
  /** @param {Unit} u */
  function drivePilot(u) {
    const n = S.step, B = act[u.id - 1], q = S.squads[u.group], think = /** @type {any} */ (RATES.think)[u.cls], on = S.me.seated && u.id === S.me.unit;
    if (u.plan === null || (n + u.index) % think === 0) { const o = /** @type {any} */ (orders[u.group]); Object.assign(o.goal, q.goal); delete o.goal.target; o.index = q.members.indexOf(u.id); o.alert = q.alert; mates(o.mates, q.members, R); u.plan = B.think(u.mind, /** @type {any} */ (o), I.list(q), world, skill(u.side), u.ai, n); }
    let c = /** @type {any} */ (B.control(u.mind, u.plan, world)); if (on) c = mixed(u, c);
    if (B.guard) { const hand = c.hand; c = B.guard(u.mind, c, world, (n + u.index) % /** @type {any} */ (RATES.guard)[slotOf(u.cls)] === 0); if (hand !== undefined) c.hand = hand; }
    u.ctl = c; const subs = on && u.cls === 'air' ? RATES.sub : 1; if (u.cls !== 'squad' || (n + u.index) % RATES.squadMove === 0) for (let i = 0; i < subs; i++) B.step(u.mind, c, world, i, subs);
  }

  // ════════ ⑥ 開火 ════════
  /** @param {Unit} u */
  function shoot(u) {
    const c = u.ctl, me = u.id === S.me.unit, on = me && S.me.seated; if (c.jettison && u.body.ammo[c.jettison] > 0) { u.body.ammo[c.jettison] = 0; u.fled = true; emit('jettison', { store: c.jettison }, { who: u.id, ...pressTag(u, S.step) }); fled(u); stock(u); }
    if (!c.fire?.length || truce() || (me && (stopped() || (S.me.fast && !on)))) return;
    const salvo = S.ids.salvo; let used = false;
    for (const f of c.fire) {
      const w = spec['#' + f.weapon], W = w && parts.weapons[w.class]; if (!W || !(u.body.ammo[f.weapon] > 0) || (!f.gun && (u.cool[f.weapon] ?? 0) > S.step) || !u.body.power && w.needsPower) continue;
      const hand = on && !!c.hand && !f.auto;                                   // 玩家親手扣的；自動分工射的不算
      // 電腦只認情報的編號：不在情報裡的、還不能打的都不開；拿到的是情報估計的位置。`to` 是真的單位，只給核心記帳用
      const q = S.squads[u.group], bait = isBait(w), c1 = f.contact ? I.list(q).find(k => k.id === f.contact) ?? null : null; if (hand ? f.contact && !(c1 && c1.id > 0) : (f.contact || f.target) && !(c1 && sure(q, c1))) continue;
      const to = bait ? null : hand && !c1 ? R.by(f.target ?? S.me.target?.unit ?? 0) ?? null : c1 ? R.by(S.intel[u.side].who[c1.id].uid) ?? null : null, mark = c1 && !(hand && to) ? I.markOf(c1) : to ? handMark(u, to) : null;
      const g = crew(u).gun = barrel(f.gun, u.body, muzzle), each = g ? Math.min(g.rounds, u.body.ammo[f.weapon]) : 1;
      if (W.canFire?.(w, crew(u), mark, world) || mag.why(w.class, on) || (!hand && STRAIGHT.has(w.class) && friendAhead(u, mark))) continue;
      const count = Math.min(f.count ?? 1, Math.ceil(u.body.ammo[f.weapon] / each), mag.why(w.class, on) ? 0 : 64), part = f.part ?? (hand ? S.me.target?.zone : null) ?? ''; let made = 0;
      for (let i = 0; i < count && !mag.why(w.class, on); i++) {
        const s = mag.take(S.ids.shot++, w.class, on); s.weapon = f.weapon; s.by = u.id; s.side = u.side; s.credit = u.id; s.hand = hand; s.target = to?.id ?? 0; s.part = part; s.store = ''; s.born = S.step; s.dies = 3600; s.hp = toughness(w); s.rounds = each;
        s.mark = mark && guide(w) ? { ...mark, body: { pos: [...mark.body.pos], vel: [...mark.body.vel] } } : null; s.prey = s.mark ? /** @type {any} */ (S.intel[u.side].who[s.mark.id])?.shot ?? 0 : 0; W.spawn(w, crew(u), mark, c.aim ?? [], u.dice, lent.lend(s)); lent.back(s); s.prev[0] = s.pos[0]; s.prev[1] = s.pos[1]; s.prev[2] = s.pos[2]; s.dies = S.step + Math.round(s.dies);
        stamp(s, u, to); s.rel.step = S.step; s.rel.pass = S.pass.n; s.rel.salvo = salvo; s.rel.clean = f.clean ?? true; s.rel.aim = f.aim ?? 'eye';
        const x = s.ext; x.speed = u.body.speed; x.afloat = u.cls !== 'sub' || u.body.pos[1] > -3; x.pincer = false; if (roles.length) x.of = roles.map(n => gap(u, n)); if (to && heavy(w.class)) pinch(s);
        if (on && heavy(w.class) && to && !S.pass.shot.includes(to.id)) S.pass.shot.push(to.id);
        made++; used = true;
      }
      if (!made) continue; u.shotAt = S.step;
      const inf = me && setup.rampage && setup.rampage.refillSec[f.weapon] === 0; if (!inf) { u.body.ammo[f.weapon] = Math.max(0, u.body.ammo[f.weapon] - made * each); if (me && u.body.ammo[f.weapon] <= 0 && setup.rampage?.refillSec[f.weapon] !== undefined) S.me.refill[f.weapon] = S.step + Math.round(setup.rampage.refillSec[f.weapon] * SEC); }
      if (!g) u.cool[f.weapon] = S.step + Math.max(1, Math.round((w.reloadSec ?? (w.rpm ? 60 / w.rpm : 1)) * SEC * (R.hostile(u.side) ? setup.difficulty.enemy.fireGap : 1)));
      emit('fire', { calMm: w.calMm ?? 0, count: made, muzzle: /** @type {any} */ (f).muzzle ?? '' }, { who: u.id, ...(to ? { target: to.id } : {}), weapon: f.weapon, class: heavy(w.class) ? 'score' : 'show', ...(hand ? { hand: true } : {}) }, on);
      if (!bait) J.feed(rec('shot', to, { by: u.id, credit: u.id, mine: on, hand, weapon: f.weapon, cls: w.class }));
      if (R.hostile(u.side)) contact(); if (u.press) u.press.drawn = !!to && to.name === R.playerGroup;
      if (!bait) q.fired += made * each;
    }
    if (used) { S.ids.salvo++; stock(u); }
  }
  /** 彈數變了，告訴行為模組 @param {Unit} u */
  function stock(u) { act[u.id - 1].stores?.(u.mind, u.body.ammo); }
  /** 電腦開火前：要以為它是敵人才打；不知道是哪一邊、或還看不出是什麼的不打，除非正衝著我方來、20 秒內就到 @param {import('./roster.js').Squad} q @param {any} c */
  function sure(q, c) { const i = I.iff(q, c); return (i === 'enemy' && c.level !== 'unknown') || ((i === 'enemy' || i === 'unknown') && (c.threat?.etaSec ?? Infinity) <= RUSH_SEC); }
  const lent = lender(), crews = /** @type {import('./parts.js').Crew[]} */ ([]), muzzle = blankBarrel();
  /** 給武器看的「誰射的」：是誰、在哪、什麼姿態；被誰打過、在打誰不給 @param {Unit} u */
  const crew = u => (crews[u.id] ??= { id: u.id, unit: u.unit, cls: u.cls, side: u.side, index: u.index, body: u.body, gun: null });
  /** 玩家親手瞄的：肉眼正看得到就照看到的位置（畫面上就在那裡）；看不到、只有雷達聲納的光點就照情報的估計；情報裡沒有就沒有 @param {Unit} u @param {Unit} to @returns {import('./intel.js').Mark | null} */
  function handMark(u, to) { const c = I.about(u.side, to.id); if (!c) return null; const m = I.markOf(c); if (I.eyed(u.side, c)) { m.from = 'sight'; m.errM = 0; m.bearingOnly = false; for (let i = 0; i < 3; i++) { m.body.pos[i] = to.body.pos[i]; m.body.vel[i] = to.body.vel[i]; } } return m; }
  /** 飛出去以後靠什麼追；空字串＝不會追。飛彈沒寫的當作雷達 @param {any} w @returns {string} */
  const guide = w => { const g = w.guidance?.type ?? w.guidance ?? (w.class === 'missile' ? 'radar' : 'none'); return g === 'none' ? '' : g; };
  /** 導引頭自己看不看得到：在視野裡，而且沒被擋住。聽聲音的只聽得到水裡的 @param {Shot} s @param {any} w @param {'eye' | 'radar' | 'sound'} k @param {{ pos: ArrayLike<number> }} b @param {boolean} wet */
  function homes(s, w, k, b, wet) {
    const { a, d } = EYE; let m = 0, v = 0, dot = 0; for (let i = 0; i < 3; i++) { a[i] = b.pos[i]; d[i] = a[i] - s.pos[i]; m += d[i] * d[i]; v += s.vel[i] * s.vel[i]; dot += d[i] * s.vel[i]; }
    if (m > 1 && v > 1e-6 && dot < Math.cos(w.guidance?.fovRad ?? FOV) * Math.sqrt(m * v)) return false; if (k === 'sound') { if (!wet) return false; a[1] = Math.min(a[1], -1); }
    return world.sight(/** @type {any} */ (s.pos), a, k) > 0;
  }
  const EYE = { a: /** @type {[number, number, number]} */ ([0, 0, 0]), d: [0, 0, 0] };
  /**
   * 會追的彈知道目標在哪：自己的導引頭看得到就準；看不到就靠射的那一方的情報，只認射的時候那一個編號；都沒有就照最後看到的往前推。
   * 看不到、情報也過期了就是跟丟：之後不會重新認出原來那一個，要重新偵測（怎麼找由武器模組做） @param {Shot} s @param {any} w
   */
  function track(s, w) {
    const m = s.mark; if (!m) return null; const p = m.body.pos, v = m.body.vel; for (let i = 0; i < 3; i++) p[i] += v[i] * STEP;
    const g = guide(w); if (s.lost || g === 'coord' || (S.step + s.id) % TRACK) return m; if (s.bait) return chaseBait(s, m);
    const k = SEEKER[g], u = k && s.target ? R.by(s.target) : null, x = k && s.prey ? S.live.find(o => o.id === s.prey && o.on) : null, b = u ? R.here(u) ? u.body : null : x ?? null, now = b && homes(s, w, k, b, u ? u.cls === 'ship' || u.cls === 'sub' : b.pos[1] < 0) ? b : null, c = now ?? I.byId(s.side, m.id);
    if (!c) { s.lost = true; m.from = 'guess'; return m; }
    if (now && u && (s.bait = lured(s, w, u, S.live, id => spec['#' + id], (R.hostile(u.side) ? setup.difficulty.enemy.decoy.byEnemy : setup.difficulty.enemy.decoy.vsPlayer), S.step, setup.seed))) return chaseBait(s, m);
    m.from = now ? 'seeker' : 'intel'; m.errM = now ? 0 : /** @type {any} */ (c).errM; m.bearingOnly = !now && /** @type {any} */ (c).bearingOnly; for (let i = 0; i < 3; i++) { p[i] = c.pos[i]; v[i] = c.vel[i]; } m.hdg = headOf(v) ?? m.hdg; return m;
  }
  /** 被騙走的：追那一枚誘餌，燒完就是跟丟。武器模組不知道自己被騙 @param {Shot} s @param {import('./intel.js').Mark} m */
  function chaseBait(s, m) { const f = S.live.find(o => o.id === s.bait && o.on); if (!f) { s.lost = true; m.from = 'guess'; return m; } m.from = 'seeker'; m.errM = 0; m.bearingOnly = false; for (let i = 0; i < 3; i++) { m.body.pos[i] = f.pos[i]; m.body.vel[i] = f.vel[i]; } return m; }
  const LINE = { a: [0, 0, 0], d: [0, 0, 0], p: [0, 0, 0] };
  /** 電腦開火前：射線上 3 度內、比目標近的地方有自己人的外殼就不開。打一塊地方的（沒有目標）照那一塊的中心看。`by-sensor` 時別隊的自己人要認得出來才算，位置照情報 @param {Unit} u @param {import('./intel.js').Mark | null} to */
  function friendAhead(u, to) {
    const g = S.squads[u.group].goal; if (!to && g.kind !== 'attack-area') return false;
    const { a, d } = LINE, b = u.body.pos, q = S.squads[u.group]; for (let i = 0; i < 3; i++) d[i] = (to ? to.body.pos[i] : i === 0 ? g.x : i === 2 ? g.z : g.y || 0) - b[i]; const far = Math.hypot(d[0], d[1], d[2]) || 1; for (let i = 0; i < 3; i++) d[i] /= far;
    for (const f of S.units) {
      if (f === u || !R.here(f) || R.relation(u.side, f.side) !== 'ally') continue; const c = always || f.group === u.group ? null : I.about(u.side, f.id); if (!always && f.group !== u.group && (!c || I.iff(q, c) !== 'friend')) continue;
      for (let i = 0; i < 3; i++) a[i] = b[i] - (c ? c.pos[i] - f.body.pos[i] : 0); const x = f.body.pos[0] - a[0], y = f.body.pos[1] - a[1], z = f.body.pos[2] - a[2], m = x * d[0] + y * d[1] + z * d[2], r = f.body.reach;
      if (m <= -r || m >= far + r || Math.sqrt(Math.max(0, x * x + y * y + z * z - m * m)) > r + far * FRIEND_TAN || toHull(a, f.body) === 0) continue;
      // 離外殼多遠減掉那裡的寬度：沿著射線是凸的，三分法找最小
      let lo = 0, hi = far; for (let i = 0; i < 24; i++) { const p = lo + (hi - lo) / 3, q = hi - (hi - lo) / 3, v = clear3(f, p), w = clear3(f, q); if (v < 0 || w < 0) return true; if (v < w) hi = q; else lo = p; }
    }
    return false;
  }
  /** 射線走 t 公尺的那一點，離它的外殼比 3 度的寬度多幾公尺 @param {Unit} f @param {number} t */
  function clear3(f, t) { const { a, d, p } = LINE; for (let i = 0; i < 3; i++) p[i] = a[i] + d[i] * t; return toHull(p, f.body) - t * FRIEND_TAN; }
  /** @param {Unit} u @param {string} n */
  function gap(u, n) { let d = Infinity; for (const i of R.ids(n)) if (R.by(i).entered) d = Math.min(d, hullGap(u.body, R.by(i).body)); return d; }
  /** 夾擊：同一種重武器，兩側都有自己人的彈正往同一個目標去 @param {Shot} s */
  function pinch(s) { for (const o of S.live) if (o !== s && o.on && o.cls === s.cls && o.target === s.target && o.by !== s.by && !R.hostile(o.side) === !R.hostile(s.side) && Math.sign(o.rel.aspectDeg) !== Math.sign(s.rel.aspectDeg)) { const d = Math.abs(o.rel.aspectDeg - s.rel.aspectDeg); if (d > 60 && d < 300) { o.ext.pincer = true; s.ext.pincer = true; } } }

  // ════════ ⑦⑧ 命中與傷害 ════════
  /** @param {import('./conditions.js').Rec['k']} k @param {Unit | null} who @param {Partial<import('./conditions.js').Rec>} x @returns {import('./conditions.js').Rec} */
  function rec(k, who, x) { return { k, step: S.step, who, by: 0, credit: 0, mine: false, hand: false, rel: null, ext: null, weapon: '', cls: '', part: '', kind: '', state: '', result: '', target: 0, missM: Infinity, how: '', at: null, ...x }; }
  /** @param {import('./credit.js').Source} s */
  const from = s => ({ by: s.by, credit: s.credit, mine: s.mine, hand: s.hand, rel: s.rel && { ...s.rel }, ext: s.ext && { ...s.ext }, weapon: s.weapon, cls: s.cls });
  /** 這一步從誰旁邊飛過的，收齊了照 `before` 的先後記 */
  const grazed = /** @type {{ s: Shot, u: Unit }[]} */ ([]), near = (/** @type {Shot} */ s, /** @type {Unit} */ u) => { grazed.push({ s, u }); };
  /** 同一刻的兩枚彈誰先：照射的人在哪裡，不看編號；同一個人射的才看第幾枚 @param {Shot} a @param {Shot} b */
  function before(a, b) { const p = R.by(a.by).body.pos, q = R.by(b.by).body.pos; return p[0] - q[0] || p[2] - q[2] || p[1] - q[1] || a.id - b.id; }
  /** @param {Unit} u @param {import('./credit.js').Source} s */
  function press(u, s) { if (R.relation(u.side, s.side) !== 'enemy') return; pressed(u, s, S.step); rouse(S.squads[u.group], 'alert'); }
  /** 船、潛艦、固定的東西照分區的形狀判有沒有碰到；飛機、車、隊伍外框就算 @param {Unit} u */
  const bodyOf = u => (u.cls === 'ship' || u.cls === 'sub' || u.cls === 'fixed') && shaped(spec[u.unit].zones) ? spec[u.unit].zones : null;
  function flyShots() {
    touches.length = 0; const n = S.step; let out = false;
    for (const s of S.live) {
      if (s.born === n) continue;                                               // 剛射出的那一步不判
      const w = spec['#' + s.weapon]; s.prev[0] = s.pos[0]; s.prev[1] = s.pos[1]; s.prev[2] = s.pos[2];
      parts.weapons[s.cls].step(w, lent.lend(s), track(s, w), world); lent.back(s); s.run += dist(s.prev, s.pos); if (isBait(w)) { if (n >= s.dies || s.pos[1] <= Math.max(0, world.height(s.pos[0], s.pos[2]))) { s.on = false; out = true; } continue; }
      const prox = proxOf(w); let t = mag.touch(s, S.units, world, near, ray, bodyOf); if (prox > 0 && !t?.unit && n - s.born >= (w.fuzeSpec.armSec ?? 0) * SEC) { const b = brush(s, prox, S.units); if (b && b.tau < (t?.tau ?? 2)) t = { shot: s, unit: 0, tau: b.tau, local: [0, 0, 0], normal: [0, 1, 0], at: b.at, into: 'time' }; } if (t) { touches.push(t); s.on = false; } else if (n >= s.dies) { touches.push({ shot: s, unit: 0, tau: 1, local: [0, 0, 0], normal: [0, 1, 0], at: [...s.pos], into: 'time' }); s.on = false; }
    }
    parry.find(touches, n);
    if (grazed.length) { if (grazed.length > 1) grazed.sort((a, b) => before(a.s, b.s)); for (const { s, u } of grazed) { J.feed(rec('near', u, from(s))); press(u, s); } grazed.length = 0; }
    if (n % 30 === 0) chase();
    if (!touches.length) { if (out) mag.sweepUp(); return; } touches.sort((a, b) => a.tau - b.tau || before(a.shot, b.shot)); for (const t of touches) land(t);
    mag.sweepUp();
  }
  /** 水裡的魚雷逼的是它正往哪一艘去的那一艘，不只是瞄準的那一艘。好幾枚一起來，算最快到的那一枚，不看誰先射、編號幾號 */
  function chase() {
    const fish = S.live.filter(s => s.on && s.cls === 'torpedo' && s.born !== S.step); if (!fish.length) return;
    for (const u of S.units) if (slotOf(u.cls) === 'ship' && R.able(u)) {
      const l = fish.filter(s => flat(s.pos, u.body.pos) < TORPEDO.fromM && passBy(s, u) < TORPEDO.passM); if (l.length > 1) l.sort((a, b) => passIn(b, u) - passIn(a, u) || b.pos[0] - a.pos[0] || b.pos[2] - a.pos[2] || before(a, b)); for (const s of l) press(u, s);
    }
  }
  /** 打飛著的彈：被打掉的不傷人，算打它的人的 */
  const parry = openParry({ live: () => S.live, hostile: (a, b) => R.relation(a, b) === 'enemy', down(m, s, tau, at) {
    const w = spec['#' + m.weapon], impact = { at: [...at], vel: [...m.vel], normal: [0, 1, 0], chargeKg: w.chargeKg ?? 0, weapon: m.cls, result: 'burst', medium: 'air', mat: 'none', depthM: 0, radiusM: 0, massKg: w.massKg ?? 0 }, hand = (/** @type {Shot} */ x) => x.hand ? { hand: true } : {};
    emit('intercepted', { shot: m.id }, { who: s.by, by: s.by, credit: s.credit, weapon: s.weapon, cause: s.cls, tau, ...hand(s) }, s.mine);
    emit('miss', { distM: Number.isFinite(m.near) ? m.near : -1, why: 'intercepted' }, { who: m.by, by: m.by, weapon: m.weapon, shot: m.id, credit: m.credit, cause: m.cls, tau, ...hand(m), release: { ...m.rel }, ...(m.target ? { target: m.target } : {}), class: m.mine ? 'score' : 'show', impact }, m.mine);
    J.feed(rec('miss', m.target ? R.by(m.target) : null, { ...from(m), missM: m.near, at: [...at] }));
  } });
  /** @param {import('./shots.js').Touch} t */
  function land(t) {
    if (t.shot.hp !== null) { if (t.shot.hp <= 0) return; t.shot.hp = null; }         // 這一步更早就被打掉的不算；已經炸了的不能再被打掉
    const s = t.shot, w = spec['#' + s.weapon], u = t.unit ? R.by(t.unit) : null, r = lent.lend(s), d = parts.weapons[s.cls].onHit(w, r, { ...t, shot: r }, u, R.by(s.by).dice);
    const v = Math.hypot(...s.vel) || 1, dir = s.vel.map(x => x / v), normal = u ? turn(u.body.rot, t.normal[0], t.normal[1], t.normal[2], [0, 0, 0]) : t.normal;
    const dmg = { step: S.step, tau: t.tau, target: t.unit, at: t.at, dir, normal, local: t.local, localDir: u ? unturn(u.body.rot, dir[0], dir[1], dir[2], [0, 0, 0]) : dir, localNormal: t.normal, kind: 'blast', power: 0, radiusM: 0, penMm: null, holeM2: 0, igniteP: 0, chargeKg: w.chargeKg ?? 0, massKg: w.massKg ?? 0, fuelKg: 0, by: s.by, side: s.side, weapon: s.weapon, shot: s.id, cause: s.cls, credit: s.credit, ...(s.hand ? { hand: true } : {}), release: { ...s.rel }, ...d }; times(dmg, s.rounds);
    if (t.prey || dmg.radiusM > 0) { if (d.dud) { if (t.prey) return; } else if (dmg.radiusM > 0) parry.burst(s, t.at, t.tau, dmg.power, dmg.radiusM); else parry.hit(t, dmg.power); } if (t.prey && !(dmg.radiusM > 0)) return;
    const deep = t.at[1] < -0.5, medium = u ? (deep ? 'under' : 'skin') : t.into === 'sea' ? 'surface' : t.into === 'ground' ? 'ground' : deep ? 'under' : 'air', mat = u ? 'steel' : t.into === 'sea' || deep ? 'water' : t.into === 'ground' ? 'soil' : 'none';
    const ids2 = { who: s.by, by: s.by, weapon: s.weapon, shot: s.id, credit: s.credit, cause: dmg.cause, tau: t.tau, ...(s.hand ? { hand: true } : {}), release: dmg.release };
    const impact = (/** @type {string} */ result, /** @type {any} */ m = medium) => ({ at: t.at, vel: [...s.vel], normal, chargeKg: result === 'dud' ? 0 : dmg.chargeKg, weapon: s.cls === 'store' ? 'bomb' : s.cls, result, medium: m, mat, depthM: Math.max(0, -t.at[1]), radiusM: dmg.radiusM, massKg: dmg.massKg });
    let hurt = false; if (dmg.chargeKg > 0 && !d.dud) bang(t.at); if (u) strike(u, s, dmg, d.dud ? 'dud' : null, ids2, impact);
    if (dmg.radiusM > 0 && !d.dud) around(S.units, t.at, dmg.radiusM, t.unit, x => { if (x.id !== s.by) hurt = strike(x, s, { ...dmg, ...(dmg.kind === 'pierce' ? { kind: 'blast', penMm: null } : {}), ...facing(x, t.at), target: x.id }, 'near-miss', ids2, impact) || hurt; });   // 沒打中的只挨爆炸，不算打穿
    if (!u && !(hurt && t.into === 'time' && proxOf(w) > 0)) {   // 近炸傷到人的不算落空
      const missM = s.near; if (t.into === 'ground' && dmg.chargeKg > 0) add(S.world, 'marks', { kind: 'crater', at: [...t.at], radiusM: Math.cbrt(dmg.chargeKg) * 0.8, depthM: Math.cbrt(dmg.chargeKg) * 0.25 }, Wd.marksMax ?? L.slots.world.marks, mine()?.body.pos ?? null);
      emit('miss', { distM: Number.isFinite(missM) ? missM : -1, why: d.dud ? 'dud' : s.bait ? 'decoyed' : s.lost && w.guidance ? 'lost-lock' : t.into === 'time' ? 'out-of-range' : 'wide' }, { ...ids2, ...(s.target ? { target: s.target } : {}), class: s.mine ? 'score' : 'show', impact: impact(d.dud ? 'dud' : 'burst') }, s.mine);
      J.feed(rec('miss', s.target ? R.by(s.target) : null, { ...from(s), missM, at: t.at })); if (s.target && missM < 300 && s.cls !== 'torpedo') press(R.by(s.target), s);
    }
  }
  /** 被波及的：爆點換成它自己的座標，方向朝它中心，迎著爆點的那一面 @param {Unit} u @param {readonly number[]} at */
  function facing(u, at) {
    const b = u.body, local = unturn(b.rot, at[0] - b.pos[0], at[1] - b.pos[1], at[2] - b.pos[2], [0, 0, 0]), l = Math.hypot(local[0], local[1], local[2]) || 1, localNormal = local.map(x => x / l), localDir = localNormal.map(x => -x);
    return { local, localDir, localNormal, dir: turn(b.rot, localDir[0], localDir[1], localDir[2], [0, 0, 0]), normal: turn(b.rot, localNormal[0], localNormal[1], localNormal[2], [0, 0, 0]) };
  }
  /** 傷害的唯一入口：彈、波及、誘爆、時間表的爆炸都走這裡 @param {Unit} u @param {import('./credit.js').Source} s @param {any} dmg @param {'dud' | 'near-miss' | null} as @param {any} who @param {(result: string, m?: any) => any} impact @param {import('./credit.js').Source} [owe] 功勞算誰的，和打中的不是同一個時才給 */
  function strike(u, s, dmg, as, who, impact, owe = s) {
    const own = u.id === s.by, friend = !own && R.relation(s.side, u.side) !== 'enemy', off = friend && setup.rules.friendlyFire === 'off';
    if (off) { dmg.power = 0; dmg.holeM2 = 0; dmg.igniteP = 0; dmg.cause = 'friendly-off'; }
    const r = as === 'dud' ? { result: 'dud', killed: false, cause: 'dud', zones: [] } : act[u.id - 1].hurt(u.mind, dmg, world), result = as ?? r.result, zone = r.zones[0]?.zone ?? '', kind = (spec[u.unit].zones ?? []).find((/** @type {any} */ z) => z.zone === zone)?.kind ?? '';
    // 沒爆、打不穿、彈開的不搶功勞，但一樣嚇得到人
    if (!off) { if (!NOTHING.has(r.result) && (dmg.power > 0 || dmg.holeM2 > 0 || dmg.igniteP > 0)) { wound(u, mark(owe, S.step, r.cause || dmg.cause), R.relation(owe.side, u.side) === 'enemy'); if (dmg.kind === 'ram') u.ram = u.last; } press(u, s); } act[u.id - 1].pose(u.mind, u.body);
    const more = { ...who, target: u.id, cause: off ? 'friendly-off' : r.cause || dmg.cause };
    emit('hit', { ...(zone ? { zone } : {}), damage: dmg.power, ...(dmg.shot && s.target && s.target !== u.id && proxOf(spec['#' + s.weapon]) > 0 ? { meant: s.target } : {}) }, { ...more, impact: impact(result) }, s.mine);
    if (friend && !off) { emit('friendly-hit', { damage: dmg.power }, owe === s ? more : { who: s.by, target: u.id, by: s.by, credit: s.credit, cause: more.cause, ...(s.hand ? { hand: true } : {}) }); J.feed(rec('friendly', u, from(s))); }
    if (!off && s.by !== u.id) J.feed(rec('hit', u, { ...from(s), result, missM: as === 'near-miss' ? Math.max(0.01, s.near) : 0, part: zone, kind, how: more.cause, at: dmg.at }));
    if (s.mine && dmg.shot && result !== 'dud' && !friend) S.pass.hits++;
    if (u.side === R.playerSide && !friend) contact(); urgent.on = true; return !off && !NOTHING.has(r.result);
  }
  /** 時間表的效果與爆炸：沒有人打的，照樣會傷人 @param {any} a */
  function boom(a) {
    const p = spot(a.at, Wd)?.at ?? (typeof a.at === 'string' ? R.by(R.ids(a.at)[0])?.body.pos : null) ?? S.bounds.at, r = a.radiusM ?? Math.cbrt(a.chargeKg ?? 0) * 3, at = [...p];
    emit('blast', { source: 'timeline' }, { cause: 'timeline', impact: { ...(a.fx ? { fx: a.fx } : {}), at, vel: [0, 0, 0], normal: [0, 1, 0], chargeKg: a.chargeKg ?? 0, weapon: 'cook-off', result: 'burst', medium: 'surface', mat: 'none', depthM: 0, radiusM: r } });
    if (a.power) wave(0, { by: 0, side: '', credit: 0, mine: false, hand: false, rel: null, ext: null, weapon: '', cls: 'blast', target: 0, near: Infinity }, at, { power: a.power, radiusM: r, chargeKg: a.chargeKg ?? 0, cause: 'timeline' });
  }

  /** 不是彈的爆炸波及四周：誘爆算點火的人，時間表的沒有人打（`by` 寫它自己） @param {number} skip @param {import('./credit.js').Source} src @param {number[]} at @param {{ power: number, radiusM: number, chargeKg?: number, igniteP?: number, holeM2?: number, cause: string }} x */
  function wave(skip, src, at, x) {
    bang(at); around(S.units, at, x.radiusM, skip, u => {
      const s = src.by ? src : { ...src, by: u.id, side: u.side }, dmg = { step: S.step, tau: 0, target: u.id, at, ...facing(u, at), kind: 'blast', power: x.power, radiusM: x.radiusM, penMm: null, holeM2: x.holeM2 ?? 0, igniteP: x.igniteP ?? 0, chargeKg: x.chargeKg ?? 0, massKg: 0, fuelKg: 0, by: s.by, side: s.side, weapon: s.weapon, shot: 0, cause: x.cause, credit: s.credit, release: s.rel };
      if (skip && dmg.igniteP > 0) { u.lick.step = S.step; u.lick.from = skip; }
      strike(u, s, dmg, 'near-miss', { who: s.by, by: s.by, cause: x.cause, ...(s.weapon ? { weapon: s.weapon } : {}), ...(s.credit ? { credit: s.credit } : {}), ...(s.hand ? { hand: true } : {}), ...(s.rel ? { release: s.rel } : {}) },
        (result, m = u.body.pos[1] < -0.5 ? 'under' : 'skin') => ({ at, vel: [0, 0, 0], normal: dmg.normal, chargeKg: 0, weapon: 'cook-off', result, medium: m, mat: 'steel', depthM: Math.max(0, -at[1]), radiusM: 0 }));
    });
  }
  /**
   * 行為模組這一步報的事，一次做完：①全部收齊，撞擊與燒起來的功勞照事發以前的樣子算好 ②撞擊一起扣傷害 ③發事件 ④爆炸一起波及旁邊的。輪到誰比對以前就做完，結果不跟著單位的先後變。
   * 比對誰沒了以前做，兩邊同一步一起沒了的，也都知道是撞沒的。挨這一下才推的事（被撞到才爆的），下一步再報
   */
  function settle() {
    /** @type {{ u: Unit, to: Unit, e: import('./parts.js').News, owe: import('./credit.js').Source | null }[]} */ const hits = [];
    /** @type {{ u: Unit, e: import('./parts.js').News, l: import('./credit.js').Blame | null }[]} */ const said = [];
    for (const u of S.units) if (u.body.news.length && u.entered && u.left === null) for (const e of u.body.news.splice(0)) {
      if (e.kind !== 'ram') { const l = BURN.has(e.kind) ? newsBlame(u, S.step, e.kind, e.zone) : null; if (l && e.kind === 'chain') u.lit[e.data.to] ??= l; said.push({ u, e, l }); continue; }
      const to = R.by(e.data?.target); if (to && to !== u && R.here(to) && e.hurt) hits.push({ u, to, e, owe: R.relation(u.side, to.side) === 'enemy' ? null : pushed(u, to, S.step, i => R.by(i).side) });
    }
    // 同一步挨好幾下，最重的排最後，算它的
    if (hits.length > 1) hits.sort(lighter); for (const x of hits) bump(x.u, x.to, x.e, x.owe);
    if (!said.length) return; for (const x of said) report(x.u, x.e, x.l ??= newsBlame(x.u, S.step, x.e.kind, x.e.zone));
    const booms = said.filter(x => x.e.hurt); if (booms.length > 1) booms.sort(lighter);
    for (const { u, e, l } of booms) if (l) wave(u.id, again(l, l.credit ? R.by(l.credit).side : u.side), [...(e.at ?? u.body.pos)], { .../** @type {NonNullable<import('./parts.js').News['hurt']>} */ (e.hurt), chargeKg: e.chargeKg ?? 0, cause: 'cook-off' });
  }
  /** 輕的在前；一樣重的照位置，不看編號 @param {{ u: Unit, e: import('./parts.js').News }} a @param {{ u: Unit, e: import('./parts.js').News }} b */
  const lighter = (a, b) => weigh(a.e) - weigh(b.e) || a.u.body.pos[0] - b.u.body.pos[0] || a.u.body.pos[2] - b.u.body.pos[2];
  /** 撞得多重 @param {import('./parts.js').News} e */
  const weigh = e => (e.hurt?.power ?? 0) + (e.hurt?.holeM2 ?? 0);
  /** 撞上去：和彈走同一條路。打中的是撞的那一個；功勞已經定好，敵我對撞、沒有別人有份的算撞的那一個 @param {Unit} u @param {Unit} to @param {import('./parts.js').News} e @param {import('./credit.js').Source | null} by */
  function bump(u, to, e, by) {
    const h = /** @type {NonNullable<import('./parts.js').News['hurt']>} */ (e.hurt), on = S.me.seated && u.id === S.me.unit, at = [...(e.at ?? u.body.pos)], f = facing(to, at);
    const s = { by: u.id, side: u.side, credit: u.id, mine: on, hand: on && !S.me.auto.helm, rel: null, ext: null, weapon: '', cls: 'ram', target: to.id, near: Infinity }, owe = by ?? s;
    const dmg = { step: S.step, tau: 0, target: to.id, at, ...f, kind: 'ram', power: h.power, radiusM: 0, penMm: null, holeM2: h.holeM2 ?? 0, igniteP: h.igniteP ?? 0, chargeKg: 0, massKg: e.massKg ?? 0, fuelKg: 0, by: u.id, side: u.side, weapon: '', shot: 0, cause: 'ram', credit: owe.credit, ...(owe.hand ? { hand: true } : {}), release: null };
    strike(to, s, dmg, null, { who: u.id, by: u.id, credit: owe.credit, ...(owe.weapon ? { weapon: owe.weapon } : {}), ...(owe.hand ? { hand: true } : {}) }, (result, m = at[1] < -0.5 ? 'under' : 'skin') => ({ at, vel: [...u.body.vel], normal: f.normal, chargeKg: 0, weapon: 'ram', result, medium: m, mat: 'steel', depthM: Math.max(0, -at[1]), radiusM: 0, massKg: dmg.massKg }), owe);
  }
  /** 行為模組報的事 → 事件，補上功勞 @param {Unit} u @param {import('./parts.js').News} e @param {import('./credit.js').Blame} l */
  function report(u, e, l) { if (e.kind === 'ram') return;
    const at = [...(e.at ?? u.body.pos)], seen = ['blast', 'crash', 'collapse'].includes(e.kind);
    emit(e.kind, e.kind === 'blast' ? { source: 'cookoff', ...e.data } : e.data ?? {}, { ...tagOf(u, l), ...(seen ? { impact: { at, vel: [...u.body.vel], normal: [0, 1, 0], chargeKg: e.chargeKg ?? 0, massKg: e.massKg ?? 0, weapon: e.kind === 'blast' ? 'cook-off' : 'ram', result: 'burst', medium: e.medium ?? (e.kind === 'blast' ? 'inside' : e.data?.into === 'sea' ? 'surface' : 'ground'), mat: e.kind === 'crash' && e.data?.into === 'sea' ? 'water' : 'steel', depthM: Math.max(0, -at[1]), radiusM: e.hurt?.radiusM ?? 0 } } : {}) }, l.mine);
  }

  // ════════ 前後比對：狀態變了才發事件 ════════
  /** 有沒有東西變了；大多數的步沒有，先擋掉，下面就不必每步新建物件 @param {Unit} u */
  function moved(u) {
    const b = u.body, w = u.was; if (w.life !== b.life || w.rest !== b.rest || w.sink !== b.sinkClass || w.also !== b.also.length || w.power !== b.power) { w.power = b.power; return true; }
    for (const z in b.zones) if (w.zones[z] !== b.zones[z].state || (w.fires[z] ?? 0) !== b.zones[z].fire) return true;
    return u.cls === 'squad' && !u.cleared && b.hull < 0.3;
  }
  /** @param {Unit} u */
  function compare(u) {
    if (!moved(u)) return;
    const b = u.body, w = u.was, n = S.step;
    for (const z in b.zones) {
      const s = b.zones[z].state, f = b.zones[z].fire;
      if (w.zones[z] !== s) { const better = s === 'ok' || (s === 'suppressed' && w.zones[z] === 'destroyed'), l = better ? { ...mark({ by: u.id, side: u.side, credit: 0, mine: false, hand: false, rel: null, ext: null, weapon: '', cls: '', target: 0, near: 0 }, n, u.script === n ? 'timeline' : 'recovered') } : zoneBlame(u, n, z), kind = kindOf(u, z); w.zones[z] = s; emit('zone', { zone: z, state: s }, tagOf(u, l)); if (!better) { J.feed(rec('zone', u, { ...l, step: n, part: z, kind, state: s })); if (s === 'destroyed') { if (isMount(u, kind)) combo(u, l); if (kind === 'flightdeck') u.deckBy = l; } } urgent.on = true; }
      const g = w.fires[z] ?? 0; if (g !== f) { if (g === 0 && f > 0) { u.lit[z] ??= zoneBlame(u, n, z); emit('ignite', { zone: z, fire: f, from: u.lick.from && n - u.lick.step <= 1 ? u.lick.from : null }, tagOf(u, u.lit[z])); } else if (Math.abs(f - g) < 0.1 && f > 0) continue; else emit('fire-level', { zone: z, fire: f }, { who: u.id }); if (f === 0) delete u.lit[z]; w.fires[z] = f; }
    }
    if (w.life !== b.life || w.rest !== b.rest) {
      const was = w.life, l = lifeBlame(u, n), tag = tagOf(u, l), who = { ...l, step: n }; if (b.life === 'doomed' || DOWN.has(b.life)) u.doom ??= l; else if (was === 'doomed') u.doom = null; w.life = b.life; const rest = w.rest; w.rest = b.rest; emit('life', { life: b.life, rest: b.rest, ...(b.manner ? { manner: b.manner } : {}), ...(b.life === 'doomed' && b.why ? { why: { ...b.why } } : {}) }, tag); urgent.on = true;
      if (b.life === 'doomed' || (was !== 'doomed' && DOWN.has(b.life) && !DOWN.has(was))) J.feed(rec('doomed', u, who));
      if (DOWN.has(b.life) && !DOWN.has(was)) { if (l.mine) S.key.push(S.ids.event - 1); J.feed(rec('kill', u, { ...who, at: b.pos })); clear(u, who); lose(u); }
      if (b.rest && b.rest !== rest && b.rest !== 'drifting') { if (slotOf(u.cls) === 'ship') { const old = S.world.wrecks.findIndex((/** @type {any} */ w) => w.unit === u.id); if (old >= 0) S.world.wrecks.splice(old, 1); /* 先擱淺再沉的，只留最後那一筆 */ add(S.world, 'wrecks', { unit: u.id, type: u.unit, name: u.name, at: [...b.pos], rot: [...b.rot], hdg: b.hdg, box: { lo: [...b.box.lo], hi: [...b.box.hi] }, rest: b.rest }, L.slots.world.wrecks); } }
    }
    if (w.sink !== b.sinkClass || w.also !== b.also.length) { w.sink = b.sinkClass; w.also = b.also.length; if (b.sinkClass) { const l = lifeBlame(u, n); emit('sink-verdict', { sinkClass: b.sinkClass, also: [...b.also] }, tagOf(u, l)); J.feed(rec('verdict', u, { ...l, step: n })); urgent.on = true; } }
    if (!u.deckOut && noFly(u)) { const who = { ...lifeBlame(u, n), step: n }; u.deckOut = true; u.deckBy ??= who; J.feed(rec('deck', u, who)); urgent.on = true; }
    if (!u.cleared && !DOWN.has(b.life)) {
      const who = { ...lifeBlame(u, n), step: n };
      if (beaten(u)) clear(u, who);
    }
  }
  /** 有飛行甲板、現在放不出飛機：甲板全壞、停電、歪太多、正在沉或沉了 @param {Unit} u */
  function noFly(u) { return hasDeck(u, spec) && (DOWN.has(u.body.life) || deckShut(u, spec)); }
  /** 還浮著可是打不了了：船沒動力又沒砲（沒甲板），步兵剩不到三成 @param {Unit} u */
  function beaten(u) { return u.cls === 'squad' ? u.body.hull < 0.3 : slotOf(u.cls) === 'ship' && (!u.body.power || outOf(u, ['engine', 'power'], spec)) && (outOf(u, ['flightdeck'], spec) || outOf(u, ['turret', 'gun'], spec) || !(spec[u.unit].zones ?? []).some((/** @type {any} */ z) => ['turret', 'gun', 'flightdeck'].includes(z.kind))); }
  /** @param {Unit} u @param {string} z */
  function kindOf(u, z) { return (spec[u.unit].zones ?? []).find((/** @type {any} */ x) => x.zone === z)?.kind ?? ''; }
  /** 清掉：全遊戲只有這裡算 @param {Unit} u @param {any} who */
  function clear(u, who) { if (u.cleared) return; u.cleared = true; J.feed(rec('clear', u, who)); urgent.on = true; combo(u, who); }
  /** 還在船上就清掉的：跟著沉的、放不出來的。不加連殺 @param {Unit} u @param {any} l */
  function swept(u, l) { if (u.cleared) return; u.cleared = true; J.feed(rec('clear', u, { ...l, step: S.step, hand: false })); urgent.on = true; }
  /** 連殺：玩家親手扣的扳機打掉的才算；船上的一座砲塔、一處機砲也算一個。友軍、自動砲手打掉的不算，也不會中斷 @param {Unit} u @param {any} who */
  function combo(u, who) { if (!who.hand || !R.hostile(u.side)) return; const c = S.combo, win = (setup.rampage?.comboSec ?? 10) * SEC; c.n = c.at >= 0 && S.step - c.at <= win ? c.n + 1 : 1; c.at = S.step; }
  /** 掉頭逃了：飛出邊界、丟彈、回到船上都是 @param {Unit} u @param {any} [p] 誰逼的 */
  function fled(u, p = u.press) { const who = p ? { by: p.by, credit: p.credit, mine: p.mine, hand: p.hand, weapon: p.weapon, cls: p.cls } : {}; J.feed(rec('flee', u, who)); clear(u, who); }
  /**
   * 離場：飛（開）出戰場，人和飛機都還在。玩家那架：已經是電腦在開的（按了離開、在等結果）不算玩家沒了；還坐著的，這條鏈後面還有步（段、航程、選擇）就和按「離開」一樣；這一段就是最後一步的（含只有一段的）算玩家沒了
   * @param {Unit} u @param {'withdraw' | 'out-of-bounds'} why2
   */
  function gone(u, why2) {
    u.left = 'withdrawn'; u.outWhy = why2; emit('leave', { why: why2 }, { who: u.id, ...pressTag(u, S.step) }); fled(u); if (u.id === S.me.unit && stopped()) return;
    if (u.id === S.me.unit && goal?.ahead && goal.ahead !== 'none') { if (S.me.lost < 0) { S.me.key ??= 'leave'; urgent.on = true; } } else lose(u);
  }
  /** 玩家那一架沒了（離開座位以後也算）。中間段已經到了自己的收場、只在等東西落地的，不算 @param {Unit} u @param {boolean} [sure] */
  function lose(u, sure) {
    const me = S.me; if (u.id !== me.unit || me.lost >= 0 || !setup.player) return; if (goal?.mid && S.end.due && !sure) return rise(); const o = base?.onPlayerLost ?? { do: 'end' }, takes = o.do === 'ai-takeover' || o.do === 'watch', left = o.do === 'next-unit' && o.lives != null ? Math.max(0, (setup.chainState?.livesLeft ?? o.lives) - 1) : null;
    me.lost = S.step; urgent.on = true; me.kind = lostAs(o, left, goal?.ahead); me.needs = false;
    emit('player-lost', { next: takes ? o.do : me.kind === 'trip' && goal.ahead === 'segs' ? 'next-unit' : 'end', afterSteps: takes ? 0 : LOST, livesLeft: left }, { who: u.id, ...(u.left ? { by: u.id, cause: u.outWhy } : (l => ({ by: l.by, cause: l.how, ...(l.credit ? { credit: l.credit } : {}) }))(lifeBlame(u, S.step))) }); rise();
  }

  // ════════ ⑨ 世界、邊界、紀錄 ════════
  function center() { const f = Wd.bounds?.follow; if (!f) return; let x = 0, z = 0, n = 0; for (const i of R.ids(f)) { const u = R.by(i); if (R.able(u)) { x += u.body.pos[0]; z += u.body.pos[2]; n++; } } if (n) { S.bounds.at[0] = x / n; S.bounds.at[2] = z / n; } }
  const rim = (Wd.radiusKm ?? 40) * 1000, warnAt = (Wd.bounds?.warnKm ?? (rim < 30000 ? rim * 0.0008 : 25)) * 1000, backAt = (Wd.bounds?.returnKm ?? (rim < 30000 ? rim * 0.0009 : 30)) * 1000;
  function bounds() {
    center(); for (const u of S.units) {
      if (!R.able(u) || u.presence !== 'full') continue; const d = flat(u.body.pos, S.bounds.at), lv = d >= rim ? 3 : d >= backAt ? 2 : d >= warnAt ? 1 : 0, me = u.id === S.me.unit && !stopped();
      if (me && lv !== S.bounds.level) { if (lv > S.bounds.level) emit('bounds-warn', { level: lv === 3 ? 'leave' : lv === 2 ? 'return' : 'warn' }, { who: u.id }); S.bounds.level = lv; S.bounds.since = lv === 3 ? S.step : -1; }
      u.warned = lv; if (lv === 3 && (!me || S.step - S.bounds.since >= EDGE)) gone(u, S.squads[u.group].goal.away ? 'withdraw' : 'out-of-bounds');
    }
  }
  function history() {
    for (const u of S.units) {
      if (!R.able(u)) continue; const b = u.body; u.histAlt.copyWithin(1, 0); u.histDive.copyWithin(1, 0); u.histHdg.copyWithin(1, 0); u.histAlt[0] = b.pos[1]; u.histHdg[0] = b.hdg; u.histDive[0] = Math.atan2(-b.vel[1], Math.hypot(b.vel[0], b.vel[2])) * 180 / Math.PI;
      const p = u.press; if (p && S.step - p.step > 1800) u.press = null; else if (p && slotOf(u.cls) === 'ship' && S.step - p.step <= 600 && S.step - u.turnedAt > 1800) { const deg = wrap(u.histHdg[0] - u.histHdg[19]) * 180 / Math.PI; if (Math.abs(deg) >= 30) { u.turnedAt = S.step; const t = S.squads[u.group].goal.target; emit('forced-turn', { deg, ...(t ? { attacking: t } : {}) }, { who: u.id, ...pressTag(u, S.step) }); J.feed(rec('turn', u, { target: t, by: p.by, credit: p.credit, mine: p.mine, hand: p.hand, weapon: p.weapon })); urgent.on = true; } }
    }
  }
  /** 一趟：進到任何一艘敵艦近處開始；離這一趟打過的每一艘與主要目標都夠遠才結束 */
  function passes() {
    const u = mine(), P = S.pass; if (!u || !R.able(u)) return;
    if (!P.on) { for (const e of S.units) if (R.hostile(e.side) && slotOf(e.cls) !== 'air' && R.able(e) && flat(e.body.pos, u.body.pos) < passRule.inM + e.body.reach && hullGap(e.body, u.body) <= passRule.inM) { P.on = true; break; } return; }
    for (const i of P.shot) if (hullGap(R.by(i).body, u.body) <= passRule.outM) return; for (const i of R.ids(mainName)) { const e = R.by(i); if (R.able(e) && slotOf(e.cls) !== 'air' && hullGap(e.body, u.body) <= passRule.outM) return; }
    emit('pass', { n: P.n, hits: P.hits }, { who: u.id }); P.n++; P.on = false; P.hits = 0; P.shot.length = 0;
  }
  /** 重武器全空、沒有彈在飛：發一次；補滿可以再發 */
  function dry() {
    const u = mine(); if (!u || !S.me.seated) return; let had = false, left = false; for (const w in u.carried) if (heavy(spec['#' + w]?.class ?? 'gun') && u.carried[w] > 0) { had = true; if (u.body.ammo[w] > 0) left = true; }
    if (!had || left) { S.dry = false; return; } if (S.dry || mag.mine() || Object.keys(S.me.refill).length) return; S.dry = true;
    const o = [base?.onDry ?? { do: 'other-weapon' }].flat().find((/** @type {any} */ d) => !d.when || when(d.when)); emit('dry', { do: o?.do ?? 'other-weapon' }, { who: u.id });
  }

  // ════════ ⑪ 判 ════════
  function tellConditions() {
    /** @type {[string, any][]} */ const l = goal.mid ? [] : [['win', goal.win], ...(goal.lose ? /** @type {any} */ ([['lose', goal.lose]]) : []), ...goal.stars.map((/** @type {any} */ s, /** @type {number} */ i) => ['star.' + (i + 1), s])];
    for (const [id, c] of l) { if (c.win) continue; const ok = holds(c, seen, S.end.wonAt, since, goal.base); if (!!S.told[id] !== ok) { S.told[id] = ok; const r = measure(c); emit('condition', { id, have: r.have, need: r.need, ok }); } }
    for (const { which, c } of highs(base, mode)) { const r = measure(c.when), n = when(c.when) ? leaves(c.when).length === 1 ? Math.max(1, Math.floor(r.have)) : 1 : 0; while (S.high[which] < n) emit('signature', { id: c.id, which, n: ++S.high[which] }, S.me.unit ? { who: S.me.unit } : {}); }
  }
  /** 做到多少：一片葉子照它自己的；好幾片的數成立幾片。只給數字，不給成不成立：葉子不知道自己外面有沒有 `not`、星星有沒有封頂 @param {any} c @returns {{ have: number, need: number }} */
  function measure(c) { const l = leaves(c); if (l.length === 1 && !l[0].win) { const { have, need } = (A.has(l[0]) ? A : J).read(l[0]); return { have, need }; } return { have: l.filter(x => !x.win ? seen(x) : S.end.wonAt !== null).length, need: l.length }; }
  /** 玩家沒了那一刻，要做到的做到了沒 */
  function enough() { const o = base?.onPlayerLost; return o?.do === 'watch' || !o?.needs || when(o.needs); }
  /** 中間段到了自己的收場，而玩家那一艘已經受了致命傷：就算沉了，照玩家沒了那幾種辦 */
  function ownWound() {
    const u = mine(); if (!u || u.body.life !== 'doomed' || S.me.lost >= 0) return; lose(u, true);
    if (S.me.kind === 'end') S.end = { ...S.end, gone: true, out: true, why: 'lost', ended: null }; else if (S.me.kind === 'ai-takeover' && !(S.me.needs = enough())) S.end = { ...S.end, gone: true, cap: 1 };
  }
  /** 中間段收場那一刻：受了致命傷還沒沉的就算沉了，下一段不再算第二次 */
  function lastWord() {
    for (const u of S.units) {
      if (!u.entered || u.left !== null || u.body.life !== 'doomed') continue; const l = u.last, who = l ? { by: l.by, credit: l.credit, mine: l.mine, hand: l.hand, rel: l.rel, ext: l.ext, weapon: l.weapon, cls: l.cls, how: l.how } : {};
      u.body.life = 'dying'; J.feed(rec('kill', u, { ...who, at: u.body.pos })); clear(u, who);
    }
    J.poll(0);
  }
  function decide() {
    const before = S.end, n = nowIs(); if (S.me.lost === S.step || (S.me.kind && !before.gone)) n.needs = S.me.needs = enough();
    S.end = tick(before, goal, n, mode.afterWinSec ?? 0); if (goal.mid && !before.due && S.end.due) ownWound(); if (goal.mid && S.end.ended) lastWord(); const e = S.end;
    if (before.stopAt !== null && before.wonAt === null && e.wonAt !== null && !e.ended) goHome(true);
    // 按了離開，或開始等結果（贏了補完戰果、這一段自己的收場）：玩家的事做完了，換電腦開。當場就收的不必換；已經換過的，再按離開只是記下來
    if (!S.me.left && before.stopAt === null && (n.key === 'leave' || (e.stopAt !== null && !e.ended))) goHome(); if (n.key === 'leave') { S.me.left = true; if (goal.mid) S.me.key = null; } if (n.key === 'retry' && !e.ended) S.me.key = null;
    if (e.ask !== null && before.ask === null) emit('end-ask', { outcome: e.wonAt !== null ? 'win' : 'lose' });
    if (e.ended) { S.done.set = S.step; S.done.at = e.ended === 'lost' ? Math.max(S.step, S.me.lost + LOST) : S.step; S.done.got = settleOne(goal, e.ended, seen, { wonAt: e.wonAt, cap: e.cap, can: e.can, due: reached(e), since }); S.done.got.tally = A.tally(); S.done.got.stars = S.done.got.stars && S.done.got.stars.map((/** @type {any} */ s, /** @type {number} */ i) => ({ ...s, ...(goal.stars[i].win ? {} : measure(goal.stars[i])) })); }
  }
  // 玩法零件看的單位：這一步剛算完的，要看才更新
  const V = unitViews(S.units), look = { due: true, map: /** @type {any} */ (V.map) }, views = () => { if (look.due) { V.refresh(); look.due = false; if (parts.freeze) look.map = frozen(structuredClone(V.map)); } return look.map; };
  /** 給玩法零件的 */
  const ctx = {
    setup, clock: { stepSec: STEP, get step() { return S.step; }, rate: 1, alpha: 1 }, units: /** @type {any} */ (new Proxy(new Map(), { get(_t, k) { const m = views(), f = m[k]; return typeof f === 'function' ? f.bind(m) : f; } })), get player() { return S.me.unit || null; },
    distance: (/** @type {number} */ a, /** @type {number} */ b) => { const x = R.by(a), y = R.by(b); return x && y && R.here(x) && R.here(y) ? hullGap(x.body, y.body) : Infinity; },
    unitsOf: (/** @type {string} */ g) => { const q = R.squad(roleUnit(/** @type {any[]} */ (setup.roles), g) ?? g); return q ? q.members.filter(i => R.here(R.by(i))) : []; },
    signal: (/** @type {string} */ id, /** @type {any} */ data) => { if (JSON.stringify(data ?? null).length <= 2048) emit('mode-signal', { id, data }); else notes.push('訊號太大，丟掉：' + id); },
  };
  const notes = /** @type {string[]} */ ([]);

  /** 壓制的時間到了、搶修好了 @param {Unit} u @param {number} n */
  function recover(u, n) { const l = spec[u.unit].zones; if (l && u.entered && u.left === null && dueNow(l, u.body.zones, n)) { act[u.id - 1].pose(u.mind, u.body); mend(l, u.body.zones, n); } }

  // ════════ 一步 ════════
  /** @param {readonly any[]} inputs 這一步的輸入 @returns {boolean} 有沒有真的跑 */
  function step(inputs) {
    const n = S.step; if (S.done.at >= 0 && n > S.done.at) return false; urgent.on = false; edges.length = 0;
    for (const u of S.units) if (u.entered) { const b = u.body, p = b.prevPos, r = b.prevRot; p[0] = b.pos[0]; p[1] = b.pos[1]; p[2] = b.pos[2]; r[0] = b.rot[0]; r[1] = b.rot[1]; r[2] = b.rot[2]; r[3] = b.rot[3]; }
    for (const e of inputs) input(e);                                                                       // ①
    T.each(n); if (n % RATES.judge === 0) T.look(n); if (!truce()) admit(); H.each(n);                                            // ②
    for (const q of S.squads) if ((n + q.index) % RATES.judge === 0) steerSquad(q);                           // ③
    for (const u of S.units) if (u.entered && u.left === null && u.presence !== 'decor' && u.body.life !== 'gone') { drivePilot(u); act[u.id - 1].pose(u.mind, u.body); }   // ③④
    for (const u of S.units) { const F = act[u.id - 1].float; if (F && u.entered && u.left === null && (n + u.index) % RATES.float === 0) { F(u.mind, RATES.float, world); act[u.id - 1].pose(u.mind, u.body); } }   // ⑤
    for (let i = 0; i < S.units.length; i++) recover(S.units[i], n);
    for (const u of S.units) if (R.able(u) && u.presence !== 'decor' && u.ctl) shoot(u);                       // ⑥
    flyShots();                                                                                             // ⑦⑧
    settle();
    for (const u of S.units) if (u.entered && u.left === null) compare(u);
    if (n % RATES.areas === 0) drift(S.world, n, RATES.areas); if (n % RATES.bounds === 0) bounds(); if (n % RATES.history === 0) { history(); for (const q of S.squads) if (calm(q, n)) woke(q); }   // ⑨
    for (const w in S.me.refill) if (n >= S.me.refill[w]) { const u = mine(); if (u) { u.body.ammo[w] = u.carried[w]; stock(u); } delete S.me.refill[w]; }
    K.each(); if (parts.sense) sides.forEach(scan); keepTarget();                                          // ⑩
    if ((n + 1) % RATES.judge === 0) { J.poll(RATES.judge); passes(); dry(); }                                // ⑪
    if (goal && S.done.set < 0 && ((n + 1) % RATES.judge === 0 || urgent.on)) { decide(); tellConditions(); }
    if (S.done.at === n) finish();
    look.due = true; const list = log.now(); if (rules.onEvent) for (let i = 0; i < list.length; i++) rules.onEvent(ctx, S.mode, list[i]); if (rules.tick && n % RATES.rules === 0) rules.tick(ctx, S.mode);
    if (S.done.at === n) { try { S.done.got.mode = rules.end(ctx, S.mode) ?? null; } catch (e) { S.done.got.mode = null; notes.push('玩法零件的 end 丟例外：' + /** @type {Error} */ (e).message); } }
    log.seal(); look.due = true; S.step++;                                                                                   // ⑫
    return true;
  }
  /** 每一方看東西時要的，配好一次重複用 */
  const looks = sides.map((side, index) => ({ side, index, intel: S.intel[side], units: S.units, hostile: R.relation, spec, world, env: S.env, step: 0, rng: S.rng.sense, dice: () => roll(S.rng.sense), friendlyId: setup.rules.friendlyId, shots: S.live, unit: R.by, skill: skill(side), alertOf: (/** @type {Unit} */ u) => S.squads[u.group].alert }));
  /** @param {string} side @param {number} index */
  function scan(side, index) {
    const Q = S.intel[side], n = Q.next, x = looks[index], me = mine(), mineQ = me ? S.squads[me.group] : null; x.intel = Q; x.env = S.env; x.step = S.step; /** @type {any} */ (parts.sense).step(x);
    if (n === Q.next && (S.step + index) % RATES.sense) return;
    for (const c of Q.list) { const w = Q.who[c.id]; if (w.told === c.level) continue; const up = w.told === ''; w.told = c.level; if (!w.uid) continue; emit('contact', { level: c.level, to: side }, { target: w.uid }); if (side === R.playerSide && c.level !== 'unknown' && (up || c.level === 'suspect') && mineQ && I.foe(mineQ, c)) contact(); }
    for (const id in Q.who) if (!Q.list.some(c => c.id === Number(id))) { if (Q.who[id].uid) emit('contact-lost', { contact: Number(id), to: side }); delete Q.who[id]; }
    if (side === R.playerSide) for (const c of Q.list) if (c.threat && c.threat.etaSec <= 60) { contact(); break; }
    for (const q of S.squads) { if (q.side !== side) continue; let to = 0; for (const c of Q.list) if (Q.who[c.id].uid ? I.foe(q, c) : c.iff === 'enemy') to = Math.max(to, c.level !== 'unknown' && c.iff !== 'unknown' ? 2 : 1); if (to) rouse(q, to === 2 ? 'alert' : 'suspicious'); }
  }
  /** @param {import('./roster.js').Squad} q @param {'suspicious' | 'alert'} to */
  function rouse(q, to) { if (stir(q, to, S.step)) woke(q); }
  /** @param {import('./roster.js').Squad} q */
  function woke(q) { emit('alert', { level: /** @type {any} */ (q.alert) }, { who: q.members[0] }); }
  /** 聽得到的爆炸 @param {readonly number[]} at */
  function bang(at) { for (const q of S.squads) if (q.alert === 'unaware' && q.members.some(i => R.able(R.by(i)) && flat(R.by(i).body.pos, at) < HEAR_M)) rouse(q, 'suspicious'); }
  function finish() { emit('end', { outcome: S.done.got.outcome }); }
  if (!saved) S.mode = /** @type {any} */ (rules.start(ctx));

  return { S, R, H, I, act, spec, base, mode, world, J, T, log, notes, ctx, mag, seen, when, since, whySit, why, nowIs, measure, goal, closeWorld: () => closeWorld(S.world), step, emit, whyOrder: (/** @type {any} */ c) => whyOrder(c, R), stopped };
}
/** @typedef {ReturnType<typeof openSim>} Sim */
