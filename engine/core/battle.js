// 一場交戰：每一步照固定的順序把各塊接起來。狀態全部在 `S`（純資料，照抄就是存檔）；這裡沒有檔案層級的變數，同一頁兩場互不影響。
import { STEP, flat, hullGap, wrap } from './geom.js';
import { stream } from './rng.js';
import { eventLog } from './events.js';
import { unitViews, frozen } from './snapshot.js';
import { enlist, roster, roleUnit, slotOf } from './roster.js';
import { openWorld, closeWorld, add, setArea, dropArea, drift } from './world-state.js';
import { why as whyOrder, give, drive, spot } from './commands.js';
import { magazine, stamp, around, heavy, INFLIGHT } from './shots.js';
import { judge, out as outOf, PASS } from './conditions.js';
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
/** 坐進去以後幾步內從電腦的操縱漸變過來；放手幾步後把自動的部分交還；玩家沒了再演幾步；離開邊界前再給幾步 */
export const BLEND = 60, HANDBACK = 480, LOST = 180, EDGE = 600;
/** 收場的鍵：不看有沒有坐在座位上 */
const LEAVE = ['tmp.return', 'tmp.result'], CLOSING = [...LEAVE, 'tmp.retry', 'tmp.skip'];
/** 哪些動作屬於自動分工的哪一件 */
const PART = /** @type {[string, RegExp][]} */ ([['helm', /^(steer|turn\.|power\.|cruise|sprint|sail\.|depth\.|course\.)/], ['guns', /^(fire\.|drop\.|aim\.|ammo\.|guns\.|zone\.|assign\.|battery\.)/]]);
/** `auto` 收得到的分工。其他的是駕駛方式（座位檔的參數，`off` 是關掉），清單在行為模組的 `actions`；這兩種由電腦照分隊的命令開，其他的由行為模組的 `fromActions` 看 `auto` 自己開 */
const SHARE = ['guns', 'aa', 'formation'], BY_ORDER = ['route', 'helm'];
const DOWN = new Set(['dying', 'gone']);

