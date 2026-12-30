// 把戰役檔組成「開一場要的資料」（BattleSetup）：補丁、接點、兵器、無雙都在這裡換完，核心只看到數字、座標與代號。
// 好幾段的鏈：這一段的任務、要一起數的、前面帶過來的，都由核心的 makeRoute() 算（零件在 route.js），這裡只放進去。有航程的還不會接（CAP-08）。
import { stepId } from './expand.js';
import { goalOf, orderOf, placed, rampageOf, boostOf } from './goal.js';
import { placer } from './place.js';
import { ready, readyPart, readySome } from './ready.js';
import { asked } from './route.js';
import { fitStores, openRun, skippedLine, unitOf } from './run.js';
import { gapOf, hiddenBy, sceneOf } from './settle.js';
import { byArms, clone, isObj } from './shape.js';
import { MOVES } from './tables/index.js';

const byId = (l, id) => l?.find((x) => x.id === id);
const list = (v) => (v === undefined || v === null ? [] : [v].flat());

/** 難度六項（設計書一第 7 題）；友軍固定用普通 */
const SKILL = {
  easy: { reactSec: 2, aimErr: 1.5, fireGap: 1.3, attackers: { air: 1, ship: 2, fixed: 3, vehicle: 1 }, arriveGapSec: 12, intelErr: 1.5, decoy: { vsPlayer: 0.45, byEnemy: 0.15 } },
  normal: { reactSec: 1.2, aimErr: 1, fireGap: 1, attackers: { air: 2, ship: 3, fixed: 5, vehicle: 2 }, arriveGapSec: 6, intelErr: 1, decoy: { vsPlayer: 0.32, byEnemy: 0.22 } },
  hard: { reactSec: 0.7, aimErr: 0.7, fireGap: 0.85, attackers: { air: 3, ship: 4, fixed: 8, vehicle: 4 }, arriveGapSec: 2, intelErr: 0.6, decoy: { vsPlayer: 0.2, byEnemy: 0.3 } },
};
/** 沒寫隊形間隔的，照兵器的類別，公尺 */
const SPACING = { ship: 600, sub: 600, air: 60, vehicle: 30, fixed: 30, squad: 30 };
/** 只給檢查工具與畫面看的，不進核心 */
const NOT_SIM = ['variants', 'sources', 'assumed', 'look', 'breaches', 'drops', 'generated', 'from'];
/** 好幾段的鏈才要的，核心 makeRoute() 做出來的 */
const ROUTE = ['taskOf', 'watchList', 'holdsBefore', 'playedSec'];
const without = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

/** 月亮亮幾成：從一次新月（2000-01-06 18 時）起算 */
export function moonOf(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  const a = Math.floor((14 - m) / 12);
  const b = y + 4800 - a;
  const day = d + Math.floor((153 * (m + 12 * a - 3) + 2) / 5) + 365 * b + Math.floor(b / 4) - Math.floor(b / 100) + Math.floor(b / 400) - 32045;
  const age = (day - 2451550 + (h + min / 60 - 18) / 24) / 29.530588853;
  return (1 - Math.cos(2 * Math.PI * age)) / 2;
}

/**
 * 組出最後一步的 BattleSetup。campaign＝openCampaign() 給的那一包；最後一筆要是還沒有結果的 seg。
 * core＝核心的純函式：chainState 一定要；有 carry 的段還要 carryIn、applyCarry、howMany（settle 由 carryIn 用）；
 * 好幾段的鏈還要 makeRoute(routeParts()) 那一包（taskOf、watchList、holdsBefore、playedSec，chainState 也用它的）。缺東西丟例外；
 * 變化、選項這些補丁疊壞了不丟，退到組得起來為止，退了什麼在 skipped。
 */
