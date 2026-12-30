// 每一方以為每個單位怎麼了（engine/core/known.js），與找目標的規則，接起來真的打。逐格的在 engine/core/test/lost.test.js，亂數的在 blind.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, eye, radar, UNITS, quiet, group, setup } from './kit.js';
import { BEHAVIORS, SIT, setup as coreSetup } from '../../core/test/fakes.js';
import { fromSave } from '../../core/save.js';
import { of, unit, named } from '../../core/test/lab.js';
import { busy, many, peek, play, story } from './blind.mjs';

const T = setup().tables, ARM = { gun: { ...T.weapons.gun, maxM: 9000, rpm: 30, damage: { kind: 'blast', power: 0, radiusM: 0 } } }, ammo = { more: { ammo: { gun: 9000 } } };
/** 第幾步沉由兵器表的 `sinkAt` 決定；`lamp`＝同一種，在右邊（x > 0）的才沉 */
const drown = B => ({ ...B, create: d => ({ ...B.create(d), n: 0 }), step(s, c, ...r) { B.step(s, c, ...r); s.n++; if (s.n === s.spec.sinkAt || (s.spec.sinkRight === s.n && s.pos[0] > 0)) s.life = 'dying'; } }), SINK = { behaviors: { ...BEHAVIORS, surface: drown(BEHAVIORS.surface), static: drown(BEHAVIORS.static) } };
const SHIP = { ...UNITS.hull, zones: [], weapons: [{ weapon: 'gun', range: 9000 }], sensors: [eye()], move: [{ kind: 'surface', params: { maxSpeed: 40, accel: 4, turnRate: 0.4 } }] }, IT = { ...UNITS.hull, zones: [], weapons: [], sensors: [], move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }] }, BOTH = { ...SHIP, sensors: [eye(), radar()] };
const me = (order, x = {}) => group('me', 'red', 'ship', [0, 0, 0], { ...ammo, order: { to: 'me', do: 'attack', ...order }, ...x }), foe = (id, at, x = {}) => group(id, 'blue', 'it', at, { ...quiet, ...x }), smoke = (at, t, lifeSec) => ({ id: 's' + t, when: { t }, do: { area: { id: 's' + t, kind: 'smoke', at, radiusM: 900, topM: 3000, blocks: ['eye', 'radar'], lifeSec } } });
const play1 = (groups, sec, x = {}) => { const { units, events = [], ...rest } = x, b = open({ weapons: ARM, relations: [['blue', 'red', 'enemy']], world: { radiusKm: 60, bounds: {}, anchors: {} }, units: { ship: SHIP, it: IT, ...units }, groups, events, ...rest }, SINK), ev = run(b, sec), at = id => of(ev, 'fire').filter(e => e.who === 1 && unit(b, e.target)?.group === id).length; return { b, ev, at, said: of(ev, 'order-state').filter(e => e.who === 1).map(e => [Math.round(e.step / 60), e.data.why]).filter(e => e[1] !== 'given') }; };