/** 開場的狀態 @param {BattleSetup} setup @param {Parts} parts */
function fresh(setup, parts) {
  /** @typedef {{ list: any[], who: Record<number, { uid: number, eye: boolean, told: string }>, next: number }} Intel */
  const tables = /** @type {any} */ (setup.tables), N = enlist(setup, tables.units), env = structuredClone(/** @type {any} */ (setup.env)) ?? {};
  const role = playerRole(setup), mine = role ? N.squads.find(q => q.id === role)?.members[0] ?? 0 : 0;
  return {
    step: 0, ids: { event: 1, shot: 1, salvo: 1 }, units: N.units, squads: N.squads, live: /** @type {Shot[]} */ ([]), wait: /** @type {number[]} */ ([]),
    intel: /** @type {Record<string, Intel>} */ (Object.fromEntries(setup.sides.map((/** @type {any} */ s) => [s.id ?? s, { list: [], who: {}, next: 1 }]))),
    world: openWorld(setup.worldState), env, rng: { world: stream(setup.seed, 'world'), sense: stream(setup.seed, 'sense'), spawn: stream(setup.seed, 'spawn') },
    judge: { marks: /** @type {Record<string, number>} */ ({}), leaves: /** @type {any[]} */ ([]) }, told: /** @type {Record<string, boolean>} */ ({}), time: beginTime(), end: begin(/** @type {any} */ (setup.goal)),
    /** 收場定案的那一步與結果；`at`＝第幾步發 `end` */ done: { at: -1, set: -1, got: /** @type {any} */ (null) },
    me: { unit: mine, seated: false, seat: '', preset: '', assists: /** @type {string[]} */ ([]), feel: 'arcade', since: 0, held: /** @type {Record<string, any>} */ ({}), auto: /** @type {Record<string, boolean>} */ ({}), /** 駕駛方式：`auto:level` 的 `level`；沒開是空的 */ pilot: '', hold: /** @type {Record<string, number>} */ ({}),
      target: /** @type {{ unit: number, zone?: string } | null} */ (null), key: /** @type {'leave' | 'now' | 'retry' | null} */ (null), left: false, fast: false, lost: -1, kind: /** @type {'end' | 'ai-takeover' | 'trip' | null} */ (null), needs: true, refill: /** @type {Record<string, number>} */ ({}) },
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
  /** 整條鏈的任務連前面的段一起看；其他的只看這一段 */
  const seen = (/** @type {any} */ c) => A.has(c) ? A.seen(c) : J.seen(c), when = (/** @type {any} */ c) => holds(c, seen), passRule = { ...PASS, ...mode.passRule, ...base?.passRule };
  /** 這一段自己寫的時間保底，最晚的那一個 */
  const segSec = (() => { let m = -1; for (const c of [setup.endWhen, ...setup.events.filter((/** @type {any} */ e) => [e.do].flat().some((/** @type {any} */ a) => a.end)).map((/** @type {any} */ e) => e.when)]) for (const x of leaves(c)) if (x.t !== undefined && x.t?.after === undefined) m = Math.max(m, typeof x.t === 'number' ? x.t : x.t.sec); return m < 0 ? undefined : m; })();
  /** 現在這一段的代號 */ const here = setup.run.path.at(-1)?.kind === 'seg' ? /** @type {any} */ (setup.run.path.at(-1)).seg : '';
  const since = (/** @type {string} */ a) => J.marks[a] === undefined ? null : J.marks[a] * STEP;

  const T = timeline(/** @type {any[]} */ (setup.events), /** @type {any[]} */ (setup.choices), S.time, {
    seen: when, fired: J.fired, env: S.env, enter: g => enter(g), order: c => order(c), area: a => setArea(S.world, a, S.step, L.slots.world.areas), areaOff: id => dropArea(S.world, id),
    set: (g, what, v) => { for (const i of R.ids(g)) { act[i - 1].set?.(R.by(i).mind, what, v); act[i - 1].pose(R.by(i).mind, R.by(i).body); } },
    report: a => { emit('report', { text: a.report, args: a.args ?? {}, priority: a.priority ?? 'report' }, a.about ? { target: R.ids(a.about)[0] } : {}); if (a.alert) contact(); },
    blast: a => boom(a), ask: () => {}, emit: (k, d) => emit(k, d),
  });
  // 這幾個在步進裡重複用，不每步新建
  const edges = /** @type {{ a: string, v?: any, up?: true }[]} */ ([]), touches = /** @type {import('./shots.js').Touch[]} */ ([]), ray = { hit: false, t: 1, prop: -1 }, orders = S.squads.map(q => ({ id: q.id, index: 0, of: q.members.length, alert: q.alert, goal: q.goal, more: q.more }));
  const none = Object.freeze({ move: null, aim: Object.freeze([]), fire: Object.freeze([]) }), urgent = { on: false };
  const intelOf = { list: /** @type {any[]} */ ([]) };
  if (!saved) { for (const u of S.units) { const g = setup.groups.find(x => x.id === u.name); if ((!g || g.enter === 'start') && u.body.life !== 'gone' ) queue(u); } for (const a of Wd.areas ?? []) setArea(S.world, a, 0, L.slots.world.areas); admit(true); center(); }

  // ════════ 小工具 ════════
  /** @param {import('../public.d.ts').EventKind} kind @param {any} data @param {any} [more] @param {boolean} [mine] */
  function emit(kind, data, more, mine) { return log.emit(ids, S.step, kind, data, more, mine); }
  function contact() { if (S.me.seated) host.rate(true); }

  /** 兵器表寫的最高速 @param {Unit} u */
  function vmax(u) { const p = spec[u.unit].move?.[0]?.params ?? {}; return p.maxSpeed ?? p.vMax ?? p.speed ?? Math.max(1, u.body.speed); }
  function enlistMinds() {
    for (const q of S.squads) q.members.forEach((id, i) => {
      const u = S.units[id - 1], sp = spec[u.unit], more = q.more ?? {}, c = more.carried?.[i] ?? null, cap = c?.cap ?? {}, own = more.initial ?? {}, bad = own.members ?? {};
      // 帶入時 `worst` 壓的，和這一段自己的開場狀態取比較糟的
      const { ammo: capAmmo = 1, ...capped } = cap, initial = { ...own, ...capped, ...(cap.speedFrac === undefined ? {} : { speedFrac: Math.min(cap.speedFrac, own.speedFrac ?? 1) }) }, speed = c?.speed ?? u.speed0;
      const ammo = /** @type {Record<string, number>} */ ({ ...more.ammo });
      if (!more.ammo) { const l = sp.loadouts?.[more.loadout ?? 'default'], stores = Array.isArray(l) ? l : l?.stores ?? []; for (const s of stores) ammo[s.store] = (ammo[s.store] ?? 0) + s.count; for (const m of sp.mounts ?? []) { const w = m.weapon ?? m.part; ammo[w] = (ammo[w] ?? 0) + (m.rounds ?? Infinity); } }
      u.carried = { ...ammo };
      const have = c?.ammo ?? (typeof initial.ammo === 'object' ? { ...ammo, ...initial.ammo } : ammo), k = typeof initial.ammo === 'number' && !c?.ammo ? initial.ammo : 1;
      u.body.ammo = Object.fromEntries(Object.entries(ammo).map(([w, n]) => [w, k === 1 ? have[w] ?? n : Math.floor((have[w] ?? n) * k)]).map(([w, n]) => [w, capAmmo < 1 ? Math.min(n, Math.floor(ammo[w] * capAmmo)) : n]));
      const start = i < (bad.destroyed ?? 0) ? 'destroyed' : i < (bad.destroyed ?? 0) + (bad.suppressed ?? 0) ? 'suppressed' : null;
      u.mind = act[id - 1].create({ spec: sp, at: u.at, hdg: u.hdg0, speed: initial.speedFrac === undefined ? speed : Math.min(speed, initial.speedFrac * vmax(u)), initial: { ...initial, ...(start ? { all: start } : {}), ...(c?.fuel === undefined ? {} : { fuel: c.fuel }) }, carried: c, tables, rng: u.dice });
      act[id - 1].pose(u.mind, u.body); u.body.prevPos = [...u.body.pos]; u.body.prevRot = [...u.body.rot];
      if (c?.life) u.body.life = /** @type {any} */ (c.life); if (c?.rest !== undefined) u.body.rest = c.rest; if (c?.cause) u.body.cause = c.cause; if (c?.left === 'withdrawn') u.left = 'withdrawn';
      u.histAlt.fill(u.body.pos[1]); u.histHdg.fill(u.body.hdg);
      u.was.life = u.body.life; u.was.rest = u.body.rest; u.was.sink = u.body.sinkClass; u.was.also = u.body.also.length; for (const z in u.body.zones) { u.was.zones[z] = u.body.zones[z].state; u.was.fires[z] = u.body.zones[z].fire; }
      u.cleared = DOWN.has(u.body.life);
      if (c) { u.deckOut = outOf(u, ['flightdeck'], spec); u.cleared ||= u.left !== null || beaten(u); }   // 帶過來就已經這樣的，前面的段算過了
    });
  }

  // ════════ ② 進場 ════════
  /** @param {string} g */
  function enter(g) { for (const i of R.ids(g)) queue(R.by(i)); }
  /** @param {Unit} u */
  function queue(u) { if (!u.entered && u.left === null && u.body.life !== 'gone' && !u.wait) { u.wait = true; S.wait.push(u.id); } }
  /** 有名額的進場；同一類滿了就在外面等，空出來的下一步才進 @param {boolean} [first] */
  function admit(first) {
    if (!S.wait.length) return;
    const n = R.used(), max = /** @type {any} */ (setup.slots); let k = 0;
    // 玩家自己那一架先算進去，不會因為名額滿了開不了場
    if (first) S.wait.sort((a, b) => Number(b === S.me.unit) - Number(a === S.me.unit) || a - b);
    for (const i of S.wait) {
      const u = R.by(i), slot = slotOf(u.cls);
      if (u.presence === 'full' && n[slot] >= max[slot] && i !== S.me.unit) { S.wait[k++] = i; const q = S.squads[u.group]; if (!S.told['wait ' + q.id]) { S.told['wait ' + q.id] = true; emit('wave', { group: q.id, state: 'standby', sec: 0 }); } continue; }
      if (u.presence === 'full') n[slot]++; u.wait = false; u.entered = true; u.since = S.step; if (!first) emit('spawn', {}, { who: i });
    }
    S.wait.length = k;
  }

  // ════════ 命令 ════════
  /** @param {import('./roster.js').Squad} q @param {string} state @param {string} why */
  function told(q, state, why) { emit('order-state', { state, why }, { who: q.members[0] }); }
  /** @param {any} c */
  function order(c) { const w = whyOrder(c, R); if (w) { for (const g of [c.to].flat()) { const q = R.squad(g); if (q) told(q, 'failed', w); } return w; } give(c, R, S.step, told); return ''; }
  /** 情報裡這個單位在哪 @param {string} side @param {number} uid */
  function seenAt(side, uid) { const I = S.intel[side]; if (!I) return null; for (const c of I.list) if (I.who[c.id]?.uid === uid) return c.pos; return null; }
  /** 情報裡這個單位往哪走；幾乎不動的看不出來 @param {string} side @param {number} uid */
  function course(side, uid) { const I = S.intel[side]; if (I) for (const c of I.list) if (I.who[c.id]?.uid === uid) return Math.hypot(c.vel[0], c.vel[2]) > 0.5 ? Math.atan2(c.vel[0], -c.vel[2]) : NaN; return NaN; }
  /** 情報裡最近的敵人 @param {string} side @param {ArrayLike<number>} from */
  function nearest(side, from) { const I = S.intel[side]; let b = 0, d = Infinity; if (I) for (const c of I.list) { const u = R.by(I.who[c.id]?.uid); if (!u || R.relation(side, u.side) !== 'enemy' || !R.able(u)) continue; const m = flat(from, c.pos); if (m < d) { d = m; b = u.id; } } return b; }
  const driving = { R, step: 0, world: Wd, center: S.bounds.at, seen: seenAt, course, nearest, say: told, vmax };
  /** @param {import('./roster.js').Squad} q */
  function steerSquad(q) {
    driving.step = S.step; drive(q, driving); const g = q.goal; g.contact = 0;
    if (g.target) { const I = S.intel[q.side]; for (const c of I.list) if (I.who[c.id]?.uid === g.target) { g.contact = c.id; break; } }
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
    return T.more();
  }
  /** 致命傷還沒沉，或沉法還沒定 @param {any} group */
  function sinking(group) { for (const i of !spans(goal) ? R.ids(group) : [group].flat().flatMap(g => there(g) ? R.ids(g) : [])) { const b = R.by(i).body; if (b.life === 'doomed' || (b.life === 'dying' && (slotOf(R.by(i).cls) !== 'ship' || b.sinkClass === null))) return true; } return false; }
  /** 離開以後在等結果：再按一次「看結算」就照現在的判。還沒按過離開就在等的，先按一次是離開。已經沒了、不會再贏的只能等落地 */
  const now = () => !goal?.mid && S.me.left && S.end.stopAt !== null && !S.end.out;
  const keyOut = { why: 'none', store: '' };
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
    if (a === 'target.next' || a === 'target.main' || a === 'target.pick') return S.intel[u.side].list.some(c => R.relation(u.side, R.by(S.intel[u.side].who[c.id].uid).side) === 'enemy') ? '' : 'no-target';
    if (a.startsWith('auto') && !actions().includes(a)) { const v = a.slice(5); if (a === 'auto') return whyAuto(); if (v === 'off' || SHARE.includes(v)) return ''; if (!actions().includes('auto')) return v === 'helm' && !pilots().length ? '' : 'none'; }
    const at = entry(a); if (at === null) return 'none';
    if (stopped() && /^(fire|drop)\./.test(a)) return 'ended';
    keyOut.why = 'none'; keyOut.store = ''; act[u.id - 1].keys?.(u.mind, at, keyOut); return keyOut.why || (keyOut.store && !(u.body.ammo[keyOut.store] > 0) ? 'empty' : '');
  }
  /** 清單上的駕駛方式 */
  const pilots = () => actions().filter(x => x.startsWith('auto:'));
  /** 沒帶值的 `auto`：開著就是關；沒開就看有沒有一種開得起來，都不行就說第一個輪得到的為什麼 */
  function whyAuto() { if (S.me.pilot) return ''; const l = (pilots().length ? pilots() : ['auto:helm']).map(why); return l.includes('') ? '' : l.find(w => w !== 'none') ?? 'none'; }
  /** 換目標：照情報裡的距離一個一個輪 */
  function nextTarget() {
    const u = /** @type {Unit} */ (mine()), I = S.intel[u.side], l = I.list.map(c => ({ c, id: I.who[c.id].uid })).filter(x => R.relation(u.side, R.by(x.id).side) === 'enemy' && R.able(R.by(x.id))).sort((a, b) => (a.c.threat?.etaSec ?? Infinity) - (b.c.threat?.etaSec ?? Infinity) || flat(u.body.pos, a.c.pos) - flat(u.body.pos, b.c.pos) || a.id - b.id);
    if (l.length) S.me.target = { unit: l[(l.findIndex(x => x.id === S.me.target?.unit) + 1) % l.length].id };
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
      if (a === 'target.main') { const i = R.ids(mainName).find(k => R.able(R.by(k)) && seenAt(u.side, k)); if (i) me.target = { unit: i }; return; }
      if (a === 'target.pick') { if (v?.unit && R.by(v.unit)) me.target = { unit: v.unit, ...(v.zone ? { zone: v.zone } : {}) }; return; }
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
    const u = mine(); rise(); if (!u || !R.able(u)) return; const span = spans(goal), q = S.squads[u.group], to = (/** @type {any} */ o) => { q.order = { to: q.id, ...o }; q.state = 'active'; q.leg = 0; q.goal.kind = 'none'; };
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
    const c = { move: k < 1 && u.ctl?.move && move ? blend(u.ctl.move, move, k) : move, aim: auto('guns') ? ai.aim : p.aim, fire: auto('guns') ? ai.fire : auto('aa') ? [...p.fire, ...ai.fire.filter((/** @type {any} */ f) => spec['#' + f.weapon].class === 'flak')] : p.fire, hand: !auto('guns'), jettison: p.jettison };
    return c;
  }
  /** @param {any} a @param {any} b @param {number} k */
  function blend(a, b, k) { const o = { ...b }; for (const f in o) if (typeof o[f] === 'number' && typeof a[f] === 'number' && Number.isFinite(a[f])) o[f] = a[f] + (o[f] - a[f]) * k; return o; }
  /** @param {Unit} u */
  function drivePilot(u) {
    const n = S.step, B = act[u.id - 1], q = S.squads[u.group], think = /** @type {any} */ (RATES.think)[u.cls], on = S.me.seated && u.id === S.me.unit;
    if (u.plan === null || (n + u.index) % think === 0) { const o = orders[u.group]; o.index = q.members.indexOf(u.id); o.alert = q.alert; intelOf.list = S.intel[u.side].list; u.plan = B.think(u.mind, /** @type {any} */ (o), intelOf.list, world, skill(u.side), u.ai, n); }
    let c = /** @type {any} */ (B.control(u.mind, u.plan, world)); if (on) c = mixed(u, c);
    if (B.guard) { const hand = c.hand; c = B.guard(u.mind, c, world, (n + u.index) % /** @type {any} */ (RATES.guard)[slotOf(u.cls)] === 0); if (hand !== undefined) c.hand = hand; }
    u.ctl = c; const subs = on && u.cls === 'air' ? RATES.sub : 1; if (u.cls !== 'squad' || (n + u.index) % RATES.squadMove === 0) for (let i = 0; i < subs; i++) B.step(u.mind, c, world, i, subs);
  }

  // ════════ ⑥ 開火 ════════
  /** @param {Unit} u */
  function shoot(u) {
    const c = u.ctl, me = u.id === S.me.unit, on = me && S.me.seated, hand = on && !!c.hand; if (c.jettison && u.body.ammo[c.jettison] > 0) { u.body.ammo[c.jettison] = 0; u.fled = true; emit('jettison', { store: c.jettison }, { who: u.id }); fled(u); }
    if (!c.fire?.length || truce() || (me && (stopped() || (S.me.fast && !on)))) return;
    const salvo = S.ids.salvo; let used = false;
    for (const f of c.fire) {
      const w = spec['#' + f.weapon], W = w && parts.weapons[w.class]; if (!W || !(u.body.ammo[f.weapon] > 0) || (u.cool[f.weapon] ?? 0) > S.step || !u.body.power && w.needsPower) continue;
      const uid = f.contact ? S.intel[u.side].who[f.contact]?.uid : f.target ?? (hand ? S.me.target?.unit : 0), to = uid ? R.by(uid) ?? null : null;
      if (W.canFire?.(w, u, to, world) || mag.why(w.class, on)) continue;
      const count = Math.min(f.count ?? 1, u.body.ammo[f.weapon], mag.why(w.class, on) ? 0 : 64), part = f.part ?? S.me.target?.zone ?? ''; let made = 0;
      for (let i = 0; i < count && !mag.why(w.class, on); i++) {
        const s = mag.take(S.ids.shot++, w.class, on); s.weapon = f.weapon; s.by = u.id; s.side = u.side; s.credit = u.id; s.hand = hand; s.target = to?.id ?? 0; s.part = part; s.store = ''; s.born = S.step; s.dies = 3600;
        W.spawn(w, u, to, c.aim ?? [], u.dice, s); s.prev[0] = s.pos[0]; s.prev[1] = s.pos[1]; s.prev[2] = s.pos[2]; s.dies = S.step + Math.round(s.dies);
        stamp(s, u, to); s.rel.step = S.step; s.rel.pass = S.pass.n; s.rel.salvo = salvo; s.rel.clean = f.clean ?? true; s.rel.aim = f.aim ?? 'eye';
        const x = s.ext; x.speed = u.body.speed; x.afloat = u.cls !== 'sub' || u.body.pos[1] > -3; x.pincer = false; if (roles.length) x.of = roles.map(n => gap(u, n)); if (to && heavy(w.class)) pinch(s);
        if (on && heavy(w.class) && to && !S.pass.shot.includes(to.id)) S.pass.shot.push(to.id);
        made++; used = true;
      }
      if (!made) continue;
      const inf = me && setup.rampage && setup.rampage.refillSec[f.weapon] === 0; if (!inf) { u.body.ammo[f.weapon] -= made; if (me && u.body.ammo[f.weapon] <= 0 && setup.rampage?.refillSec[f.weapon] !== undefined) S.me.refill[f.weapon] = S.step + Math.round(setup.rampage.refillSec[f.weapon] * SEC); }
      u.cool[f.weapon] = S.step + Math.max(1, Math.round((w.reloadSec ?? (w.rpm ? 60 / w.rpm : 1)) * SEC * (R.hostile(u.side) ? setup.difficulty.enemy.fireGap : 1)));
      emit('fire', { calMm: w.calMm ?? 0, count: made, muzzle: /** @type {any} */ (f).muzzle ?? '' }, { who: u.id, ...(to ? { target: to.id } : {}), weapon: f.weapon, class: heavy(w.class) ? 'score' : 'show', ...(hand ? { hand: true } : {}) }, on);
      J.feed(rec('shot', to, { by: u.id, credit: u.id, mine: on, hand, weapon: f.weapon, cls: w.class }));
      if (R.hostile(u.side)) contact(); if (u.press) u.press.drawn = !!to && to.name === R.playerGroup;
      const q = S.squads[u.group]; q.fired += made;
    }
    if (used) S.ids.salvo++;
  }
  /** @param {Unit} u @param {string} n */
  function gap(u, n) { let d = Infinity; for (const i of R.ids(n)) if (R.by(i).entered) d = Math.min(d, hullGap(u.body, R.by(i).body)); return d; }
  /** 夾擊：同一種重武器，兩側都有自己人的彈正往同一個目標去 @param {Shot} s */
  function pinch(s) { for (const o of S.live) if (o !== s && o.on && o.cls === s.cls && o.target === s.target && o.by !== s.by && !R.hostile(o.side) === !R.hostile(s.side) && Math.sign(o.rel.aspectDeg) !== Math.sign(s.rel.aspectDeg)) { const d = Math.abs(o.rel.aspectDeg - s.rel.aspectDeg); if (d > 60 && d < 300) { o.ext.pincer = true; s.ext.pincer = true; } } }

  // ════════ ⑦⑧ 命中與傷害 ════════
  /** @param {import('./conditions.js').Rec['k']} k @param {Unit | null} who @param {Partial<import('./conditions.js').Rec>} x @returns {import('./conditions.js').Rec} */
  function rec(k, who, x) { return { k, step: S.step, who, by: 0, credit: 0, mine: false, hand: false, rel: null, ext: null, weapon: '', cls: '', part: '', kind: '', state: '', result: '', missM: Infinity, how: '', at: null, ...x }; }
  /** @param {Shot} s */
  const from = s => ({ by: s.by, credit: s.credit, mine: s.mine, hand: s.hand, rel: { ...s.rel }, ext: { ...s.ext }, weapon: s.weapon, cls: s.cls });
  const near = (/** @type {Shot} */ s, /** @type {Unit} */ u) => { J.feed(rec('near', u, from(s))); press(u, s); };
  /** @param {Unit} u @param {Shot} s */
  function press(u, s) { if (R.relation(u.side, s.side) !== 'enemy') return; if (!u.press || S.step - u.press.step > 600) u.press = { step: S.step, credit: s.credit, mine: s.mine, hand: s.hand, hdg: u.body.hdg, drawn: false, weapon: s.weapon }; else { u.press.step = S.step; u.press.credit = s.credit; u.press.mine ||= s.mine; } }
  function flyShots() {
    touches.length = 0; const n = S.step;
    for (const s of S.live) {
      if (s.born === n) continue;                                               // 剛射出的那一步不判
      const w = spec['#' + s.weapon], to = s.target ? R.by(s.target) ?? null : null; s.prev[0] = s.pos[0]; s.prev[1] = s.pos[1]; s.prev[2] = s.pos[2];
      parts.weapons[s.cls].step(w, s, to, world); const t = mag.touch(s, S.units, world, near, ray); if (t) { touches.push(t); s.on = false; } else if (n >= s.dies) { touches.push({ shot: s, unit: 0, tau: 1, local: [0, 0, 0], normal: [0, 1, 0], at: [...s.pos], into: 'time' }); s.on = false; }
      if (s.cls === 'torpedo' && to && (n + s.id) % 30 === 0 && flat(s.pos, to.body.pos) < 3000) press(to, s);
    }
    if (!touches.length) return; touches.sort((a, b) => a.tau - b.tau || a.shot.id - b.shot.id); for (const t of touches) land(t);
    mag.sweepUp();
  }
  /** @param {import('./shots.js').Touch} t */
  function land(t) {
    const s = t.shot, w = spec['#' + s.weapon], u = t.unit ? R.by(t.unit) : null, d = parts.weapons[s.cls].onHit(w, s, t, u, R.by(s.by).dice);
    const v = Math.hypot(...s.vel) || 1, dmg = { step: S.step, tau: t.tau, target: t.unit, at: t.at, local: t.local, dir: s.vel.map(x => x / v), normal: t.normal, kind: 'blast', power: 0, radiusM: 0, penMm: null, holeM2: 0, igniteP: 0, chargeKg: w.chargeKg ?? 0, massKg: w.massKg ?? 0, fuelKg: 0, by: s.by, side: s.side, weapon: s.weapon, shot: s.id, cause: s.cls, credit: s.credit, ...(s.hand ? { hand: true } : {}), release: { ...s.rel }, ...d };
    const deep = t.at[1] < -0.5, medium = u ? (deep ? 'under' : 'skin') : t.into === 'sea' ? 'surface' : t.into === 'ground' ? 'ground' : deep ? 'under' : 'air', mat = u ? 'steel' : t.into === 'sea' || deep ? 'water' : t.into === 'ground' ? 'soil' : 'none';
    const ids2 = { who: s.by, by: s.by, weapon: s.weapon, shot: s.id, credit: s.credit, cause: dmg.cause, tau: t.tau, ...(s.hand ? { hand: true } : {}), release: dmg.release };
    const impact = (/** @type {string} */ result, /** @type {any} */ m = medium) => ({ at: t.at, vel: [...s.vel], normal: t.normal, chargeKg: result === 'dud' ? 0 : dmg.chargeKg, weapon: s.cls === 'store' ? 'bomb' : s.cls, result, medium: m, mat, depthM: Math.max(0, -t.at[1]), radiusM: dmg.radiusM, massKg: dmg.massKg });
    if (u) strike(u, s, dmg, d.dud ? 'dud' : null, ids2, impact);
    if (dmg.radiusM > 0 && !d.dud) around(S.units, t.at, dmg.radiusM, t.unit, x => { if (x.id !== s.by) strike(x, s, { ...dmg, target: x.id }, 'near-miss', ids2, impact); });
    if (!u) {
      const missM = s.near; if (t.into === 'ground' && dmg.chargeKg > 0) add(S.world, 'marks', { kind: 'crater', at: [...t.at], radiusM: Math.cbrt(dmg.chargeKg) * 0.8, depthM: Math.cbrt(dmg.chargeKg) * 0.25 }, Wd.marksMax ?? L.slots.world.marks, mine()?.body.pos ?? null);
      emit('miss', { distM: Number.isFinite(missM) ? missM : -1, why: d.dud ? 'dud' : t.into === 'time' ? 'out-of-range' : 'wide' }, { ...ids2, ...(s.target ? { target: s.target } : {}), class: s.mine ? 'score' : 'show', impact: impact(d.dud ? 'dud' : 'burst') }, s.mine);
      J.feed(rec('miss', s.target ? R.by(s.target) : null, { ...from(s), missM, at: t.at })); if (s.target && missM < 300) press(R.by(s.target), s);
    }
  }
  /** 傷害的唯一入口 @param {Unit} u @param {Shot} s @param {any} dmg @param {'dud' | 'near-miss' | null} as @param {any} who @param {(result: string, m?: any) => any} impact */
  function strike(u, s, dmg, as, who, impact) {
    const own = u.id === s.by, friend = !own && R.relation(s.side, u.side) !== 'enemy', off = friend && setup.rules.friendlyFire === 'off';
    if (off) { dmg.power = 0; dmg.holeM2 = 0; dmg.igniteP = 0; dmg.cause = 'friendly-off'; }
    const r = as === 'dud' ? { result: 'dud', killed: false, cause: 'dud', zones: [] } : act[u.id - 1].hurt(u.mind, dmg, world), result = as ?? r.result, zone = r.zones[0]?.zone ?? '', kind = (spec[u.unit].zones ?? []).find((/** @type {any} */ z) => z.zone === zone)?.kind ?? '';
    if (!off) { u.last = { ...from(s), how: dmg.cause, target: s.target }; press(u, s); } act[u.id - 1].pose(u.mind, u.body);
    const more = { ...who, target: u.id, cause: dmg.cause };
    emit('hit', { ...(zone ? { zone } : {}), damage: dmg.power }, { ...more, impact: impact(result) }, s.mine);
    if (friend && !off) { emit('friendly-hit', { damage: dmg.power }, more); J.feed(rec('friendly', u, from(s))); }
    if (!off) J.feed(rec('hit', u, { ...from(s), result, missM: as === 'near-miss' ? Math.max(0.01, s.near) : 0, part: zone, kind, how: dmg.cause, at: dmg.at }));
    if (s.mine && result !== 'dud' && !friend) S.pass.hits++;
    if (u.side === R.playerSide && !friend) contact(); urgent.on = true;
  }
  /** 時間表的效果與爆炸：沒有人打的，照樣會傷人 @param {any} a */
  function boom(a) {
    const p = spot(a.at, Wd)?.at ?? (typeof a.at === 'string' ? R.by(R.ids(a.at)[0])?.body.pos : null) ?? S.bounds.at, r = a.radiusM ?? Math.cbrt(a.chargeKg ?? 0) * 3, at = [...p];
    emit('blast', { source: 'timeline' }, { cause: 'timeline', impact: { ...(a.fx ? { fx: a.fx } : {}), at, vel: [0, 0, 0], normal: [0, 1, 0], chargeKg: a.chargeKg ?? 0, weapon: 'cook-off', result: 'burst', medium: 'surface', mat: 'none', depthM: 0, radiusM: r } });
    if (a.power) around(S.units, at, r, 0, u => { act[u.id - 1].hurt(u.mind, /** @type {any} */ ({ step: S.step, tau: 0, target: u.id, at, local: [0, 0, 0], dir: [0, 1, 0], normal: [0, 1, 0], kind: 'blast', power: a.power, radiusM: r, penMm: null, holeM2: 0, igniteP: 0, chargeKg: a.chargeKg ?? 0, massKg: 0, fuelKg: 0, by: 0, side: '', weapon: '', shot: 0, cause: 'timeline', credit: 0, release: null }), world); act[u.id - 1].pose(u.mind, u.body); });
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
    const b = u.body, w = u.was, l = u.last, who = l ? { by: l.by, credit: l.credit, cause: l.how, mine: l.mine, hand: l.hand, rel: l.rel, ext: l.ext, weapon: l.weapon, cls: l.cls, how: l.how } : {}, tag = l ? { target: u.id, who: u.id, by: l.by, credit: l.credit, weapon: l.weapon, cause: l.how, ...(l.hand ? { hand: true } : {}) } : { who: u.id, target: u.id, ...(b.cause ? { cause: b.cause } : {}) };
    for (const z in b.zones) { const s = b.zones[z].state, f = b.zones[z].fire; if (w.zones[z] !== s) { w.zones[z] = s; emit('zone', { zone: z, state: s }, tag); if (s !== 'ok') J.feed(rec('zone', u, { ...who, part: z, kind: kindOf(u, z), state: s })); urgent.on = true; } const g = w.fires[z] ?? 0; if (g !== f) { if (g === 0 && f > 0) emit('ignite', { zone: z, fire: f, from: null }, tag); else if (Math.abs(f - g) < 0.1 && f > 0) continue; else emit('fire-level', { zone: z, fire: f }, { who: u.id }); w.fires[z] = f; } }
    if (w.life !== b.life || w.rest !== b.rest) {
      const was = w.life; w.life = b.life; const rest = w.rest; w.rest = b.rest; emit('life', { life: b.life, rest: b.rest, ...(b.manner ? { manner: b.manner } : {}) }, tag); urgent.on = true;
      if (b.life === 'doomed' || (was !== 'doomed' && DOWN.has(b.life) && !DOWN.has(was))) J.feed(rec('doomed', u, who));
      if (DOWN.has(b.life) && !DOWN.has(was)) { if (l?.mine) S.key.push(S.ids.event - 1); J.feed(rec('kill', u, { ...who, at: b.pos })); clear(u, who); lose(u); }
      if (b.rest && b.rest !== rest && b.rest !== 'drifting') { if (slotOf(u.cls) === 'ship') { const old = S.world.wrecks.findIndex((/** @type {any} */ w) => w.unit === u.id); if (old >= 0) S.world.wrecks.splice(old, 1); /* 先擱淺再沉的，只留最後那一筆 */ add(S.world, 'wrecks', { unit: u.id, type: u.unit, name: u.name, at: [...b.pos], rot: [...b.rot], hdg: b.hdg, box: { lo: [...b.box.lo], hi: [...b.box.hi] }, rest: b.rest }, L.slots.world.wrecks); } }
    }
    if (w.sink !== b.sinkClass || w.also !== b.also.length) { w.sink = b.sinkClass; w.also = b.also.length; if (b.sinkClass) { emit('sink-verdict', { sinkClass: b.sinkClass, also: [...b.also] }, tag); J.feed(rec('verdict', u, who)); urgent.on = true; } }
    if (!u.cleared && !DOWN.has(b.life)) {
      if (!u.deckOut && outOf(u, ['flightdeck'], spec)) { u.deckOut = true; J.feed(rec('deck', u, who)); urgent.on = true; }
      if (beaten(u)) clear(u, who);
    }
  }
  /** 還浮著可是打不了了：船沒動力又沒砲（沒甲板），步兵剩不到三成 @param {Unit} u */
  function beaten(u) { return u.cls === 'squad' ? u.body.hull < 0.3 : slotOf(u.cls) === 'ship' && (!u.body.power || outOf(u, ['engine', 'power'], spec)) && (u.deckOut || outOf(u, ['turret', 'gun'], spec) || !(spec[u.unit].zones ?? []).some((/** @type {any} */ z) => ['turret', 'gun', 'flightdeck'].includes(z.kind))); }
  /** @param {Unit} u @param {string} z */
  function kindOf(u, z) { return (spec[u.unit].zones ?? []).find((/** @type {any} */ x) => x.zone === z)?.kind ?? ''; }
  /** 清掉：全遊戲只有這裡算 @param {Unit} u @param {any} who */
  function clear(u, who) { if (u.cleared) return; u.cleared = true; J.feed(rec('clear', u, who)); urgent.on = true; if (who.mine && R.hostile(u.side)) { const c = S.combo, win = (setup.rampage?.comboSec ?? 10) * SEC; c.n = c.at >= 0 && S.step - c.at <= win ? c.n + 1 : 1; c.at = S.step; } }
  /** 掉頭逃了 @param {Unit} u */
  function fled(u) { const p = u.press, who = p ? { by: p.credit, credit: p.credit, mine: p.mine, hand: p.hand, weapon: p.weapon } : {}; J.feed(rec('flee', u, who)); clear(u, who); }
  /**
   * 離場：飛（開）出戰場，人和飛機都還在。玩家那架：已經是電腦在開的（按了離開、在等結果）不算玩家沒了；還坐著的，這條鏈後面還有步（段、航程、選擇）就和按「離開」一樣；這一段就是最後一步的（含只有一段的）算玩家沒了
   * @param {Unit} u @param {'withdraw' | 'out-of-bounds'} why2
   */
  function gone(u, why2) {
    u.left = 'withdrawn'; u.outWhy = why2; emit('leave', { why: why2 }, { who: u.id }); fled(u); if (u.id === S.me.unit && stopped()) return;
    if (u.id === S.me.unit && goal?.ahead && goal.ahead !== 'none') { if (S.me.lost < 0) { S.me.key ??= 'leave'; urgent.on = true; } } else lose(u);
  }
  /** 玩家那一架沒了（離開座位以後也算）。中間段已經到了自己的收場、只在等東西落地的，不算 @param {Unit} u @param {boolean} [sure] */
  function lose(u, sure) {
    const me = S.me; if (u.id !== me.unit || me.lost >= 0 || !setup.player) return; if (goal?.mid && S.end.due && !sure) return rise(); const o = base?.onPlayerLost ?? { do: 'end' }, takes = o.do === 'ai-takeover' || o.do === 'watch', left = o.do === 'next-unit' && o.lives != null ? Math.max(0, (setup.chainState?.livesLeft ?? o.lives) - 1) : null;
    me.lost = S.step; urgent.on = true; me.kind = lostAs(o, left, goal?.ahead); me.needs = false;
    emit('player-lost', { next: takes ? o.do : me.kind === 'trip' && goal.ahead === 'segs' ? 'next-unit' : 'end', afterSteps: takes ? 0 : LOST, livesLeft: left }, { who: u.id, ...(u.last ? { by: u.last.by, credit: u.last.credit, cause: u.last.how } : { cause: u.outWhy || u.body.cause || 'crash' }) }); rise();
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
      const p = u.press; if (p && S.step - p.step > 1800) u.press = null; else if (p && slotOf(u.cls) === 'ship' && S.step - p.step <= 600 && S.step - u.turnedAt > 1800) { const deg = wrap(u.histHdg[0] - u.histHdg[19]) * 180 / Math.PI; if (Math.abs(deg) >= 30) { u.turnedAt = S.step; const t = u.plan?.target ?? 0; emit('forced-turn', { deg, ...(t ? { attacking: t } : {}) }, { who: u.id, by: p.credit, credit: p.credit, weapon: p.weapon, cause: 'pressed' }); J.feed(rec('turn', u, { by: p.credit, credit: p.credit, mine: p.mine, hand: p.hand, weapon: p.weapon })); urgent.on = true; } }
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

  // ════════ 一步 ════════
  /** @param {readonly any[]} inputs 這一步的輸入 @returns {boolean} 有沒有真的跑 */
  function step(inputs) {
    const n = S.step; if (S.done.at >= 0 && n > S.done.at) return false; urgent.on = false; edges.length = 0;
    for (const u of S.units) if (u.entered) { const b = u.body, p = b.prevPos, r = b.prevRot; p[0] = b.pos[0]; p[1] = b.pos[1]; p[2] = b.pos[2]; r[0] = b.rot[0]; r[1] = b.rot[1]; r[2] = b.rot[2]; r[3] = b.rot[3]; }
    for (const e of inputs) input(e);                                                                       // ①
    T.each(n); if (n % RATES.judge === 0) T.look(n); if (!truce()) admit();                                            // ②
    for (const q of S.squads) if ((n + q.index) % RATES.judge === 0) steerSquad(q);                           // ③
    for (const u of S.units) if (u.entered && u.left === null && u.presence !== 'decor' && u.body.life !== 'gone') { drivePilot(u); act[u.id - 1].pose(u.mind, u.body); }   // ③④
    for (const u of S.units) { const F = act[u.id - 1].float; if (F && u.entered && u.left === null && (n + u.index) % RATES.float === 0) { F(u.mind, RATES.float, world); act[u.id - 1].pose(u.mind, u.body); } }   // ⑤
    for (const u of S.units) if (R.able(u) && u.presence !== 'decor' && u.ctl) shoot(u);                       // ⑥
    flyShots();                                                                                             // ⑦⑧
    for (const u of S.units) if (u.entered && u.left === null) compare(u);
    if (n % RATES.areas === 0) drift(S.world, n, RATES.areas); if (n % RATES.bounds === 0) bounds(); if (n % RATES.history === 0) history();   // ⑨
    for (const w in S.me.refill) if (n >= S.me.refill[w]) { const u = mine(); if (u) u.body.ammo[w] = u.carried[w]; delete S.me.refill[w]; }
    if (parts.sense) sides.forEach(scan);                                                                    // ⑩
    if ((n + 1) % RATES.judge === 0) { J.poll(RATES.judge); passes(); dry(); }                                // ⑪
    if (goal && S.done.set < 0 && ((n + 1) % RATES.judge === 0 || urgent.on)) { decide(); tellConditions(); }
    if (S.done.at === n) finish();
    look.due = true; const list = log.now(); if (rules.onEvent) for (let i = 0; i < list.length; i++) rules.onEvent(ctx, S.mode, list[i]); if (rules.tick && n % RATES.rules === 0) rules.tick(ctx, S.mode);
    if (S.done.at === n) { try { S.done.got.mode = rules.end(ctx, S.mode) ?? null; } catch (e) { S.done.got.mode = null; notes.push('玩法零件的 end 丟例外：' + /** @type {Error} */ (e).message); } }
    log.seal(); look.due = true; S.step++;                                                                                   // ⑫
    return true;
  }
  /** @param {string} side @param {number} index */
  function scan(side, index) {
    const I = S.intel[side], n = I.next; /** @type {any} */ (parts.sense).step({ side, index, intel: I, units: S.units, hostile: R.relation, spec, world, env: S.env, step: S.step, rng: S.rng.sense, friendlyId: setup.rules.friendlyId });
    if (n === I.next && (S.step + index) % RATES.sense) return;
    for (const c of I.list) { const w = I.who[c.id]; if (w.told === c.level) continue; const up = w.told === ''; w.told = c.level; emit('contact', { level: c.level, to: side }, { target: w.uid }); if (side === R.playerSide && c.level !== 'unknown' && (up || c.level === 'suspect') && R.hostile(R.by(w.uid).side)) contact(); }
    for (const id in I.who) if (!I.list.some(c => c.id === Number(id))) { emit('contact-lost', { contact: Number(id), to: side }); delete I.who[id]; }
    if (side === R.playerSide) for (const c of I.list) if (c.threat && c.threat.etaSec <= 60) { contact(); break; }
  }
  function finish() { emit('end', { outcome: S.done.got.outcome }); }
  if (!saved) S.mode = /** @type {any} */ (rules.start(ctx));

  return { S, R, act, spec, base, mode, world, J, T, log, notes, ctx, mag, seen, when, since, whySit, why, nowIs, measure, goal, closeWorld: () => closeWorld(S.world), step, emit, whyOrder: (/** @type {any} */ c) => whyOrder(c, R), stopped };
}
/** @typedef {ReturnType<typeof openSim>} Sim */