export function buildSetup(run, campaign, core) {
  const opened = openRun(run, campaign);
  const { layers, all } = opened;
  // 組到一半還是不行：一層一層整個不套（後面的先），最後這一次加上去的全部不套
  const tries = [null, ...[...layers].reverse().map((l) => [l]), ...(all.length > 1 ? [all] : [])];
  let first;
  for (const off of tries) {
    try { return assemble(run, campaign, core, off ? openRun(run, campaign, off, `組不起來（${first.message}）`) : opened); } catch (e) { first ??= e; }
  }
  throw first; // 什麼都不套也組不起來：不是補丁的事
}
function assemble(run, campaign, core, { file, lib, skipped }) {
  const now = run.path.at(-1);
  if (now?.kind !== 'seg' || now.result) throw new Error('整場紀錄的最後一步要是還沒打的那一段');
  const ch = byId(file.chains, run.chain);
  if (ch.steps.some((s) => s.transit)) throw new Error(`有航程的鏈還不會接（CAP-08，規則在 0-5e）：${run.chain}`);
  const step = ch.steps.find((s) => stepId(s) === now.step);
  if (step?.seg !== now.seg) throw new Error(`路線 ${run.chain} 沒有這一步 ${now.step}`);
  // 只有一段、打完就結束的，任務就是這個角色的；其他的要問路線
  const long = ch.steps.filter((s) => s.seg).length > 1 || !ch.steps.at(-1).seg;
  const lack = long ? ROUTE.filter((k) => !core[k]) : [];
  if (lack.length) throw new Error(`${run.chain} 有好幾段（規則在 0-5e），core 要放核心 makeRoute(routeParts()) 做出來的那一包，少了 ${lack.join('、')}`);
  const raw = byId(file.segments, now.seg);

  // 位置
  const place = known(raw, lib);
  const S = readyPart('段', raw, place);
  const arms = (v) => (byArms(v) ? v[run.arms] : v);
  const carry = raw.carry?.length ? carried(run, file, campaign, core, lib) : null;

  // 用到的兵器與武器
  const tables = { units: {}, weapons: {}, hulls: {}, sinks: {}, terrain: {}, mode: {}, ground: {}, sinkKinds: null };
  const weapon = (id) => {
    if (tables.weapons[id]) return;
    const w = lib.weapon(id);
    if (!w) throw new Error(`沒有武器 ${id}`);
    tables.weapons[id] = without(ready('weapon', w), NOT_SIM);
  };
  const unit = (id) => {
    if (tables.units[id]) return tables.units[id];
    const u = lib.unit(id);
    if (!u || !u.move) throw new Error(`沒有兵器 ${id}，或只有代號`);
    const out = without(ready('unit', u), [...NOT_SIM, 'stations']);
    const [hull, sink] = [lib.hull(id), lib.sink(id)];
    if (hull) { tables.hulls[id] = without(ready('hull', hull), NOT_SIM); out.zones = tables.hulls[id].zones; out.size = tables.hulls[id].size; }
    if (sink) tables.sinks[id] = without(ready('sink', sink), [...NOT_SIM, 'estimated', 'cases']);
    // 一枚代表連續幾發：玩家開的 1，電腦的 8
    out.mounts = out.mounts.map((m) => ({ ...m, bundle: m.bundle ?? (m.crew === 'player' ? 1 : 8) }));
    // 只寫清單的掛載＝只寫 stores
    out.loadouts = Object.fromEntries(Object.entries(out.loadouts).map(([k, l]) => [k, Array.isArray(l) ? { stores: l } : l]));
    tables.units[id] = out;
    for (const l of Object.values(out.loadouts)) for (const s of [...l.stores, ...(l.plus ?? [])]) weapon(s.store);
    for (const m of out.mounts) weapon(m.weapon ?? m.part);
    for (const c of out.carries ?? []) unit(c.what);
    return out;
  };
  const cruise = (id) => {
    const { kind, params } = unit(id).move[0];
    return params.cruise ?? (MOVES[kind].maxSpeed ? params.maxSpeed * 0.8 : 0);
  };
  const sinkOf = (group, id) => {
    const base = tables.sinks[id];
    if (!base) return null;
    const T = file.sinkTuning ?? {};
    const own = [T[run.arms]?.[group], run.rampage && run.arms === 'breakthrough' ? T.rampage?.[group] : null].filter(Boolean).map((x) => readySome('沉沒十二格', x));
    const out = Object.fromEntries(['clockScale', 'counterFloodMaxM3', 'innerBreach', 'magazine', 'burnPumpSec'].map((k) => [k, base[k]]));
    for (const x of own) Object.assign(out, x, x.magazine && { magazine: { ...out.magazine, ...readySome('引爆', raws(T, run, group, 'magazine')) } });
    return out;
  };
  const tough = S.rampage?.mainTough;
  const toughness = (id) => (run.rampage && tough && list(tough.group).flatMap((g) => S.sets[g] ?? [g]).includes(id) ? { hpScale: tough.hpScale } : {});

  // 分隊
  const inLane = new Map(S.lanes.flatMap((l) => l.waves.map((w) => [w.group, l])));
  const groups = raw.groups.map((g, i) => {
    const q = S.groups[i];
    const u = unit(q.unit);
    const lane = q.at === undefined ? inLane.get(q.id) : null;
    const { formation = {} } = q;
    const count = isObj(g.count) ? core.howMany(g.count, carry?.numbers ?? {}) : q.count;
    const at = lane ? laneAt(raw, S, lane)[0] : q.at;
    if (!at) throw new Error(`分隊 ${q.id} 沒有位置`);
    const out = {
      id: q.id, side: q.side, unit: q.unit, count,
      at: lift(at, g.alt), hdg: q.hdg ?? place.hdgOf(g.at).hdg ?? 0, speed: q.speed ?? cruise(q.unit),
      order: null, standing: q.order, presence: q.presence, enter: lane ? 'event' : q.enter, alert: q.alert,
      more: {
        formation: { type: 'line', spacingM: SPACING[u.class], cols: Math.ceil(Math.sqrt(count)), ...formation }, initial: q.initial, loadout: q.loadout,
        ...(g.hdg === undefined && g.at && place.hdgsOf(g.at)),
        name: q.name ?? null, promote: q.promote, attrition: q.attrition, discipline: q.discipline, concealed: q.concealed, decoy: q.decoy, livery: q.livery ?? null,
        sink: sinkOf(q.id, q.unit), ...toughness(q.id),
      },
    };
    return carry ? core.applyCarry(out, unwalked(carry.groups[q.id])) : out;
  });

  // 角色：這一步選得到的，和它們共用的那一個
  const wanted = new Set(step.roles.filter((r) => raw.roles[r]));
  for (const r of wanted) if (raw.roles[r].shareWith) wanted.add(raw.roles[r].shareWith);
  const roles = [...wanted].filter((r) => unitOf(file, raw, run.arms, r)).map((r) => {
    const R = S.roles[r];
    const id = unitOf(file, raw, run.arms, r);
    unit(id);
    const own = arms(R.preset);
    const lost = run.rampage && !R.shareWith ? { do: 'next-unit', when: 'now', from: '@same', lives: file.rampage.respawn?.limit == null ? null : file.rampage.respawn.limit + 1 } : arms(R.onPlayerLost);
    const start = R.start && startOf(raw.roles[r].start, R.start, groups, place, () => cruise(id));
    const out = {
      id: r, side: R.side ?? S.roles[R.shareWith].side, seat: R.seat, preset: own, unit: id, shareWith: R.shareWith ?? null, ...(start && { start }), initial: R.initial,
      finish: R.finish, ...(lost && { onPlayerLost: lost }), onDry: run.rampage ? null : arms(R.onDry) ?? (R.shareWith ? null : { do: 'other-weapon' }),
      ifNotChosen: R.ifNotChosen, order: R.order, fuelRule: run.rampage ? 'off' : arms(R.fuelRule), home: R.home,
      support: (arms(R.support) ?? []).map((x) => ({ ...x, uses: run.rampage ? null : isObj(x.uses) ? core.howMany(x.uses, carry?.numbers ?? {}) : x.uses })),
      ...(R.passRule && { passRule: R.passRule }), ...(R.highlight && { highlight: R.highlight }), ...(R.second && { second: R.second }), livery: R.livery ?? null,
      more: { ...loadoutOf(tables.units[id], run, file, r, r === now.role ? now.loadout : null, lib, id), sink: sinkOf(r, id) },
    };
    // 自己配的可以掛這一型平常不掛的
    for (const x of tables.units[id].loadouts[out.more.loadout]?.stores ?? []) weapon(x.store);
    if (!carry?.groups[r]) return out;
    const c = core.applyCarry({ id: r, more: { ...out.more, initial: out.initial } }, unwalked(carry.groups[r]));
    return { ...out, initial: c.more.initial, more: c.more };
  });
  const me = now.role === null ? null : roles.find((r) => r.id === now.role);
  if (now.role !== null && !me) throw new Error(`${now.step} 沒有角色 ${now.role}，或這種兵器沒有它的機種`);

  // 玩家這一架帶的
  const ride = me && tables.units[me.unit];
  const hung = me && ride.loadouts[(me.shareWith ? roles.find((r) => r.id === me.shareWith) : me).more.loadout];
  const mine = me ? [...new Set([...(hung?.stores ?? []).map((s) => s.store), ...ride.mounts.map((m) => m.weapon ?? m.part)])].map((id) => ({ id, class: tables.weapons[id].class })) : [];

  // 任務
  const order = orderOf(run, file);
  const task = long ? core.taskOf(run, campaign) : placed(goalOf(run, file), place);
  // 玩法零件與共用表
  const play = (me && raw.roles[me.id].play) ?? raw.play;
  const mode = lib.get('mode', play);
  if (mode) { const m = ready('mode', mode); m.highlight.min ??= 3; m.second.min ??= 0; tables.mode[play] = Object.fromEntries(['afterWinSec', 'passRule', 'chainRule', 'highlight', 'second'].filter((k) => m[k] != null).map((k) => [k, m[k]])); }
  for (const g of lib.get('ground') ? ready('ground', lib.get('ground')).ground : []) tables.ground[g.id] = g;
  if (lib.get('sink-kinds')) tables.sinkKinds = ready('sink-kinds', lib.get('sink-kinds'));
  const land = lib.terrain(raw.world.terrain);
  if (land) tables.terrain[raw.world.terrain] = without(ready('terrain', land), NOT_SIM);
  const scale = run.rampage ? entries(run, raw, S, groups) : [];
  for (const x of scale) for (const q of x.queue) unit(q.unit);
  const asked = new Set(S.events.flatMap((e) => list(e.do)).map((a) => a.choice).filter(Boolean));

  // 戰鬥中才問的：點名的隊、接點這一次不在，那一筆不交給核心；出不出現要看它的，那個選項就不出現（預設的不准寫 showIf，一定還在）
  const inFight = (c, o) => (o.effect ?? []).filter((e, n) => {
    const gap = gapOf(raw, e, sceneOf(lib));
    if (gap) skipped.push(skippedLine({ path: `choices.${c.id}.options.${o.id}.effect.${n}`, say: gap.say }));
    return !gap;
  });
  const shown = (c, o) => {
    const gap = hiddenBy(raw, o, sceneOf(lib));
    if (gap) skipped.push(skippedLine({ path: `choices.${c.id}.options.${o.id}`, say: gap.say }));
    return !gap;
  };
  const choices = (file.choices ?? []).filter((c) => asked.has(c.id)).map((c) => ({ ...c, options: c.options.filter((o) => shown(c, o)).map((o) => ({ ...o, effect: inFight(c, o) })) }));

  return clone({
    run, play, seed: now.seed, difficulty: difficultyOf(run, file, raw, now.slots), slots: now.slots,
    env: envOf(file, raw, S), world: worldOf(raw, S, place, tables.terrain[raw.world.terrain]), worldState: carry && Object.keys(carry.world).length ? { props: [], marks: [], fires: [], slicks: [], wrecks: [], areas: [], grids: {}, networks: {}, ...carry.world } : null,
    sides: file.sides, relations: file.relations, rules: { friendlyFire: file.friendlyFire ?? 'warn', friendlyId: file.intel?.friendlyId ?? 'always' },
    tables, groups,
    // 併在一起的群有自己的名字，任務會問它
    sets: { ...S.sets, ...Object.fromEntries(scale.filter((x) => !groups.some((g) => g.id === x.id)).map((x) => [x.id, x.groups])) },
    lanes: S.lanes.map((l) => ({ id: l.id, path: laneAt(raw, S, l), waves: l.waves })), events: S.events,
    choices: choices.map((c) => readyPart('選擇', c, place)),
    scale, rampage: rampageOf(run, file, mine, long ? core.playedSec({ ...run, path: run.path.slice(0, -1) }) : 0), boost: me ? boostOf(run, file, raw, me.id, mine) : null,
    roles, player: me ? { role: me.id, seat: me.seat, preset: me.preset } : null,
    goal: task, bar: (me && arms(S.roles[me.id].bar)) ?? null, endWhen: S.endWhen,
    pickedOrder: order ? without(readyPart('指定打法', order, place), ['patch', 'first', 'inTurn']) : null,
    watch: long ? core.watchList(run, campaign) : [], chainState: core.chainState(run, campaign),
    ...(skipped.length && { skipped }),
  });
}