test('目標活著，路上遇到長得一樣的、只有雷達光點的：看過了就回去找真的那一艘，最後打得到', () => {
  const neutral = (at, x = {}) => group('n', 'green', 'it', at, { ...quiet, ...x });
  assert.ok(play1([me({ target: 'a' }), foe('a', [0, 0, -18000]), foe('b', [5000, 0, 0])], 900).at('a') > 50, '旁邊有同型的敵船');
  assert.ok(play1([me({ target: 'a' }), foe('a', [0, 0, -18000]), neutral([5000, 0, 0])], 900).at('a') > 50, '旁邊有同型的中立船');
  assert.ok(play1([me({ target: 'a' }), foe('a', [0, 0, -9000]), neutral([6500, 0, 3000])], 900, { events: [smoke([0, 0, -9000], 30, 100)] }).at('a') > 50, '躲進煙裡一陣子，另一邊有同型的中立船');
  for (const standing of [null, { to: 'me', do: 'hold', at: [500, 0, 500] }]) { const r = play1([me({ target: 'a' }, { standing }), foe('a', [0, 0, -25000]), group('p', 'green', 'jet', [0, 900, 14000], { ...quiet, speed: 100, order: { to: 'p', do: 'patrol', area: { at: [0, 0, 14000], r: 4000 }, alt: 900 } })], 1000, { units: { ship: BOTH, jet: { ...UNITS.jet, weapons: [], sensors: [] } } }); assert.ok(r.at('a') > 50, `中立飛機在反方向繞：${r.at('a')}`); }
});
test('目標在看不到的地方沉了：看過了就去打下一隊，不會停在那裡；也不會說目標沒了', () => {
  for (const ifTargetGone of ['next', 'leave', undefined]) { const r = play1([me({ target: 'a', ifTargetGone }), group('a', 'blue', 'sinks', [0, 0, -14000], quiet), foe('c', [15000, 0, 0])], 1200, { units: { sinks: { ...IT, sinkAt: 60 } } }); assert.deepEqual(r.said, [], String(ifTargetGone)); assert.ok(r.at('c') > 50, `${ifTargetGone}：${r.at('c')} 發`); }
});
/** 左右兩艘看起來一樣，右邊那一艘 30 秒沉；`flip`＝目標真的是哪一艘 */
const pair = (flip, d, more = {}, kinds = ['it', 'it']) => { const b = open({ weapons: ARM, relations: [['blue', 'red', 'enemy']], units: { fort: { ...UNITS.post, zones: [], weapons: [], sensors: [eye()] }, it: { ...IT, sinkRight: 1800 }, odd: { ...IT, sinkRight: 1800 } }, groups: [group('me', 'red', 'fort', [0, 0, 0], { ...quiet, order: { to: 'me', do: 'attack', target: 'a', ...more } }), group('a', 'blue', kinds[0], [flip ? 800 : -800, 0, -d], quiet), group('b', 'blue', kinds[1], [flip ? -800 : 800, 0, -d], quiet)] }, SINK), ev = run(b, 60); return [...of(ev, 'order-state').filter(e => e.who === 1).map(e => [e.step, e.data]), ...of(ev, 'leave').map(e => e.step)]; };
test('分不出是哪一艘，就不知道沉的是不是目標；靠近認清楚、或那一種只有目標那一隊在用，才知道', () => {
  for (const d of [8000, 6000]) for (const more of [{}, { ifTargetGone: 'leave' }]) { const [x, y] = [pair(false, d, more), pair(true, d, more)]; assert.deepEqual(x, y, `${d} 公尺`); assert.equal(x.filter(l => l[1]?.why === 'target-gone').length, 0); }
  assert.equal(pair(true, 2500).filter(l => l[1]?.why === 'target-gone').length, 1, '看得清楚'); assert.equal(pair(false, 2500).length, 0); assert.equal(pair(true, 6000, {}, ['odd', 'it']).filter(l => l[1]?.why === 'target-gone').length, 1, '只有它用那一種'); assert.equal(pair(true, 8000, {}, ['odd', 'it']).length, 0, '光點看不出是哪一種');
});
test('同一隊少了一個、看不出是哪一個：接下來去哪裡找，和真的少的是哪一個無關', () => {
  const at = [[-3000, 0, -6000], [3000, 0, -6000]], keys = at.map(p => `${p[0]},${p[2]}`), s = { ...story(0), kind: 'ship', sensors: 'eye', id: 'always', drone: null, cv: null, ships: [{ id: 'a', side: 'blue', type: 'one', at, go: null, dead: false, late: 0 }], smokes: [{ at: at[1], t: 15, life: 500 }], order: { do: 'attack', target: 'a' }, standing: null, sec: 200, sinks: [{ key: keys[0], t: 8 }, { key: keys[1], t: 0 }] }, r = play(s);
  assert.ok(r.log.some(l => l[0] === 'see' && l[1].includes('"suspect"') && l[1].includes('[true,null,true]')), '看著一艘沉、認得出是哪一種'); assert.ok(unit(r.b, 1).pos[2] < -1500, '接著去找');
  assert.equal(peek(r.log, { ...s, sinks: [{ key: keys[0], t: 0 }, { key: keys[1], t: 8 }], acts: [{ t: 0, do: 'swap', a: keys[0], b: keys[1] }] }), '');
});

