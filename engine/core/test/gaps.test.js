// 補洞：審核把核心故意改壞，沒有測試會紅的那些地方。這裡只看做出來的結果，不看裡面怎麼寫。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, finish, of, unit } from './lab.js';
import { ARMS, BEHAVIORS, RULES, SIT, SPECS, group, setup } from './fakes.js';
import { judge } from '../conditions.js';
import { guarded } from '../end.js';
import { overSlots } from '../slots.js';
import { enlist, roster } from '../roster.js';
import { makeClock } from '../clock.js';
import { carryIn } from '../carry.js';
import { drive, give } from '../commands.js';
import LIMITS from '../limits.json' with { type: 'json' };

const goal = (win, x = {}) => ({ win, stars: [{ win: true }, { win: true }, { win: true }], hold: false, ...x }), foe = [group('bb', 'red', 'hull', [0, 0, -9000])];
const DEAD_SHIP = { zone: 'bb', set: { engine: 'destroyed', 'turret-a': 'destroyed', 'turret-b': 'destroyed' } };
/** 直接餵事情給條件看，不用真的打 */
function feed(c, x = {}) {
  const S0 = setup({ groups: [group('bb', 'red', 'hull', [0, 0, 0], { count: 4 }), group('band', 'red', 'jet', [0, 500, 0], { count: 2 }), group('third', 'green', 'jet', [0, 500, 90000]), group('own', 'blue', 'hull', [0, 0, 9000], { count: 4 }), group('mate', 'blue', 'jet', [0, 500, 95000])] }), N = enlist(S0, SPECS), R = roster(S0, N), w = { step: 0, seen: () => false };
  for (const u of N.units) { u.entered = true; u.body.zones = {}; } const at = (g, i = 0) => R.by(R.ids(g)[i]), me = at('player');
  const J = judge({ R, step: () => w.step, spec: { ...SPECS, ...Object.fromEntries(Object.entries(ARMS).map(([k, v]) => ['#' + k, v])), ...x.spec }, me: () => me.id, lost: () => false, lit: () => false, inflight: () => 0, chose: () => ({}), spotted: (side, uid, level) => w.seen(side, uid, level), world: { inArea: () => false }, role: { unit: me, home: [0, 0, 9000], roles: [], passRule: undefined, main: 'bb', combo: 10 }, chain: { chose: {}, restarts: {}, seg: 'one' }, worldSetup: {} }, { marks: {}, leaves: [] });
  J.add(c); J.done();
  const t = { w, me, at, ok: () => J.seen(c), go(sec) { for (let i = 0; i < sec * 10; i++) { w.step += 6; J.poll(6); } return t; },
    say(k, g, o = {}, i = 0) { const rel = { step: 0, rangeM: 800, aboveM: 100, aspectDeg: 90, pass: 1, salvo: 1, clean: true, aim: 'eye', altM: 500, diveDeg: 10, ...o.rel }; J.feed({ by: me.id, credit: me.id, mine: true, hand: true, ext: { of: [], pincer: false, speed: 100, afloat: true }, weapon: 'egg', cls: 'bomb', part: '', kind: '', state: '', result: 'burst', missM: 0, how: 'bomb', at: [0, 0, 0], k, who: at(g, i), step: w.step, ...o, rel }); return t; } };
  return t;
}