/** 這一段認得的接點：場景的，加上純海面自己宣告的 */
function known(raw, lib) {
  const { terrain, anchors } = raw.world;
  const from = terrain === 'open-sea' ? null : lib.anchors(terrain);
  if (terrain !== 'open-sea' && !from) throw new Error(`沒有場景 ${terrain}`);
  const all = { ...from?.anchors, ...anchors };
  return { ...placer({ anchors: readyPart('接點檔', { anchors: all }, placer({ anchors: {} })).anchors, sets: from?.sets ?? {}, tides: lib.tides(terrain) ?? {}, cloudM: raw.env.cloud?.baseM }), all };
}
const first = (at) => (Array.isArray(at[0]) ? at[0] : at);
/** 有寫高度的：每一個位置都放到那個高度 */
const lift = (at, alt) => (alt === undefined ? at : Array.isArray(at[0]) ? at.map((p) => [p[0], alt, p[2]]) : [at[0], alt, at[2]]);
/** 走廊的路徑，帶每一點的高度 */
function laneAt(raw, S, lane) {
  const up = byId(raw.lanes, lane.id).altM;
  return lane.path.map((p, i) => (up ? [p[0], up[i] ?? up[0], p[2]] : p));
}
/** 開始的位置：甲板與彈射的站在那艘船上 */
function startOf(raw, q, groups, place, cruise) {
  const ship = raw.on ? groups.find((g) => g.id === raw.on) : null;
  if (raw.on && !ship) throw new Error(`開始寫在 ${raw.on} 上，這一段沒有這一隊`);
  const at = q.at ?? first(ship.at);
  return {
    from: q.from, on: q.on ?? null, at: lift(at, raw.depth ? -raw.depth : raw.alt), hdg: q.hdg ?? place.hdgOf(raw.at).hdg ?? ship?.hdg ?? 0,
    speed: q.speed ?? (q.from === 'air' || q.from === 'sea' ? cruise() : ship?.speed ?? 0),
  };
}
/**
 * 玩家與電腦開的角色帶哪一套。加量、自己配的，在兵器表多寫一套（名字＋"+plus"、"custom"），核心照名字拿。
 * 自己配的有掛不上的：拿掉，場照開，missing 說是哪幾樣；一樣都不剩就用預設。
 */
