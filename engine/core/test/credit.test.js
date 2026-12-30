// 功勞歸屬（CAP-13；規定 10、21）：誰打的、為什麼、算誰的；連殺只算玩家親手的；誤擊與開火前看有沒有自己人。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of, unit, named, hands, finish, BUSY } from './lab.js';
import { SPECS, ARMS, SIT, SLOTS, group, setup, parts, direct, BEHAVIORS } from './fakes.js';
import { passBy } from '../credit.js';

const alone = { player: null, roles: [], goal: null, endWhen: { t: 1500 } }, T = setup().tables;
const quiet = { more: { ammo: {} } };
/** 換掉一種單位的行為：每一步先叫 `each(狀態, 第幾步)`，要報的事推進 `news` */
const acting = (kind, each) => { const B = BEHAVIORS[kind]; return parts({ behaviors: { ...BEHAVIORS, [kind]: { ...B, create: d => ({ ...B.create(d), n: 0, news: [], cause: '' }), step(s, c, w, i, k) { B.step(s, c, w, i, k); each(s, s.n++); }, pose(s, b) { B.pose(s, b); b.cause = s.cause; b.news.push(...s.news.splice(0)); } } } }); };
/** 一枚一定打中的彈：第幾步、誰射、射誰、哪一種 */
const RAMPAGE = { failAfterSec: 1200, usedSec: 0, refillSec: {}, respawnSec: 3, comboSec: 10, showCombo: true };

// ── 驗收：抽 100 個，by、cause 都不是空的
test('抽 100 個戰鬥事件（命中、擊落、分區、轉向、起火、沒爆）：by、cause 都不是空的；命中的都有投射記錄', () => {
  const KINDS = ['hit', 'miss', 'life', 'zone', 'ignite', 'forced-turn', 'sink-verdict', 'friendly-hit'], got = [], swift = { ...SPECS.hull, move: [{ kind: 'surface', params: { maxSpeed: 18, accel: 2, turnRate: 0.12 } }] };
  for (const [seed, dud] of [[7, 0.3], [11, 0]]) {
    const b = open({ ...BUSY(), groups: [...BUSY().groups, group('dodge', 'red', 'swift', [2500, 0, 2500], { speed: 15, order: { to: 'dodge', do: 'convoy', route: [[9000, 2500], [-9000, 2500]], zigzag: { rad: 1.2, periodSec: 12 } } }), group('dive', 'blue', 'jet', [0, 500, 3500], { count: 3, speed: 150, more: { loadout: 'fish', ammo: { gun: 90, egg: 4 } }, order: { to: 'dive', do: 'attack', target: 'bb' } }), group('fish', 'blue', 'jet', [2500, 90, 6000], { count: 2, speed: 120, more: { loadout: 'fish' }, order: { to: 'fish', do: 'attack', target: 'dodge' } })], seed, tables: { ...T, units: { ...SPECS, swift }, weapons: { ...ARMS, gun: { ...ARMS.gun, damage: { ...ARMS.gun.damage, igniteP: 1 } }, egg: { ...ARMS.egg, dud }, fish: { ...ARMS.fish, dud: dud / 3 } } }, events: [{ id: 'x', when: { t: 40 }, do: { blast: { at: 'post', power: 90, radiusM: 60 } } }] }), play = hands(seed, { ...SIT, unit: 10 }); got.push(...run(b, 240, play).filter(e => KINDS.includes(e.kind)));
  }
  got.push(...run(dodge(), 60).filter(e => KINDS.includes(e.kind)));
  assert.ok(got.length >= 100, String(got.length)); assert.ok(new Set(got.map(e => e.kind)).size >= 6, [...new Set(got.map(e => e.kind))].join()); const pick = Array.from({ length: 100 }, (_, i) => got[Math.floor(i * got.length / 100)]);
  for (const e of [...pick, ...got]) { assert.ok(e.by > 0, JSON.stringify(e)); assert.ok(typeof e.cause === 'string' && e.cause.length > 0, JSON.stringify(e)); if (e.kind === 'hit' && e.cause !== 'timeline') assert.ok(e.release && e.credit > 0, JSON.stringify(e)); }
});