// ── 一、影響輸贏、星數、名額的
test('打停的船算清掉，也不再算「還有敵人」：快轉鍵給得出來；飛機不會因為沒有動力那一區就算清掉', () => {
  const b = open({ groups: [...foe, group('cap', 'red', 'jet', [0, 900, -20000])], goal: goal({ cleared: { group: 'cap', atLeast: 1 } }), events: [{ id: 'cap-off', when: { t: 1 }, do: { zone: 'cap', set: { wing: 'suppressed' } } }] }); run(b, 3); assert.equal(b.result(), null, '只壓制了機翼的飛機不算清掉');
  const c = open({ groups: foe, goal: goal({ sink: { group: 'bb', atLeast: 1 } }), events: [{ id: 'off', when: { t: 2 }, do: DEAD_SHIP }] }); c.step(60); assert.equal(c.why('tmp.skip'), 'none', '敵艦還能打'); run(c, 3); assert.equal(c.why('tmp.skip'), '', '打停了、不動了');
  const d = finish(open({ groups: foe, goal: goal({ cleared: { group: 'bb', atLeast: 1 } }), endWhen: { t: 30 }, events: [{ id: 'off', when: { t: 2 }, do: DEAD_SHIP }] })).r; assert.equal(d.outcome, 'win');
});
test('撤離的敵機也不算還有敵人', () => { const b = open({ groups: [group('cap', 'red', 'jet', [0, 900, -7000], { speed: 160, order: { to: 'cap', do: 'withdraw' } })], goal: goal({ sink: { group: 'cap', atLeast: 1 } }), world: { radiusKm: 8, bounds: {}, anchors: {} } }), ev = run(b, 60); assert.equal(of(ev, 'leave').length, 1); assert.equal(b.why('tmp.skip'), ''); });
test('「看結算」只出來一次', () => { const { ev } = finish(open({ groups: foe, events: [{ id: 'over', when: { t: 2 }, do: { end: true, ask: true } }] }), 200); assert.equal(of(ev, 'end-ask').length, 1); });
test('邊界半秒看一次：警告都落在看的那一步', () => { const b = open({ groups: foe, world: { radiusKm: 8, bounds: {}, anchors: {} } }); b.sit(SIT); const warn = of(run(b, 120), 'bounds-warn'); assert.ok(warn.length > 0); for (const e of warn) assert.equal(e.step % 30, 0, String(e.step)); });
test('近身：炸彈的近失彈算一次，魚雷的不算', () => { const two = o => feed({ close: { atLeast: 2 } }).say('hit', 'bb', { result: 'near-miss', ...o, rel: { pass: 1 } }).say('hit', 'bb', { result: 'near-miss', ...o, rel: { pass: 2 } }).ok(); assert.deepEqual([two({}), two({ cls: 'torpedo' })], [true, false]); });
test('斷履帶只數履帶那一區被打壞的', () => {
  const c = { 'damage-taken': { kind: 'track', atMost: 0 } }, go = (k, o) => feed(c).say(k, 'player', o).ok(); assert.deepEqual([go('zone', { kind: 'track', state: 'destroyed' }), go('zone', { kind: 'gun', state: 'destroyed' }), go('zone', { kind: 'track', state: 'suppressed' }), go('hit', { kind: 'track', state: 'destroyed' })], [false, true, true, true]);
});
test('沒守住寫「最多幾個」＝沒掉的不超過那麼多；兩種都寫，看「至少」', () => {
  const lost = (a, n) => { const t = feed({ 'protect-failed': { group: 'own', ...a } }); for (let i = 0; i < n; i++) t.say('kill', 'own', {}, i); return t.ok(); };
  assert.deepEqual([0, 1, 2].map(n => lost({ atMost: 1 }, n)), [true, true, false]); assert.deepEqual([0, 1, 2].map(n => lost({ atLeast: 3 }, n)), [false, false, true]); assert.deepEqual([0, 1, 2].map(n => lost({ atLeast: 3, atMost: 1 }, n)), [false, false, true]);
});
test('俯衝投彈：落點差幾公尺照兵器表；沒寫是 30', () => {
  const at = (missM, own) => { const { missMaxM: _, ...sig } = ARMS.egg.signatureDive; return feed({ dive: { group: 'bb', atLeast: 1 } }, { spec: { '#egg': { ...ARMS.egg, signatureDive: { ...sig, ...own } } } }).say('hit', 'bb', { missM, rel: { diveDeg: 60, altM: 700 } }).ok(); };
  assert.deepEqual([at(30, {}), at(31, {}), at(10, { missMaxM: 10 }), at(11, { missMaxM: 10 }), at(40, { missMaxM: 50 })], [true, false, true, false, true]);
});
test('纏鬥的時間：旁邊轉的要是敵機；自己人、沒在轉的、太遠的都不算', () => {
  const go = (who, over = {}) => { const t = feed({ 'state-time': { state: 'turn-fight', atLeast: 2 } }), spin = u => { u.histHdg[0] = 0.5; u.histHdg[1] = 0; }; t.me.body.pos = [0, 500, 60000]; spin(t.me); const o = t.at(who); o.body.pos = [500, 500, 60000]; spin(o); over.go?.(o, t); return t.go(3).ok(); };
  assert.deepEqual([go('band'), go('mate'), go('band', { go: o => o.histHdg.fill(0) }), go('band', { go: o => { o.body.pos = [2000, 500, 60000]; } }), go('band', { go: (_o, t) => t.me.histHdg.fill(0) })], [true, false, false, false, false]);
});
test('沒被發現：寫了瞞誰就只看那一方，沒寫就看全部的敵方', () => {
  const go = (from, side) => { const t = feed({ undetected: from ? { from } : true }); t.w.seen = s => s === side; return t.go(1).ok(); }; assert.deepEqual([go('bb', 'red'), go('bb', 'green'), go('own', 'red'), go(null, 'red')], [false, true, true, false]);
});
test('要不要守：同時寫了「至少」的「最多」不算要守', () => { const k = { hit: 'atMost' }, q = a => guarded({ hit: a }, k); assert.deepEqual([q({ atMost: 3 }), q({ atMostFrac: 0.3 }), q({ atMost: 3, atLeast: 1 }), q({ atMost: 3, atLeastFrac: 0.1 }), q({ atLeast: 1 })], [true, true, false, false, false]); });
test('名額怎麼數角色：共用一架的只算一次；沒選也由電腦開的要算；沒選就不出場的不算，除非選的就是它', () => {
  const role = (id, x = {}) => ({ id, side: 'blue', seat: 'air', preset: 'fighter', unit: 'jet', start: { at: [0, 600, 6000], hdg: 0, speed: 160 }, ...x }), have = (roles, picked = 'pilot') => { const x = setup({ groups: [group('a', 'red', 'jet', [0, 900, 0], { count: 30 })], roles, player: { role: picked, seat: 'air', preset: 'fighter' } }); return overSlots(x)[0].have - 30; };
  assert.equal(have([role('pilot')]), 1); assert.equal(have([role('pilot'), role('gunner', { shareWith: 'pilot' })]), 1); assert.equal(have([role('pilot'), role('gunner', { shareWith: 'pilot' })], 'gunner'), 1);
  assert.equal(have([role('pilot'), role('wing', { ifNotChosen: 'ai' })]), 2); assert.equal(have([role('pilot'), role('wing')]), 2); assert.equal(have([role('pilot'), role('spare', { ifNotChosen: 'absent' })]), 1); assert.equal(have([role('pilot', { ifNotChosen: 'absent' }), role('spare', { ifNotChosen: 'absent' })]), 1);
});