function loadoutOf(u, run, file, role, chosen, lib, id) {
  const own = file.arms[run.arms];
  const names = Object.keys(u.loadouts);
  const listed = (own.loadouts ?? own.recommend)?.[role]?.[0];
  const pick = typeof chosen === 'string' ? { name: chosen } : chosen ?? {};
  const { stores, dropped } = pick.stores ? fitStores(pick.stores, id, lib) : { stores: [], dropped: [] };
  const missing = dropped.length ? { missing: dropped } : {};
  let name = pick.name ?? listed ?? (run.arms === 'breakthrough' ? names.find((n) => u.loadouts[n].recommended) : undefined) ?? 'default';
  if (stores.length) { name = names.includes('custom') ? 'custom+own' : 'custom'; u.loadouts[name] = { stores }; }
  if (!names.length && !stores.length) return { loadout: 'default', ...missing };
  if (!Object.hasOwn(u.loadouts, name)) throw new Error(`沒有掛載 ${name}，有的是 ${names.join('、')}`);
  const l = u.loadouts[name];
  const more = run.arms === 'breakthrough' ? pick.ammo ?? own.ammoDefault ?? 'plus' : 'standard';
  if (more !== 'plus') return { loadout: name, ...missing };
  const k = lib.get('ammo')?.plus ?? 2;
  u.loadouts[`${name}+plus`] = { ...l, stores: l.plus ?? l.stores.map((s) => ({ ...s, count: Math.ceil(s.count * k) })) };
  return { loadout: `${name}+plus`, ...missing };
}
function carried(run, file, campaign, core, lib) {
  if (!core.carryIn || !core.applyCarry || !core.howMany) throw new Error('這一段有 carry，要核心的 carryIn、applyCarry、howMany');
  const holds = core.holdsBefore?.(run, campaign);
  return core.carryIn(run, file, { settle: core.settle, full: (id, ammo) => leftOf(run, file, lib, id, ammo), ...(holds && { holds: (when) => holds(asked(when, file)) }) });
}
/** 彈剩幾成（帶入的 count.ammo）：打完一發少一發的（魚雷、炸彈、飛彈、砲彈）剩的除以原本帶的；只有機槍、高射砲的才看它們 */
function leftOf(run, file, lib, id, ammo) {
  const u = lib.unit(id);
  const table = { loadouts: Object.fromEntries(Object.entries(u.loadouts ?? {}).map(([k, l]) => [k, Array.isArray(l) ? { stores: l } : l])) };
  const had = {};
  for (const s of table.loadouts[tookOf(run, file, lib, id, table)]?.stores ?? []) had[s.store] = (had[s.store] ?? 0) + s.count;
  for (const m of u.mounts ?? []) if (m.rounds) had[m.weapon ?? m.part] = (had[m.weapon ?? m.part] ?? 0) + m.rounds;
  const some = Object.keys(had).filter((w) => lib.weapon(w)?.class !== 'store');
  const big = some.filter((w) => !['gun', 'flak'].includes(lib.weapon(w)?.class));
  const sum = (o) => (big.length ? big : some).reduce((n, w) => n + (o[w] ?? 0), 0);
  return sum(had) ? Math.min(1, sum(ammo) / sum(had)) : 1;
}
/** 這一型最近打過的那一段帶哪一套：玩家選的、電腦開的角色照推薦的、分隊照它自己寫的 */
function tookOf(run, file, lib, id, table) {
  for (const s of run.path.slice(0, -1).reverse()) {
    const S = s.kind === 'seg' && byId(file.segments, s.seg);
    if (!S) continue;
    const is = (r) => unitOf(file, S, run.arms, r) === id;
    const role = s.role && is(s.role) ? s.role : Object.keys(S.roles).find(is);
    if (role) return loadoutOf(table, run, file, role, role === s.role ? s.loadout : null, lib, id).loadout;
    const g = S.groups.find((x) => x.unit === id);
    if (g) return g.loadout ?? 'default';
  }
  return 'default';
}
/** 沒走過前段、用 ifSkipped 的：那幾格是檔案的寫法，要換 */
const unwalked = (c) => (c?.skipped ? { ...c, initial: readySome('開場狀態', c.initial ?? {}) } : c);
const raws = (T, run, group, k) => ({ ...T[run.arms]?.[group]?.[k], ...(run.rampage && run.arms === 'breakthrough' ? T.rampage?.[group]?.[k] : {}) });