test('看著那一隊少了一個，說不出是哪一個；之後才下命令去打：去哪裡找，和真的少的是哪一個無關', () => {
  const at = [[-3000, 0, -6000], [3000, 0, -6000]], keys = at.map(p => `${p[0]},${p[2]}`), go = flip => play({ ...story(0), kind: 'ship', sensors: 'eye', id: 'always', drone: null, cv: null, ships: [{ id: 'a', side: 'blue', type: 'one', at, go: null, dead: false, late: 0 }], smokes: [{ at: at[1], t: 15, life: 500 }], order: { do: 'hold', at: [0, 0, 0] }, standing: null, sec: 90, sinks: [{ key: keys[flip ? 1 : 0], t: 8 }], acts: flip ? [{ t: 0, do: 'swap', a: keys[0], b: keys[1] }] : [] }, { each(b, step) { if (step === 2400) assert.equal(b.command({ to: 'me', do: 'attack', target: 'a' }), ''); } });
  const [x, y] = [go(false), go(true)]; assert.deepEqual(y.log.filter(l => l[0] === 'do'), x.log.filter(l => l[0] === 'do')); assert.ok(unit(x.b, 1).pos[2] < -500, '有去找');
});

// ── 母艦
const CV = { ...UNITS.deck, zones: [], sensors: [], carries: [{ what: 'jet', count: 2, intervalSec: 2, exit: 'deck' }] }, JET = { ...UNITS.jet, zones: [], weapons: [], sensors: [] };
/** 紅方打艦載機。`sinkAt`＝母艦第幾步沉；`up`＝第幾秒放飛；`hide`＝母艦一直在煙裡 */
function deck(order, { sinkAt = 0, up = 0, hide = false, sec = 60, to = [20000, 900, -2500], units = {} } = {}) {
  const b = open({ weapons: ARM, relations: [['blue', 'red', 'enemy']], units: { fort: { ...UNITS.post, zones: [], weapons: [], sensors: [eye()] }, cv: { ...CV, sinkAt }, jet: JET, ...units }, groups: [group('me', 'red', 'fort', [0, 0, 0], { ...quiet, order: { to: 'me', do: 'attack', target: 'air', ...order } }), group('cv', 'blue', 'cv', [0, 0, -2500], quiet), group('air', 'blue', 'jet', [0, 0, -2500], { count: 2, speed: 120, enter: 'event', more: { aboard: 'cv', ammo: {} }, order: { to: 'air', do: 'goto', at: to } })], events: [...(up ? [{ id: 'up', when: { t: up }, do: { order: 'cv', to: { do: 'launch', group: 'air' } } }] : []), ...(hide ? [smoke([0, 0, -2500], 1, 500)] : [])] }, SINK);
  const ev = run(b, sec); return { b, ev, gone: of(ev, 'order-state').filter(e => e.who === 1 && e.data.why === 'target-gone').map(e => Math.round(e.step / 60)), left: of(ev, 'order-state').filter(e => e.who === 1 && e.data.state === 'active').length };
}
test('飛機還在艦上：看到母艦沉了，就當它們也沒了；沒看到母艦沉的不知道', () => {
  const x = deck({}, { sinkAt: 1200 }); assert.equal(x.gone.length, 1); assert.ok(x.gone[0] >= 20 && x.gone[0] <= 22, `第 ${x.gone[0]} 秒`); assert.deepEqual(deck({ ifTargetGone: 'leave' }, { sinkAt: 1200 }).gone.length, 1); assert.deepEqual(deck({}, { sinkAt: 1200, hide: true }).gone, []); assert.deepEqual(deck({}).gone, [], '母艦還在');
  // 船上真的還有沒有飛機，外面看不出來：兩種要一樣
  const far = { ...CV, sinkAt: 1200 }; assert.deepEqual(deck({}, { sinkAt: 1200 }).gone, deck({}, { sinkAt: 1200, units: { cv: { ...far, carries: [{ ...CV.carries[0], prepSec: 300 }] } }, up: 5 }).gone);
});
test('看著它飛走了的：母艦沉了，飛機還是目標', () => { const x = deck({}, { sinkAt: 2400, up: 3, to: [300, 300, 2500] }); assert.deepEqual(x.gone, []); assert.ok(named(x.b, 'air').length === 2); });
test('以為跟母艦一起沉了，其實飛走了：再看到就又是目標', () => {
  const b = open({ weapons: ARM, relations: [['blue', 'red', 'enemy']], units: { fort: { ...UNITS.post, zones: [], weapons: [], sensors: [eye()] }, cv: { ...CV, sinkAt: 3000 }, jet: JET }, groups: [group('me', 'red', 'fort', [0, 0, 0], { ...quiet, standing: { to: 'me', do: 'hold', at: [0, 0, 0] } }), group('cv', 'blue', 'cv', [0, 0, -2500], quiet), group('air', 'blue', 'jet', [0, 0, -2500], { count: 2, speed: 150, enter: 'event', more: { aboard: 'cv', ammo: {} }, order: { to: 'air', do: 'goto', at: [0, 900, -30000] } })], events: [smoke([0, 0, -2500], 1, 45), { id: 'up', when: { t: 12 }, do: { order: 'cv', to: { do: 'launch', group: 'air' } } }, { id: 'back', when: { t: 80 }, do: { order: 'air', to: { do: 'goto', at: [0, 300, 0] } } }] }, SINK);
  run(b, 60); assert.ok(named(b, 'air').every(u => u.life === 'ok')); b.command({ to: 'me', do: 'attack', target: 'air' }); const first = run(b, 2); assert.equal(of(first, 'order-state').filter(e => e.data.why === 'target-gone').length, 1, '以為沒了'); let seen = false; run(b, 260, g => { seen ||= g.intel('red').some(c => c.type === 'jet' && c.level === 'confirmed'); }); assert.ok(seen); b.command({ to: 'me', do: 'attack', target: 'air' }); assert.equal(of(run(b, 2), 'order-state').filter(e => e.data.why === 'target-gone').length, 0, '看到了，又是目標');
});
test('回到船上、又放出來的：再下命令去打，重新去找，不會當它沒了', () => {
  const b = open({ weapons: ARM, relations: [['blue', 'red', 'enemy']], units: { fort: { ...UNITS.post, zones: [], weapons: [], sensors: [eye()] }, cv: CV, jet: JET }, groups: [group('me', 'red', 'fort', [0, 0, 0], quiet), group('cv', 'blue', 'cv', [0, 0, -2500], quiet), group('air', 'blue', 'jet', [0, 0, -2500], { count: 2, speed: 120, enter: 'event', more: { aboard: 'cv', ammo: {} }, order: { to: 'air', do: 'goto', at: [1500, 300, -1000] } })], events: [{ id: 'up', when: { t: 2 }, do: { order: 'cv', to: { do: 'launch', group: 'air' } } }, { id: 'home', when: { t: 30 }, do: { order: 'air', to: { do: 'withdraw' } } }] }, SINK);
  run(b, 25); b.command({ to: 'me', do: 'attack', target: 'air' }); const ev = run(b, 300); assert.equal(of(ev, 'leave').filter(e => e.data.why === 'aboard').length, 2); assert.equal(of(ev, 'order-state').filter(e => e.who === 1 && e.data.why === 'target-gone').length, 1, '看著都降落了'); b.command({ to: 'me', do: 'attack', target: 'air' }); assert.equal(of(run(b, 3), 'order-state').filter(e => e.who === 1 && e.data.why === 'target-gone').length, 0);
});