// ── 二、時間表、倍率、事件
test('時間表開燈：沒寫開還是關就是開', () => { const go = to => { const b = open({ groups: foe, events: [{ id: 'lamp', when: { t: 1 }, do: { light: 'pilot', ...to } }] }); b.sit(SIT); run(b, 2); return b.snapshot().player.stat.lamp; }; assert.deepEqual([go({}), go({ to: 'on' }), go({ to: 'off' })], [1, 1, 0]); });
test('選項的效果：兩種寫法的命令都收', () => {
  for (const effect of [{ group: 'bb', order: { do: 'goto', at: [9000, 0, -9000] } }, { order: 'bb', to: { do: 'goto', at: [9000, 0, -9000] } }]) { const b = open({ groups: foe, events: [{ id: 'ask', when: { t: 1 }, do: { choice: 'c' } }], choices: [{ id: 'c', seconds: 1, default: 'a', options: [{ id: 'a', effect: [effect] }] }] }); run(b, 60); assert.ok(unit(b, 1).pos[0] > 50, JSON.stringify(effect)); }
});
test('延後的爆炸只炸一次，秒數對；沒延後的當場炸', () => {
  const go = blast => { const b = open({ groups: foe, events: [{ id: 'boom', when: { t: 1 }, do: { blast: { at: [0, 0, 0], chargeKg: 50, ...blast } } }] }), ev = of(run(b, 8), 'blast'); return ev.map(e => e.step); };
  const [now0] = go({}), late = go({ delaySec: 3 }); assert.deepEqual(late, [now0 + 180]); assert.deepEqual(go({ delaySec: 0 }), [now0]);
});
test('還會不會再來人：沒做過的進場才算；做過的、別種事件都不算', () => {
  const go = events => { const b = open({ groups: [...foe, group('late', 'red', 'hull', [30000, 0, 0], { enter: 'event' })], events: [{ id: 'off', when: { t: 1 }, do: DEAD_SHIP }, ...events] }); run(b, 5); return b.why('tmp.skip'); }, mute = { zone: 'late', set: DEAD_SHIP.set };
  assert.equal(go([]), ''); assert.equal(go([{ id: 'say', when: { t: 900 }, do: { report: 'radio.a' } }]), ''); assert.equal(go([{ id: 'in', when: { t: 900 }, do: { spawn: 'late' } }]), 'none'); assert.equal(go([{ id: 'in', when: { t: 2 }, do: { spawn: 'late' } }, { id: 'mute', when: { t: 3 }, do: mute }]), '');
});
test('倍率的請求時間到就取消，沒寫收尾的也一樣', () => { const c = makeClock(LIMITS.guard, { step: () => 0, run: () => true, changed() {}, note() {} }); c.request({ by: 'cine', want: 0.5, forSec: 1 }); assert.equal(c.rate(), 0.5); for (let i = 0; i < 66; i++) c.advance(1 / 60); assert.equal(c.rate(), 1); });
test('開火的事件說從哪一根砲管；沒說的是空字串', () => {
  const plane = BEHAVIORS['fixed-wing'], go = p => { const b = open({ groups: foe }, p); b.sit(SIT); b.step(1); b.act('fire.main'); return of(run(b, 1), 'fire').filter(e => e.who === 2)[0].data.muzzle; };
  assert.equal(go({}), ''); assert.equal(go({ behaviors: { ...BEHAVIORS, 'fixed-wing': { ...plane, fromActions: (...a) => { const c = plane.fromActions(...a); return { ...c, fire: c.fire.map(f => ({ ...f, muzzle: 'nose' })) }; } } } }), 'nose');
});
test('分區被打壞算進任務', () => { const go = state => finish(open({ groups: foe, goal: goal({ destroy: { group: 'bb', part: 'turret', atLeast: 1 } }), endWhen: { t: 10 }, events: [{ id: 'off', when: { t: 2 }, do: { zone: 'bb', set: { 'turret-a': state } } }] })).r.outcome; assert.deepEqual([go('destroyed'), go('suppressed')], ['win', 'lose']); });
test('玩法零件送訊號：沒帶資料的收；太大的丟掉、記一筆，不影響接著跑', () => {
  const b = open({ groups: foe }, {}, { ...RULES, tick(c) { if (c.clock.step === 0) { c.signal('bare'); c.signal('small', { a: 1 }); c.signal('huge', { a: 'x'.repeat(3000) }); } } }), ev = run(b, 1); assert.deepEqual(of(ev, 'mode-signal').map(e => e.data.id), ['bare', 'small']); assert.ok(b.log().entries.some(e => e.kind === 'note' && /huge/.test(e.text)));
});
test('同一格好幾筆：不管寫的先後，都用最晚走過的；沒走過的不蓋掉走過的', () => {
  const seg = (id, hp) => ({ kind: 'seg', step: id, seg: id, role: 'pilot', result: { units: [{ id: 1, group: 'bb', unit: 'hull', life: 'ok', rest: null, left: null, zones: {}, flood: 0, heel: 0, fires: [], ammo: {}, fuel: hp, sinkClass: null, also: [], pos: [0, 0, 0], hdg: 0, speed: 0 }], worldState: {} } });
  const go = order => carryIn({ ...setup().run, path: [seg('a', 0.1), seg('b', 0.2), seg('c', 0.3), { kind: 'seg', step: 'd', seg: 'd', role: 'pilot', result: null }] }, { segments: [...['a', 'b', 'c', 'x'].map(id => ({ id, roles: { pilot: {} } })), { id: 'd', roles: { pilot: {} }, carry: order.map(from => ({ from, group: 'bb', fields: ['alive', 'fuel'] })), ifSkipped: { bb: {} } }] }).groups.bb;
  for (const order of [['a', 'b', 'c'], ['c', 'b', 'a'], ['b', 'c', 'a'], ['c', 'a', 'b'], ['c', 'x'], ['x', 'c']]) { const g = go(order); assert.equal(g.units[0]?.fuel, 0.3, order.join()); assert.equal(g.skipped, false, order.join()); }
});
test('撤離的方向：敵人只偏一點點不跟著改，偏多了才改', () => {
  const S0 = setup({ player: null, roles: [], groups: [group('us', 'red', 'hull', [0, 0, 0]), group('foe', 'blue', 'hull', [0, 0, 9000])] }), S = enlist(S0, SPECS), R = roster(S0, S); for (const u of S.units) u.entered = true;
  let at = [-9000, 0, 0]; const q = R.squad('us'), x = { R, step: 0, world: {}, center: [0, 0, 0], seen: () => at, course: () => NaN, nearest: () => 2, say() {}, vmax: () => 10 }; give({ to: 'us', do: 'withdraw', from: 'foe' }, R, 0, () => {}); const go = z => { at = [-9000, 0, z]; drive(q, x); return q.goal.hdg; };
  const first = go(0); assert.ok(Math.abs(first - Math.PI / 2) < 1e-9); assert.equal(go(300), first); const turned = go(900); assert.ok(Math.abs(turned - first) > 0.05, `${turned}`);
});

// ── 三、剛好等於那一刻
test('回到家了可是油是零：不算回來', () => { const go = fuel => { const t = feed({ returned: true }); t.me.body.pos = [0, 100, 9000]; t.me.body.fuel = fuel; return t.ok(); }; assert.deepEqual([go(0), go(0.01)], [false, true]); });