function difficultyOf(run, file, raw, slots) {
  const D = file.byDifficulty?.[run.difficulty] ?? {};
  const enemy = clone(SKILL[run.difficulty]);
  for (const x of [D.ai, D.bySegment?.[raw.id]]) if (x) Object.assign(enemy, x, { attackers: { ...enemy.attackers, ...x.attackers }, decoy: { ...enemy.decoy, ...x.decoy } });
  if (run.rampage) {
    const k = (run.arms === 'historic' ? raw.rampage?.byArms?.historic?.attackersScale : undefined) ?? raw.rampage?.attackersScale ?? 1.5;
    for (const a of Object.keys(enemy.attackers)) enemy.attackers[a] = Math.min(slots.attackers[a], Math.ceil(enemy.attackers[a] * k));
  }
  return { level: run.difficulty, enemy, ally: clone(SKILL.normal) };
}
/** 無雙的進場表：總數乘好，沒寫的格子補好；史實無雙蓋掉寫得不一樣的 */
function entries(run, raw, S, groups) {
  const own = run.arms === 'historic' ? S.rampage?.byArms?.historic?.scale ?? {} : {};
  return (S.rampage?.scale ?? []).map((x) => {
    const names = list(x.group).flatMap((g) => S.sets[g] ?? [g]);
    const id = x.id ?? list(x.group)[0];
    const { group: _group, allowMain: _why, ...rest } = x;
    const wrote = raw.rampage.byArms?.historic?.scale?.[id] ?? {};
    const out = { ...rest, ...Object.fromEntries(Object.entries(own[id] ?? {}).filter(([k]) => k in wrote)), id, groups: names };
    out.base = x.base ?? groups.filter((g) => names.includes(g.id)).reduce((n, g) => n + g.count, 0);
    out.total = out.base * run.rampage;
    out.nextAt ??= Math.floor(out.liveMax / 3);
    // 進場點沒寫的，照那一群第一隊的
    const like = groups.find((g) => names.includes(g.id));
    const fill = (l) => l.map((p) => ({ hdg: like.hdg, speed: like.speed, ...p, at: lift(p.at, p.alt ?? (p.at[1] || first(like.at)[1])) }));
    if (Array.isArray(out.from)) out.from = fill(out.from);
    out.spots = fill(out.spots);
    return out;
  });
}
function envOf(file, raw, S) {
  const { time, date = file.date, ...rest } = S.env;
  const [h, m] = time.split(':').map(Number);
  return { ...rest, date, timeSec: h * 3600 + m * 60, moon: rest.moon ?? moonOf(date, time) };
}
function worldOf(raw, S, place, land) {
  const { radiusKm = 40, bounds = {}, ...rest } = S.world;
  const near = radiusKm < 30;
  const box = { follow: bounds.follow ?? null, warnKm: bounds.warnKm ?? (near ? radiusKm * 0.8 : 25), returnKm: bounds.returnKm ?? (near ? radiusKm * 0.9 : 30) };
  return {
    latLon: land?.latLon ?? null, ...rest, radiusKm, bounds: box, origin: raw.world.origin ? place.point(raw.world.origin) : [0, 0, 0],
    anchors: Object.fromEntries(Object.keys(place.all).map((n) => [n, place.one(n)])),
    areas: S.areas,
  };
}