test('打最近的：旁邊是長得一樣的中立船，不會鎖住它，打得到遠一點的敵人', () => {
  for (const d of [5000, 8000]) { const r = play1([me({ target: 'a', ifTargetGone: 'nearest' }), group('a', 'blue', 'sinks', [0, 0, -2500], quiet), group('n', 'green', 'it', [d, 0, 0], quiet), foe('c', [d + 6000, 0, 0])], 900, { units: { sinks: { ...IT, sinkAt: 1200 } } }); assert.ok(r.at('c') > 50, `中立在 ${d}：${r.at('c')} 發`); }
});
test('打任何敵人：兩個一直看不出是誰的，近的看夠了就去看遠的，不會守著近的', () => {
  const blind = { ...SHIP, sensors: [radar()] }; let d = Infinity; const { b } = play1([me({ target: 'any' }), group('n', 'green', 'it', [0, 0, -4000], quiet), group('m', 'green', 'it', [0, 0, 12000], quiet)], 1, { units: { ship: blind } }); run(b, 900, () => { d = Math.min(d, Math.abs(unit(b, 1).pos[2] - 12000)); }); assert.ok(d < 1500, `離遠的最近 ${Math.round(d)} 公尺`);
});
test('敵人就在旁邊、可是沒看到的：警戒不會升；只有光點的升一級，不會升到底', () => {
  const go = sensors => { const { ev } = play1([group('me', 'red', 'ship', [0, 0, 0], { ...quiet, alert: 'unaware' }), foe('a', [0, 0, -3000])], 60, { units: { ship: { ...SHIP, weapons: [], sensors } } }); return of(ev, 'alert').filter(e => e.who === 1).map(e => e.data.level); }; assert.deepEqual(go([]), []); assert.deepEqual(go([radar()]), ['suspicious']); assert.ok(go([eye()]).includes('alert'));
});
test('別隊進場了，沒看到就不知道：換下一隊的時候不會去找它', () => {
  const go = t => { const r = play1([me({ target: 'a', ifTargetGone: 'next' }), group('a', 'blue', 'sinks', [0, 0, -2500], quiet), foe('late', [30000, 0, 0], { enter: 'event' })], 120, { units: { sinks: { ...IT, sinkAt: 1800 } }, events: [{ id: 'l', when: { t }, do: { spawn: 'late' } }] }); return [r.said, unit(r.b, 1).pos]; }; assert.deepEqual(go(5), go(100)); assert.equal(go(5)[0].length, 1);
});