// ── 逼退、躲魚雷
const dodge = (x = {}) => {
  // 一看到水裡有魚雷就轉開的船
  const B = BEHAVIORS.surface, P = parts({ behaviors: { ...BEHAVIORS, surface: { ...B, control(s, p, w) { const c = B.control(s, p, w); return { ...c, move: { ...c.move, turn: s.spec.dodges ? 1 : c.move.turn, throttle: 1 } }; } } } });
  const units = { ...SPECS, swift: { ...SPECS.hull, dodges: true, move: [{ kind: 'surface', params: { maxSpeed: 18, accel: 2, turnRate: 0.12 } }], weapons: [], loadouts: {} } };
  return open({ ...alone, tables: { ...T, units, weapons: { ...ARMS, fish: { ...ARMS.fish, damage: { kind: 'underwater', power: 0, holeM2: 0.01 } } } }, groups: [group('us', 'blue', 'jet', [0, 100, 2600], { hdg: 0, speed: 100, more: { ammo: { fish: 1 } }, order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', 'swift', [0, 0, 0], { speed: 15, hdg: 1.2 })], ...x }, P);
};
test('敵艦躲魚雷：轉向記在射的人，原因是水裡有魚雷', () => { const ev = run(dodge(), 60), shot = of(ev, 'fire').find(e => e.weapon === 'fish'), t = of(ev, 'forced-turn')[0]; assert.ok(shot && t); assert.deepEqual([t.who, t.by, t.credit, t.cause, t.weapon], [2, shot.who, shot.who, 'torpedo-in-water', 'fish']); assert.ok(Math.abs(t.data.deg) >= 30); });
test('沒有鎖定目標的魚雷，衝著誰去就算逼誰；往旁邊去的不算', () => {
  const s = (pos, vel) => ({ pos, vel }), u = (pos, vel) => ({ body: { pos, vel, box: { hi: [10, 10, 100] } } });
  assert.equal(passBy(s([0, -3, 2000], [0, 0, -25]), u([0, 0, 0], [0, 0, 0])), 0); assert.ok(passBy(s([0, -3, 2000], [25, 0, 0]), u([0, 0, 0], [0, 0, 0])) > 1000); assert.equal(passBy(s([0, -3, 2000], [0, 0, 25]), u([0, 0, 0], [0, 0, 0])), Infinity, '正在走遠'); assert.ok(passBy(s([0, -3, 2000], [0, 0, -25]), u([-800, 0, 0], [10, 0, 0])) < 60, '會撞在一起');
  const swim = { ...parts().weapons.torpedo, spawn(_w, a, _b, _aim, _r, x) { x.pos = [a.body.pos[0], -3, a.body.pos[2]]; x.vel = [0, 0, -25]; x.dies = 9000; } }, turner = { ...BEHAVIORS.surface, control: (m, p, w) => ({ ...BEHAVIORS.surface.control(m, p, w), move: { turn: 1, throttle: 1, climb: 0 } }) }, swift = { ...SPECS.hull, move: [{ kind: 'surface', params: { maxSpeed: 18, accel: 2, turnRate: 0.12 } }], weapons: [], loadouts: {} };
  const b = open({ tables: { ...T, units: { ...SPECS, swift }, weapons: { ...ARMS, egg: ARMS.fish } }, groups: [group('foe', 'red', 'swift', [0, 0, 0], { speed: 1, ...quiet }), group('far', 'red', 'swift', [2500, 0, 0], { speed: 1, ...quiet })], role: { start: { at: [0, 60, 1500], hdg: 0, speed: 60 } } }, { behaviors: { ...BEHAVIORS, surface: turner }, weapons: { ...parts().weapons, torpedo: swim } }); b.sit({ ...SIT, unit: 3 }); b.step(1); b.act('drop.main');
  assert.deepEqual(of(run(b, 30), 'forced-turn').map(e => [e.who, e.credit, e.cause, e.hand]), [[1, 3, 'torpedo-in-water', true]]);
});
test('水裡的魚雷逼著，後來的機槍不會把功勞搶走；魚雷沒了以後才換人', async () => {
  const { press, pressTag, PRESS_STEPS } = await import('../credit.js'), u = { press: null, body: { hdg: 1 } }, src = (by, cls, mine = false) => ({ by, credit: by, cls, weapon: cls, mine, hand: mine }); assert.equal(pressTag(u, 0), null);
  press(u, src(5, 'torpedo', true), 0); press(u, src(6, 'gun'), 30); assert.deepEqual(pressTag(u, 40), { by: 5, credit: 5, cause: 'torpedo-in-water', weapon: 'torpedo', hand: true }); press(u, src(6, 'gun'), PRESS_STEPS + 1); assert.deepEqual([pressTag(u, PRESS_STEPS + 1).credit, pressTag(u, PRESS_STEPS + 1).cause, u.press.helped], [6, 'under-fire', false]); assert.equal(pressTag(u, 5000), null, '太久了就不算');
  press(u, src(7, 'gun', true), PRESS_STEPS + 9); press(u, src(6, 'gun'), PRESS_STEPS + 12); assert.deepEqual([u.press.credit, u.press.helped], [6, true], '玩家也有份的記著');
});

// ── 沒了算誰的
/** 電腦照情報的編號打：記住藍方的情報清單，`ship()`＝裡面那艘船現在是幾號 */
let sees = /** @type {any[]} */ ([]); const ship = () => sees.find(c => c.type === 'ship')?.id ?? 0;
const SEES = B => ({ think(s, q, list, ...r) { if (list.some(c => c.type === 'ship')) sees = list; return B.think(s, q, list, ...r); } });
const foe = (x = {}) => ({ ...alone, groups: [group('a', 'blue', 'post', [900, 0, 0], quiet), group('b', 'blue', 'post', [-900, 0, 0], quiet), group('foe', 'red', 'hull', [0, 0, 0], quiet)], ...x });
test('自己撞下去、沒有人碰過它：by 是它自己、有原因、沒有功勞，不算擊落', () => {
  const b = open({ ...alone, groups: [group('foe', 'red', 'jet', [0, 500, 0], { speed: 100, ...quiet }), group('us', 'blue', 'post', [30000, 0, 0], quiet)], goal: { win: { 'shoot-down': { group: 'foe', atLeast: 1 } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, endWhen: { t: 30 } }, acting('fixed-wing', (s, n) => { if (n === 60) { s.life = 'dying'; s.cause = 'stall'; } }));
  const { ev, r } = finish(b); const l = of(ev, 'life'); assert.deepEqual(l.map(e => [e.data.life, e.by, e.cause, e.credit]), [['dying', 1, 'stall', undefined], ['gone', 1, 'stall', undefined]]); assert.notEqual(r.outcome, 'win'); assert.deepEqual([r.units[0].cause, r.units[0].credit, r.counts.foe.byPlayer, r.counts.foe.byAlly], ['stall', null, 0, 0]);
});
test('被追著打、自己撞下去的：by 是它自己，功勞給逼它的', () => {
  const P = acting('fixed-wing', (s, n) => { if (s.spec.weak && n === 240) { s.life = 'dying'; s.cause = 'crash'; } }), miss = { ...direct, spawn(w, a, b, aim, rng, s) { direct.spawn(w, a, b, aim, rng, s); s.pos[1] += 25; } };
  const b = open({ ...alone, tables: { ...T, units: { ...SPECS, weak: { ...SPECS.jet, weak: true } } }, groups: [group('us', 'blue', 'post', [0, 0, 300], { order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', 'weak', [0, 100, 0], { speed: 40, ...quiet })] }, { ...P, weapons: { ...P.weapons, gun: miss } }); const ev = run(b, 6), l = of(ev, 'life')[0]; assert.equal(of(ev, 'hit').length, 0); assert.deepEqual([l.by, l.credit, l.cause], [2, 1, 'crash']);
});
test('讓它沒救的那一個拿功勞，之後再補幾下的不搶；沒爆、打不穿的也不搶', () => {
  let hits = []; const P = acting('surface', (s, n) => { if (n === 100) s.life = 'doomed'; if (n === 300) { s.life = 'dying'; s.sinkClass = 'even'; } }), at = { 40: 1, 200: 2 };
  const gun = { ...direct, spawn(w, a, b, _aim, _r, s) { s.pos = [Math.sign(a.body.pos[0]) * 30, 5, 0]; s.vel = [-Math.sign(a.body.pos[0]) * 900, 0, 0]; s.dies = 60; } }; const B = P.behaviors.static; let step = 0;
  const post = { ...B, ...SEES(B), create: d => ({ ...B.create(d), me: Math.sign(d.at[0]) }), control(s, p, w) { const c = B.control(s, p, w); step = s.n = (s.n ?? 0) + 1; const who = at[step]; return { ...c, fire: (who === 1 && s.me > 0) || (who === 2 && s.me < 0) ? [{ weapon: 'gun', contact: ship() }] : [] }; } };
  const b = open({ ...foe(), groups: foe().groups.map(g => g.id === 'foe' ? g : { ...g, more: {} }) }, { ...P, behaviors: { ...P.behaviors, static: post }, weapons: { ...P.weapons, gun } }); const ev = run(b, 8); hits = of(ev, 'hit').map(e => e.by); assert.deepEqual(hits, [1, 2]);
  assert.deepEqual([...of(ev, 'life'), ...of(ev, 'sink-verdict')].map(e => [e.by, e.credit]), [[1, 1], [1, 1], [1, 1], [1, 1]].slice(0, of(ev, 'life').length + 1)); assert.equal(named(b, 'foe')[0].life === 'ok', false);
  const c = open({ ...foe({ tables: { ...T, weapons: { ...ARMS, gun: { ...ARMS.gun, dud: 1 } } } }), groups: foe().groups.map(g => g.id === 'foe' ? g : { ...g, more: {} }) }, { ...P, behaviors: { ...P.behaviors, static: post }, weapons: { ...P.weapons, gun } }); step = 0; const cv = run(c, 8); assert.deepEqual(of(cv, 'hit').map(e => [e.impact.result, e.cause]), [['dud', 'dud'], ['dud', 'dud']]); assert.deepEqual(of(cv, 'life').map(e => e.credit === undefined || e.credit === 1), of(cv, 'life').map(() => true));
});
test('先點著、後來燒掉：分區毀了算點火的人；別人在旁邊打別的地方不搶', () => {
  const P = acting('surface', (s, n) => { const z = s.zones.magazine; if (n === 200) { z.hp = 0; z.hpFrac = 0; z.state = 'destroyed'; } if (n === 260) { s.life = 'dying'; s.cause = 'cook-off'; } });
  const gun = { ...direct, spawn(w, a, _b, _aim, _r, s) { const x = Math.sign(a.body.pos[0]); s.pos = [x * 30, 5, x > 0 ? -80 : 60]; s.vel = [-x * 900, 0, 0]; s.dies = 60; }, onHit: (w, s) => ({ kind: 'blast', power: 1, radiusM: 0, igniteP: s.by === 1 ? 1 : 0 }) };
  const B = P.behaviors.static, post = { ...B, ...SEES(B), create: d => ({ ...B.create(d), me: Math.sign(d.at[0]), k: 0 }), control(s, p, w) { const c = B.control(s, p, w); s.k++; return { ...c, fire: (s.k === 30 && s.me > 0) || (s.k === 90 && s.me < 0) ? [{ weapon: 'gun', contact: ship() }] : [] }; } };
  const b = open({ ...foe(), groups: foe().groups.map(g => g.id === 'foe' ? g : { ...g, more: {} }) }, { ...P, behaviors: { ...P.behaviors, static: post }, weapons: { ...P.weapons, gun } }), ev = run(b, 6);
  assert.deepEqual(of(ev, 'hit').map(e => [e.by, e.data.zone]), [[1, 'magazine'], [2, 'turret-b']]); assert.deepEqual(of(ev, 'ignite').map(e => [e.data.zone, e.credit]), [['magazine', 1]]); const z = of(ev, 'zone').find(e => e.data.zone === 'magazine'); assert.deepEqual([z.data.state, z.by, z.credit], ['destroyed', 1, 1]); const l = of(ev, 'life')[0]; assert.deepEqual([l.by, l.credit, l.cause], [1, 1, 'cook-off']);
});
test('誘爆：行為模組報的事照發，算點火的人；波及旁邊那一艘也算他的', () => {
  const P = acting('surface', (s, n) => { if (s.spec.boom && n === 120) s.news.push({ kind: 'cookoff-start', zone: 'magazine', data: { zone: 'magazine', sec: 1 } }, { kind: 'chain', zone: 'magazine', data: { from: 'magazine', to: 'turret-a' } }); if (s.spec.boom && n === 180) { s.news.push({ kind: 'blast', zone: 'turret-a', at: [0, 5, -80], chargeKg: 900, hurt: { power: 400, radiusM: 200 } }, { kind: 'capsize', data: { side: 'port' } }); s.life = 'dying'; s.cause = 'cook-off'; } });
  const gun = { ...direct, spawn(_w, _a, _b, _aim, _r, s) { s.pos = [30, 5, -80]; s.vel = [-900, 0, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 1, radiusM: 0, igniteP: 1 }) };
  const b = open({ groups: [group('foe', 'red', 'boom', [0, 0, 0], quiet), group('near', 'red', 'hull', [150, 0, -80], quiet), group('mate', 'blue', 'hull', [-120, 0, -80], quiet)], tables: { ...T, units: { ...SPECS, boom: { ...SPECS.hull, boom: true } } }, role: { start: { at: [0, 900, 9000], hdg: 0, speed: 100 } } }, { ...P, weapons: { ...P.weapons, gun } }); b.sit({ ...SIT, unit: 4 }); b.step(30); b.act('fire.main'); b.step(1); b.act('fire.main', undefined, true); const ev = run(b, 6);
  for (const k of ['cookoff-start', 'chain', 'capsize']) assert.deepEqual(of(ev, k).map(e => [e.who, e.by, e.credit, e.hand]), [[1, 4, 4, true]], k); const x = of(ev, 'blast')[0]; assert.deepEqual([x.data.source, x.impact.chargeKg, x.impact.weapon, x.credit], ['cookoff', 900, 'cook-off', 4]); const hit = of(ev, 'hit').filter(e => e.cause === 'cook-off'); assert.deepEqual(hit.map(e => [e.target, e.credit]).sort(), [[2, 4], [3, 4]]); assert.ok(hit.every(e => e.release)); assert.deepEqual(of(ev, 'friendly-hit').map(e => e.target), [3], '炸到自己人也算點火的人'); assert.ok(of(ev, 'zone').some(e => e.target === 2 && e.credit === 4));
});
test('墜地、倒塌：有衝擊的資料給效果用', () => { const P = acting('fixed-wing', (s, n) => { if (n === 60) s.news.push({ kind: 'crash', data: { into: 'sea' }, massKg: 5000 }, { kind: 'collapse', data: { zone: 'wing' } }); }), b = open({ ...alone, groups: [group('foe', 'red', 'jet', [0, 500, 0], { speed: 100, ...quiet })] }, P), ev = run(b, 3); assert.deepEqual([of(ev, 'crash')[0].impact.massKg, of(ev, 'crash')[0].impact.mat, of(ev, 'collapse')[0].impact.medium, of(ev, 'crash')[0].by], [5000, 'water', 'ground', 1]); });

// ── 時間表
test('時間表炸的、改的：原因是時間表，不算任何人的功勞', () => {
  const b = open({ ...alone, groups: [group('foe', 'red', 'hull', [0, 0, 0], quiet)], events: [{ id: 'a', when: { t: 1 }, do: { zone: 'foe', set: { engine: 'destroyed' } } }, { id: 'b', when: { t: 2 }, do: { blast: { at: 'foe', power: 90, radiusM: 60, chargeKg: 40 } } }] }), ev = run(b, 4); const l = [...of(ev, 'zone'), ...of(ev, 'hit')]; assert.ok(l.length >= 3); assert.ok(l.every(e => e.by === 1 && e.cause === 'timeline' && e.credit === undefined), JSON.stringify(l));
});
test('漸變的頭尾：第一步還沒變、最後一步剛好到、之後不再動；同一格再改一次從現在的樣子接著變', () => {
  const b = open({ ...alone, env: { sea: 0, visibilityKm: 40, light: 1 }, groups: [group('foe', 'red', 'hull', [0, 0, 0], quiet)], events: [{ id: 'a', when: { t: 1 }, do: { env: { light: 0 }, overSec: 2 } }, { id: 'b', when: { t: 5 }, do: [{ env: { light: 1 }, overSec: 1 }] }] }), at = []; const seen = n => { while (b.clock.step < n) { b.step(1); at[b.clock.step] = b.snapshot().env.light; } return at[n]; };
  assert.equal(seen(60), 1); assert.ok(seen(121) > 0.4 && at[121] < 0.6, String(at[121])); assert.ok(seen(181) < 1e-9 && at[179] > 0); assert.equal(seen(299), 0); assert.ok(Math.abs(seen(361) - 1) < 1e-9); assert.equal(seen(420), 1); for (let i = 62; i < 181; i++) assert.ok(at[i] <= at[i - 1], String(i));
});
test('延遲的爆炸：時間到才炸，剛好那一步；收場那一刻還沒到的不炸；存了還原照樣炸', () => {
  const x = { ...alone, groups: [group('foe', 'red', 'hull', [0, 0, 0], quiet)], events: [{ id: 'a', when: { t: 1 }, do: { blast: { at: 'foe', power: 9, radiusM: 30, delaySec: 2.5 } } }, { id: 'b', when: { t: 1 }, do: { blast: { at: 'foe', power: 9, radiusM: 30, delaySec: 60 } } }], goal: { win: { sink: { group: 'foe', atLeast: 1 } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, endWhen: { t: 10 } }, b = open(x); const first = run(b, 2); assert.equal(of(first, 'blast').length, 0); const c = b.core.restoreBattle(b.save(), b.rules);
  for (const v of [b, c]) { const ev = finish(v).ev; assert.deepEqual(of(ev, 'blast').map(e => e.step), [210]); assert.deepEqual(of(ev, 'hit').map(e => e.step), [210]); } assert.equal(b.hash(), c.hash());
});

// ── 連殺
const combo = b => b.snapshot().rampage.combo.count;
/** 玩家停在空中，一扣扳機就打掉現在鎖定的那一個 */
const RANGE = (x = {}) => { const kill = { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 40, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 999, radiusM: 0 }) }; return open({ rampage: RAMPAGE, slots: SLOTS, role: { start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }, ...x }, { weapons: { ...parts().weapons, gun: kill } }); };
const shoot = (b, i) => { b.act('target.pick', { unit: i }); b.act('fire.main'); b.step(1); b.act('fire.main', undefined, true); b.step(20); };
test('連殺：玩家親手打掉一個加一個，10 秒沒接上從頭算；友軍打掉的不加也不斷', () => {
  const b = RANGE({ groups: [group('p', 'red', 'post', [0, 0, 0], { count: 5, ...quiet, at: [0, 1, 2, 3, 4].map(i => [i * 300, 0, 0]) }), group('ally', 'blue', 'post', [600, 0, 700])] }); b.sit({ ...SIT, unit: 7 }); b.step(1); shoot(b, 1); assert.equal(combo(b), 1); shoot(b, 2); assert.equal(combo(b), 2);
  b.command({ to: 'ally', do: 'attack', target: 'p' }); const ev = []; while (b.clock.step < 600 && !of(ev, 'life').some(e => e.credit === 6)) { b.step(1); ev.push(...b.drain()); } assert.ok(of(ev, 'life').some(e => e.credit === 6), '友軍打掉了'); assert.equal(combo(b), 2); const left = named(b, 'p').filter(u => u.life === 'ok').map(u => u.id); assert.ok(left.length); b.command({ to: 'ally', do: 'hold', at: [600, 0, 700] }); shoot(b, left[0]); assert.equal(combo(b), 3); run(b, 11); assert.equal(combo(b), 0);
});
test('連殺：交給自動砲手的不算；一次打掉三個就加三個；主砲塔也算一個', () => {
  const b = RANGE({ groups: [group('p', 'red', 'post', [0, 0, 0], { count: 2, ...quiet, at: [[0, 0, 0], [300, 0, 0]] }), group('bb', 'red', 'hull', [5000, 0, 0], quiet)] }); b.sit({ ...SIT, unit: 4 }); b.step(1); shoot(b, 3); assert.equal(combo(b), 0, '打壞艦橋不算'); b.act('auto', 'guns'); b.step(1); for (let i = 0; i < 240 && named(b, 'p').some(u => u.life === 'ok'); i++) b.step(5); assert.equal(named(b, 'p').filter(u => u.life !== 'ok').length, 0);
  const wide = { ...parts().weapons, gun: { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], 40, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 999, radiusM: 60 }) } };
  const d = open({ rampage: RAMPAGE, role: { start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }, groups: [group('p', 'red', 'post', [0, 0, 0], { count: 3, ...quiet, at: [[0, 0, 0], [12, 0, 0], [24, 0, 0]] })] }, { weapons: wide }); d.sit({ ...SIT, unit: 4 }); d.step(1); shoot(d, 2); assert.equal(combo(d), 3);
  const aft = { ...parts().weapons, gun: { ...wide.gun, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], 60, p[2] - 60]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 999, radiusM: 0 }) } }; const e = open({ rampage: RAMPAGE, role: { start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }, groups: [group('bb', 'red', 'hull', [0, 0, 0], quiet)] }, { weapons: aft }); e.sit({ ...SIT, unit: 2 }); e.step(1); shoot(e, 1); assert.equal(unit(e, 1).zones['turret-a'].state, 'destroyed'); assert.equal(combo(e), 1, '船還在，砲塔算一個');
});

test('連殺：自動防空打掉的不算，玩家同一時間自己打的照算', () => {
  const kill = { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 40, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 999, radiusM: 0 }) }, aa = { ...SPECS.jet, weapons: [{ weapon: 'gun', range: 1, ai: false }, { weapon: 'egg', range: 1, ai: false }, { weapon: 'burst', range: 2e4 }] };
  const b = open({ rampage: RAMPAGE, tables: { ...T, units: { ...SPECS, jet: aa }, weapons: { ...ARMS, burst: { ...ARMS.gun, class: 'flak', rpm: 60 } } }, role: { start: { at: [0, 900, 9000], hdg: 0, speed: 100 }, order: { to: 'pilot', do: 'attack', target: 'p' }, more: { ammo: { gun: 99, burst: 2 } } }, groups: [group('p', 'red', 'post', [0, 0, 0], { count: 4, ...quiet, at: [0, 1, 2, 3].map(i => [i * 300, 0, 0]) })] }, { weapons: { ...parts().weapons, gun: kill, flak: { ...kill, onHit: () => ({ kind: 'blast', power: 999, radiusM: 30 }) } } });   // 自動的照情報估計的位置打，差幾公尺
  b.sit({ ...SIT, unit: 5 }); b.step(1); b.act('auto', 'aa'); const ev = run(b, 4), auto = of(ev, 'life').filter(e => e.weapon === 'burst' && e.data.life === 'dying'); assert.equal(auto.length, 2); assert.ok(auto.every(e => e.by === 5 && e.credit === 5 && !e.hand)); assert.equal(combo(b), 0); shoot(b, named(b, 'p').find(u => u.life === 'ok').id); assert.equal(combo(b), 1);
});

// ── 開火前看有沒有自己人
test('電腦開火前：射線 3 度內有自己人擋著就不開，讓開了才開；玩家自己扣的不攔', () => {
  const go = x => of(run(open({ ...alone, groups: [group('us', 'blue', 'post', [0, 0, 1500], { order: { to: 'us', do: 'attack', target: 'foe' } }), group('mate', 'blue', 'track', [x, 0, 700], quiet), group('foe', 'red', 'post', [0, 0, 0], quiet)] }), 3), 'fire').length;
  assert.equal(go(0), 0); assert.equal(go(35), 0, '2.5 度'); assert.ok(go(80) > 0, '5.7 度'); assert.ok(of(run(open({ ...alone, groups: [group('us', 'blue', 'post', [0, 0, 1500], { order: { to: 'us', do: 'attack', target: 'foe' } }), group('mate', 'blue', 'track', [0, 0, -300], quiet), group('foe', 'red', 'post', [0, 0, 0], quiet)] }), 3), 'fire').length > 0, '在目標後面的不算擋');
  const c = open({ groups: [group('mate', 'blue', 'post', [0, 0, 1000], quiet), group('foe', 'red', 'post', [0, 0, 0], quiet)], role: { start: { at: [0, 40, 2000], hdg: 0, speed: 30 } } }); c.sit({ ...SIT, unit: 3 }); c.step(1); c.act('target.pick', { unit: 2 }); c.act('fire.main'); assert.ok(of(run(c, 1), 'fire').length > 0);
});
for (const [f, hurt, told] of [['off', false, 0], ['warn', true, 1], ['penalty', true, 1]]) test(`誤擊 ${f}：命中照演，${hurt ? '傷害照算、說得出是誰' : '不受傷'}`, () => {
  const kill = { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 40, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 20, radiusM: 30, igniteP: 1 }) }; const b = open({ groups: [group('own', 'blue', 'post', [0, 0, 0], { count: 2, at: [[0, 0, 0], [15, 0, 0]], ...quiet }), group('foe', 'red', 'hull', [9000, 0, 0], quiet)], rules: { friendlyFire: f, friendlyId: 'always' } }, { weapons: { ...parts().weapons, gun: kill } }); b.sit({ ...SIT, unit: 4 }); b.step(1); shoot(b, 1); const ev = b.drain(), hit = of(ev, 'hit');
  assert.deepEqual(hit.map(e => e.target), [1, 2], '波及的也照同一條規則'); assert.ok(hit.every(e => e.by === 4 && (e.cause === 'friendly-off') === (f === 'off'))); assert.equal(unit(b, 1).zones.gun.hp < 1, hurt); assert.equal(unit(b, 2).zones.gun.hp < 1, hurt); assert.equal(of(ev, 'friendly-hit').length, told * 2); assert.equal(of(ev, 'ignite').length > 0, hurt);
});

// ── 自己出事：先給正在逼它的，不給很久以前擦到它的
/** 每一座火點第幾步開一次火：`{ 分隊: [第幾步, 武器] }`；船在第 `die` 步自己出事 */
const accident = (plan, die, cause = 'collision', life = 'dying') => {
  const P = acting('surface', (s, n) => { if (n === die) { s.life = life; s.cause = cause; } }), B = BEHAVIORS.static;
  const post = { ...B, ...SEES(B), create: d => ({ ...B.create(d), at0: d.at[0], n: 0 }), control(s, p, w) { const c = B.control(s, p, w), [at, weapon] = plan[s.at0 > 0 ? 'a' : 'b'] ?? []; return { ...c, fire: s.n++ === at ? [{ weapon, contact: ship() }] : [] }; } };
  const gun = { ...direct, canFire: undefined, spawn(_w, a, _b, _aim, _r, s) { const k = Math.sign(a.body.pos[0]); s.pos = [k * 30, 5, 0]; s.vel = [-k * 900, 0, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 1, radiusM: 0 }) }, torpedo = { ...parts().weapons.torpedo, canFire: undefined, spawn(_w, a, _b, _aim, _r, s) { const k = Math.sign(a.body.pos[0]); s.pos = [k * 1000, -3, 130]; s.vel = [-k * 20, 0, 0]; s.dies = 9999; } };
  const b = open({ ...foe(), goal: { win: { sink: { group: 'foe', atLeast: 9 } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, endWhen: { t: 60 }, groups: foe().groups.map(g => g.id === 'foe' ? g : { ...g, more: {} }), tables: { ...T, units: { ...SPECS, post: { ...SPECS.post, loadouts: { default: [{ store: 'gun', count: 9 }, { store: 'fish', count: 9 }] } } } } }, { behaviors: { ...P.behaviors, static: post }, weapons: { ...P.weapons, gun, torpedo } });
  const ev = run(b, (die + 60) / 60); return { b, ev, life: of(ev, 'life')[0] };
};
test('躲魚雷躲到撞上：功勞記在射魚雷的人，不是之前擦到它的；原因是撞上，結算寫的一樣', () => {
  for (const [plan, who] of [[{ a: [6, 'gun'], b: [900, 'fish'] }, 2], [{ b: [6, 'gun'], a: [900, 'fish'] }, 1], [{ b: [900, 'fish'] }, 2]]) {
    const { b, ev, life } = accident(plan, 1500); assert.equal(of(ev, 'hit').length, plan.a && plan.b ? 1 : 0); assert.deepEqual([life.by, life.credit, life.cause, life.weapon], [3, who, 'collision', 'fish']);
    const u = finish(b, 1600).r.units[2]; assert.deepEqual([u.by, u.credit, u.cause], [3, who, 'collision']);
  }
});
test('自己出事、沒有人在逼它：算最後打傷它的，原因照樣是撞上；被打沉、燒沉、進水沉的照舊算打的人', () => {
  assert.deepEqual((l => [l.by, l.credit, l.cause])(accident({ a: [6, 'gun'] }, 1500).life), [3, 1, 'collision']);
  for (const how of ['', 'gun', 'flood']) assert.deepEqual((l => [l.by, l.credit, l.cause])(accident({ a: [6, 'gun'], b: [900, 'fish'] }, 1500, how).life), [1, 1, 'gun'], how || '沒寫');
});

// ── 撞擊也走傷害接口
test('撞上去：算撞的那一個，原因是撞擊，分區照樣扣；撞沉了也算它的', () => {
  const P = acting('surface', (s, n) => { if (s.spec.rams && n === 60) s.news.push({ kind: 'ram', at: [0, 2, 60], data: { target: 2 }, massKg: 2e6, hurt: { power: 60, holeM2: 3 } }); if (!s.spec.rams && n === 62) s.life = 'dying'; });
  const b = open({ ...alone, tables: { ...T, units: { ...SPECS, ram: { ...SPECS.hull, rams: true } } }, groups: [group('us', 'blue', 'ram', [0, 0, 130], quiet), group('foe', 'red', 'hull', [0, 0, 0], quiet)] }, P), ev = run(b, 3), h = of(ev, 'hit');
  assert.deepEqual(h.map(e => [e.target, e.by, e.credit, e.cause, e.impact.weapon, e.impact.massKg]), [[2, 1, 1, 'ram', 'ram', 2e6]]); assert.ok(Object.values(b.save() && unit(b, 2).zones).some(z => z.hpFrac < 1)); assert.deepEqual((l => [l.by, l.credit, l.cause])(of(ev, 'life')[0]), [1, 1, 'ram']);
});

test('致命傷帶得出細節；被旁邊那一艘的爆炸點著的，寫得出從哪一艘燒過來', () => {
  const why = { counterFloodLeftM3: 0, side: 'port', etaSec: 90 }, P = acting('surface', (s, n) => { if (s.spec.bomb && n === 60) s.news.push({ kind: 'blast', chargeKg: 100, at: [0, 5, 0], hurt: { power: 5, radiusM: 200, igniteP: 1 } }); if (s.spec.bomb && n === 90) s.life = 'doomed'; }), S0 = P.behaviors.surface;
  const go = (swap = false) => { const us = [group('x', 'red', 'boom', [0, 0, 0], quiet), group('y', 'red', 'hull', [60, 0, 0], quiet)]; return run(open({ ...alone, tables: { ...T, units: { ...SPECS, boom: { ...SPECS.hull, bomb: true } } }, groups: swap ? us.reverse() : us }, { ...P, behaviors: { ...P.behaviors, surface: { ...S0, pose(s, b) { S0.pose(s, b); b.why = why; } } } }), 3); };
  assert.deepEqual(of(go(), 'life').map(e => [e.who, e.data.life, e.data.why]), [[1, 'doomed', why]]); assert.deepEqual(of(go(), 'ignite').filter(e => e.who === 2).map(e => e.data.from), [1]); assert.deepEqual(of(go(true), 'ignite').filter(e => e.who === 1).map(e => e.data.from), [2]);
});

// ── 連殺：船上的砲座
test('連殺：船上的主砲塔、機砲各算一個，飛行甲板、艦橋、車上的砲塔不算；畫面和條件 streak 數的一樣', () => {
  const go = (kind, cls = 'hull') => { const zones = [{ zone: 'a', kind, z: -60, hp: 10 }, { zone: 'b', kind: 'hull', z: 60, hp: 999 }], aft = { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 60, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 20, radiusM: 0, local: [0, 0, -60] }) };
    const b = open({ rampage: RAMPAGE, tables: { ...T, units: { ...SPECS, foe: { ...SPECS[cls], hp: undefined, zones } } }, role: { start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }, groups: [group('foe', 'red', 'foe', [0, 0, 0], { count: 2, ...quiet, at: [[0, 0, 0], [500, 0, 0]] })], goal: { win: { streak: { group: 'foe', count: 2 } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, endWhen: { t: 5 } }, { weapons: { ...parts().weapons, gun: aft } });
    b.sit({ ...SIT, unit: 3 }); b.step(1); shoot(b, 1); shoot(b, 2); const n = combo(b); return [n, finish(b, 10).r.outcome]; };
  for (const k of ['turret', 'gun', 'aa']) assert.deepEqual(go(k), [2, 'win'], k); for (const k of ['flightdeck', 'bridge']) assert.deepEqual(go(k), [0, 'lose'], k); assert.deepEqual(go('gun', 'track'), [0, 'lose'], '車上的砲');
});

// ── 開火前量到外殼
test('電腦開火前量到自己人的外殼：長船橫在前面，中心偏開也不開；打一塊地方的一樣會看', () => {
  const go = (x, order, z = 700) => of(run(open({ ...alone, tables: { ...T, units: { ...SPECS, tall: { ...SPECS.post, size: { lo: [-1, 0, -1], hi: [1, 6, 1] } } } }, groups: [group('us', 'blue', 'tall', [0, 0, 1500], { order: { to: 'us', ...order } }), group('mate', 'blue', 'hull', [x, 0, z], { hdg: Math.PI / 2, ...quiet }), group('foe', 'red', 'post', [0, 0, 0], quiet)] }), 3), 'fire').length;
  const at = { do: 'attack', target: 'foe' }, area = { do: 'attack-area', at: [0, 0, 0] };
  for (const o of [at, area]) { for (const x of [0, 60, 90, 130]) assert.equal(go(x, o), 0, `${o.do} 偏 ${x}`); assert.ok(go(160, o) > 0, `${o.do} 讓開了`); assert.ok(go(0, o, -300) > 0, `${o.do} 在後面`); }
});
test('同一步兩枚彈從旁邊飛過，算誰在逼它：照射的人在哪裡，不看編號', () => {
  const graze = { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0] + 40, p[1] + 60, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 0, radiusM: 0 }) }, P = acting('surface', (s, n) => { if (n === 120) { s.life = 'dying'; s.cause = 'aground'; } });
  const B = P.behaviors.static, once = { ...B, ...SEES(B), create: d => ({ ...B.create(d), k: 0 }), control: (s, p, w) => ({ ...B.control(s, p, w), fire: s.k++ === 60 ? [{ weapon: 'gun', contact: ship() }] : [] }) };
  for (const l of [['w', 'e'], ['e', 'w']]) { const b = open({ ...alone, tables: { ...T, units: SPECS }, groups: [...l.map(n => group(n, 'blue', 'post', [n === 'e' ? 900 : -900, 0, 0])), group('foe', 'red', 'hull', [0, 0, 0], quiet)] }, { ...P, behaviors: { ...P.behaviors, static: once }, weapons: { ...parts().weapons, gun: graze } }), ev = run(b, 4); assert.equal(of(ev, 'fire').length, 2); assert.equal(of(ev, 'hit').length, 0); assert.equal(unit(b, of(ev, 'life')[0].credit).group, 'e', l.join()); }
});
test('火蔓延到別區：算最早點火的人，不算後來打到它的', () => {
  const P = acting('surface', (s, n) => { if (n === 60) s.zones['turret-b'].fire = 1; if (n === 180) { s.news.push({ kind: 'chain', zone: 'turret-b', data: { to: 'turret-a' } }); s.zones['turret-a'].fire = 1; } }), shot = { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 60, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 1, radiusM: 0 }) }, B = P.behaviors.static;
  const turn = { ...B, ...SEES(B), create: d => ({ ...B.create(d), k: 0 }), control: (s, p, w) => ({ ...B.control(s, p, w), fire: s.k++ === s.spec.when ? [{ weapon: 'gun', contact: ship() }] : [] }) }, post = when => ({ ...SPECS.post, when });
  const ev = run(open({ ...alone, tables: { ...T, units: { ...SPECS, one: post(50), two: post(110) } }, groups: [group('first', 'blue', 'one', [900, 0, 0]), group('second', 'blue', 'two', [-900, 0, 0]), group('foe', 'red', 'hull', [0, 0, 0], quiet)] }, { ...P, behaviors: { ...P.behaviors, static: turn }, weapons: { ...parts().weapons, gun: shot } }), 5);
  assert.deepEqual(of(ev, 'hit').map(e => e.by), [1, 2]); assert.deepEqual(of(ev, 'ignite').map(e => [e.data.zone, e.credit]), [['turret-b', 1], ['turret-a', 1]]);
});
test('逼退的條件寫了「正在打誰」：核心自己記，行為模組不用交真的單位；打的是別人的不算', () => {
  const go = (attacking, target) => { const b = dodge({ player: setup().player, roles: [{ ...setup().roles[0], start: { at: [9000, 600, 9000], hdg: 2, speed: 160 } }], goal: { win: { 'forced-turn': { group: 'foe', attacking, atLeast: 1 } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, endWhen: { t: 60 },
    groups: [group('us', 'blue', 'jet', [0, 100, 2600], { hdg: 0, speed: 100, more: { ammo: { fish: 1 } }, order: { to: 'us', do: 'attack', target: 'foe' } }), group('foe', 'red', 'swift', [0, 0, 0], { speed: 15, hdg: 1.2, ...(target ? { order: { to: 'foe', do: 'attack', target } } : {}) }), group('cv', 'blue', 'deck', [0, 0, -4000], quiet), group('dd', 'blue', 'deck', [-1500, 0, -4000], quiet)] }), { ev, r } = finish(b, 90), t = of(ev, 'forced-turn').filter(e => e.who === 2); assert.ok(t.length); return [r.outcome, t[0].data.attacking ?? 0]; };
  assert.deepEqual([go('cv', 'cv'), go('cv', 'dd'), go('dd', 'dd'), go('cv', null)], [['win', 3], ['lose', 4], ['win', 4], ['lose', 0]]);
});