// ── 事件與光點只准有這幾格：多一格就可能是真的位置、真的身分
test('情報的一筆、情報的事件、警戒的事件，只准有寫好的那幾格', () => {
  const GRID = ['ageSec', 'bearingOnly', 'by', 'count', 'errM', 'id', 'iff', 'level', 'pos', 'step', 'threat', 'type', 'vel'], DATA = { contact: ['level', 'to'], 'contact-lost': ['contact', 'to'], alert: ['level'] }, seen = new Set(), kinds = new Set();
  for (const friendlyId of ['always', 'by-sensor']) {
    const lists = [], hot = { ...SINK.behaviors, surface: { ...SINK.behaviors.surface, think(s, q, list, ...r) { lists.push(...structuredClone(list)); return BEHAVIORS.surface.think(s, q, list, ...r); } } }, b = open({ weapons: ARM, relations: [['blue', 'red', 'enemy']], rules: { friendlyFire: 'warn', friendlyId }, units: { ship: BOTH, it: { ...IT, sinkAt: 2400 }, jet: JET }, groups: [me({ target: 'a' }, { alert: 'unaware' }), foe('a', [0, 0, -6000]), foe('b', [4000, 0, 6000]), group('n', 'blue', 'jet', [0, 200, -9000], { ...quiet, speed: 150, hdg: Math.PI, order: { to: 'n', do: 'goto', at: [0, 200, 9000] } })], events: [smoke([0, 0, -6000], 30, 60)] }, { behaviors: hot }), ev = run(b, 300);
    for (const c of lists) for (const k of Object.keys(c)) { assert.ok(GRID.includes(k), `情報多了一格 ${k}`); seen.add(k); if (k === 'threat') assert.ok(Object.keys(c.threat).every(q => ['target', 'part', 'etaSec'].includes(q))); }
    for (const e of ev) if (DATA[e.kind]) { kinds.add(e.kind); assert.deepEqual(Object.keys(e.data).sort(), DATA[e.kind], e.kind); }
  }
  assert.deepEqual([kinds.size, seen.has('threat')], [3, true]);
});
test('按了離開、電腦開回家：放一邊的命令一起丟掉，再看到原來的目標也不回頭打；存檔格式只會往上加', () => {
  const base = coreSetup(), b = open({ weapons: ARM, relations: [['blue', 'red', 'enemy']], player: base.player, roles: [{ ...base.roles[0], unit: 'mine', start: { at: [0, 0, 0], hdg: 0, speed: 0 }, home: { at: [9000, 0, 9000], r: 300 } }], units: { mine: { ...SHIP, seats: [{ seat: 'air', preset: 'fighter', takeover: true }] }, it: IT }, groups: [group('a', 'red', 'it', [0, 0, -2500], quiet), group('b', 'red', 'it', [4000, 0, 0], quiet)], events: [smoke([0, 0, -2500], 60, 150)], goal: { win: { returned: true }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, endWhen: { t: 900 } });
  const mine = () => { const s = b.save(); return fromSave(s, s).S.squads[2]; }; b.step(2); assert.equal(b.sit({ ...SIT, unit: 3 }), ''); assert.equal(b.command({ to: 'pilot', do: 'attack', target: 'a', ifTargetGone: 'next' }), ''); run(b, 180); assert.deepEqual([mine().order.target, mine().aside.order.target], ['b', 'a'], '煙裡看不到，先打下一隊'); assert.ok(b.save().schema >= 5);
  assert.equal(b.act('tmp.result'), ''); run(b, 5); assert.deepEqual([mine().order.do, mine().aside], ['goto', null]); run(b, 60); assert.ok(b.intel('blue').some(c => c.unit === 1), '煙散了又看到'); assert.equal(mine().order.do, 'goto');
});
test('亂數：同型的、中立的、光點、母艦、前一段沉的、晚進場的混在一起；不偷看、不發呆、有人去', () => { assert.deepEqual(many(0, 14, 2), []); });
test('這支亂數對局抓得到偷看：把看不到的事告訴它，就說得出是哪一筆', () => {
  const s = { ...story(0), kind: 'ship', sensors: 'eye', drone: null, cv: null, ships: [{ id: 'a', side: 'blue', type: 'one', at: [[0, 0, -20000]], go: null, dead: false, late: 0 }], smokes: [], sinks: [{ key: '0,-20000', t: 0 }], order: { do: 'attack', target: 'a' }, standing: null, sec: 60 }, base = play(s).log; assert.equal(peek(base, { ...s, sinks: [{ key: '0,-20000', t: 10 }] }), ''); assert.match(peek(base, { ...s, order: { do: 'attack', target: 'a', speed: 7 } }), /第 \d+ 筆：do/);
});
test('亂數對局抓到過的發呆：打任何敵人又誰都沒看到、兩處遠遠看過就輪流換', () => { for (const n of [206, 278]) assert.equal(busy(story(n)), '', `第 ${n} 號`); });
