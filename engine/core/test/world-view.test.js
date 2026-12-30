// 快照的 `world`：畫面看得到彈坑、建物、著火的地方、海面油火、船骸；看的是核心那一份，看了不影響模擬。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, finish, named, hands, BUSY } from './lab.js';
import { RULES, SIT, group, island } from './fakes.js';
import { add, setProp } from '../world-state.js';
import { carryIn, applyCarry } from '../carry.js';
import { replay } from '../replay.js';

/** 熱鬧的那一場裡玩家的那一架 */ const PILOT = { ...SIT, unit: 10 };
const KINDS = ['props', 'marks', 'fires', 'slicks', 'wrecks'], copy = b => JSON.stringify(b.snapshot().world);
/** 前一段帶來的：一個彈坑、兩處火（一處 3 秒就熄）、一片油火（6 秒熄）、一棟毀了的、一艘沉的 */
const OLD = () => ({
  props: [{ id: 7, state: 'destroyed', hp: 0 }], marks: [{ id: 1, kind: 'crater', at: [50, 0, 0], radiusM: 6, depthM: 2 }], fires: [{ id: 2, at: [0, 0, 0], radiusM: 20, until: 180 }, { id: 3, at: [90, 0, 0], radiusM: 9, until: null }],
  slicks: [{ id: 4, at: [2000, 0, 0], radiusM: 40, burning: true, until: 360 }], wrecks: [{ id: 5, unit: 1, type: 'hull', name: 'old', at: [1200, -5, 0], rot: [0, 0, 0, 1], hdg: 0, box: { lo: [-10, -5, -80], hi: [10, 15, 80] }, rest: 'capsized' }], areas: [], grids: {}, networks: {},
});
/** 把核心手上那一份拿出來對 */
const spy = (hold, make = island) => ({ world: { create: d => { hold.live = d.live; return make.create(d); } } });
/** 一艘開進淺灘就沉的船 */
const SHOAL = () => ({ player: null, roles: [], groups: [group('lc', 'blue', 'hull', [1150, 0, 0], { more: { initial: { flood: [{ zone: 'a', frac: 4 }] } } }), group('foe', 'red', 'post', [30000, 0, 0])], endWhen: { t: 600 } });

test('快照的 world 就是核心那一份：五樣都在，版本號與下一個編號不給', () => {
  const h = {}, b = open({ worldState: OLD() }, spy(h)), w = b.snapshot().world; assert.deepEqual(Object.keys(w).sort(), [...KINDS].sort());
  for (const k of KINDS) { assert.equal(w[k], h.live[k], k); assert.equal(w[k].length, OLD()[k].length, k); } run(b, 8); for (const k of KINDS) assert.equal(b.snapshot().world[k], h.live[k], k + ' 打了一陣子還是同一份');
});
test('看不看，模擬都一樣', () => {
  const go = look => { const b = open({ ...BUSY(), worldState: OLD() }), press = hands(4, PILOT), out = []; run(b, 40, (x, n) => { press(x, n); if (look) copy(x); if (n % 300 === 0) out.push(x.hash()); }); return [...out, b.hash()]; };
  assert.deepEqual(go(true), go(false));
});
test('worldRev 沒變，world 就一模一樣；彈坑、火熄了、建物毀了、船沉在淺水，每一樣都會讓它變', () => {
  const h = {}, b = open({ ...BUSY(), worldState: OLD() }, spy(h)), press = hands(4, PILOT); let rev = b.snapshot().worldRev, was = copy(b), turns = 0;
  const look = () => { const s = b.snapshot(), now = copy(b); if (s.worldRev === rev) assert.equal(now, was, `第 ${s.step} 步：內容變了，版本號沒變`); else { turns++; assert.ok(s.worldRev > rev); } rev = s.worldRev; was = now; };
  run(b, 60, (x, n) => { press(x, n); look(); }); look(); assert.ok(turns >= 2, String(turns)); assert.deepEqual(b.snapshot().world.fires.map(f => f.id), [3], '到時間的那一處熄了'); assert.equal(b.snapshot().world.slicks.length, 0);
  for (const change of [() => setProp(h.live, 7, { state: 'ok', hp: 1 }), () => setProp(h.live, 8, { state: 'suppressed', hp: 0.4 }), () => add(h.live, 'marks', { kind: 'crater', at: [0, 0, 0], radiusM: 3, depthM: 1 }, 64), () => add(h.live, 'slicks', { at: [0, 0, 0], radiusM: 9, burning: true, until: null }, 24)]) {
    const a = [rev, was]; change(); look(); assert.notEqual(rev, a[0]); assert.notEqual(was, a[1]);
  }
});
test('這一段沉在淺水的船：船骸有兵器代號與姿態，那一艘也還在 units 裡，畫面用編號就知道是同一艘', () => {
  const b = open(SHOAL(), { world: island }), n = b.snapshot().worldRev; run(b, 60); const s = b.snapshot(), w = s.world.wrecks.at(-1), u = named(b, 'lc')[0];
  assert.ok(w, '有船骸'); assert.ok(s.worldRev > n); assert.deepEqual([w.unit, w.type, w.name, w.rest], [u.id, u.unit, 'lc', u.rest]); assert.deepEqual(w.at, [...u.pos]); assert.deepEqual(w.rot, [...u.rot]);
});
test('前一段帶來的船骸，編號是空的：這一段的單位從 1 編起，不會被認成另一艘', () => {
  const b = open({ worldState: OLD() }), w = b.snapshot().world.wrecks[0]; assert.ok(b.snapshot().units.has(1)); assert.equal(w.unit, null); assert.deepEqual({ ...w, unit: 1 }, OLD().wrecks[0], '其他照帶來的');
  const one = open(SHOAL(), { world: island }); run(one, 60); const two = open({ worldState: { ...OLD(), wrecks: structuredClone(one.snapshot().world.wrecks) } }); assert.equal(two.snapshot().world.wrecks.at(-1).type, 'hull'); assert.equal(two.snapshot().world.wrecks.at(-1).unit, null);
});
test('存了再讀：world 與 worldRev 都對得上，之後一路相同', () => {
  const b = open({ ...BUSY(), worldState: OLD() }), press = hands(4, PILOT); run(b, 30, press); const c = b.core.restoreBattle(b.save(), RULES); assert.ok(!('code' in c), JSON.stringify(c).slice(0, 80));
  assert.deepEqual(c.snapshot().world, b.snapshot().world); assert.equal(c.snapshot().worldRev, b.snapshot().worldRev); assert.notEqual(c.snapshot().world.marks, b.snapshot().world.marks, '讀回來的是另一份');
  for (let i = 0; i < 20; i++) { run(b, 1); run(c, 1); assert.equal(copy(c), copy(b), `再 ${i + 1} 秒`); assert.equal(c.snapshot().worldRev, b.snapshot().worldRev); }
});
test('除錯模式的 world 改不動，也碰不到模擬那一份', () => {
  const h = {}, b = open({ worldState: OLD() }, { ...spy(h), freeze: true }), w = b.snapshot().world;
  for (const f of [() => { w.marks.push({}); }, () => { w.marks[0].radiusM = 99; }, () => { w.wrecks[0].at[0] = 9; }, () => { w.props = []; }]) assert.throws(f); assert.notEqual(w.marks, h.live.marks); assert.equal(h.live.marks[0].radiusM, 6);
});

// ── 存進紀錄再讀回來，一個位元都不差（紀錄是 JSON 存的，負零會變成零）
const json = x => JSON.parse(JSON.stringify(x)), PI = Math.PI;
/** 正負都有，接近正南（±180 度）、正北、正東西，還有負零 */
const HEADINGS = [0, -0, 1e-9, -1e-9, 0.01, -0.01, PI / 6, -PI / 6, PI / 2, -PI / 2, 2.5, -2.5, PI - 1e-9, 1e-9 - PI, PI, -PI, 3.2, -3.2];
/** 一艘照這個航向開進淺灘就沉、一架照這個航向飛的，再帶到第二段 */
function two(hdg) {
  const foe = group('foe', 'red', 'post', [30000, 0, 0], { hdg: -hdg }), sunk = group('lc', 'blue', 'hull', [1150, 0, 0], { hdg, more: { initial: { flood: [{ zone: 'a', frac: 4 }] } } }), jet = group('jet', 'blue', 'jet', [0, 900, -3000], { hdg, speed: 160 });
  const { r, b } = (b => ({ b, ...finish(b, 200) }))(open({ player: null, roles: [], groups: [sunk, jet, foe], endWhen: { t: 60 } }, { world: island })), run0 = b.log().head.run;
  const book = { segments: [{ id: 'one', roles: {} }, { id: 'two', roles: {}, carry: [{ from: 'one', group: 'jet', fields: ['alive', 'zones', 'heel', 'fuel', 'speed'] }, { from: 'one', world: ['wrecks', 'marks'] }] }] }, path = [{ ...run0.path[0], result: r }, { ...run0.path[0], step: 'two', seg: 'two', result: null }];
  const next = run => { const c = carryIn(run, book); return open({ run, player: null, roles: [], worldState: c.world, groups: [applyCarry(group('jet', 'blue', 'jet', [0, 900, -3000], { hdg, speed: 160 }), c.groups.jet), foe], endWhen: { t: 60 } }, { world: island }); };
  return { r, first: b, next, run: { ...run0, path } };
}
test('各種航向的船骸，結果與紀錄存了再讀都逐位元相同；拿讀回來的紀錄重開下一段，開場雜湊與跑完的雜湊都一樣', () => {
  let tilted = 0; for (const hdg of HEADINGS) {
    const { r, first, next, run: rec } = two(hdg), live = next(rec), name = `航向 ${Object.is(hdg, -0) ? '-0' : hdg}`; assert.equal(r.worldState.wrecks.length, 1, name); if (r.worldState.wrecks[0].rot[1] < 0) tilted++;
    assert.deepStrictEqual(json(r), r, name); assert.deepStrictEqual(json(json(r)), json(r), name); assert.deepStrictEqual(json(first.log()), first.log(), name);
    const log = json(live.log()), again = next(log.head.run); assert.equal(again.log().head.setupHash, log.head.setupHash, name); run(live, 20); run(again, 20); assert.equal(again.hash(), live.hash(), name); const third = next(log.head.run); assert.equal(replay(third, log, { until: 1201, hashes: live.hashes(), hashNow: () => third.hash() }), null, name);
  }
  assert.ok(tilted >= 5, '兩邊的航向都試到了');
});
test('熱鬧的一場：結果、輸入紀錄存了再讀都逐位元相同；命令裡的負零照零記', () => {
  for (const seed of [1, 2, 3, 4]) { const b = open({ ...BUSY(), endWhen: { t: 60 } }), press = hands(seed, PILOT); const { r } = finish(b, 120, press); assert.deepStrictEqual(json(r), r); assert.deepStrictEqual(json(b.log()), b.log()); }
  const b = open({ groups: [group('mate', 'blue', 'hull', [0, 0, 3000]), group('bb', 'red', 'hull', [0, 0, -30000])] }); assert.equal(b.command({ to: 'mate', do: 'goto', at: [-0, 0, -0] }), ''); b.step(1); assert.deepStrictEqual(json(b.log()), b.log());
});
test('先擱淺再沉的船，船骸只留最後那一筆；帶到下一段也只有一艘', () => {
  const h = {}, b = open({ player: null, roles: [], groups: [group('lc', 'blue', 'hull', [1600, 0, 0], { hdg: -PI / 2, speed: 8, order: { to: 'lc', do: 'goto', at: [0, 0, 0] }, more: { initial: { flood: [{ zone: 'a', frac: 1.2 }] } } }), group('foe', 'red', 'post', [30000, 0, 0])], endWhen: { t: 600 } }, spy(h)), seen = new Set();
  const { r } = finish(b, 700, () => { for (const w of h.live.wrecks) seen.add(w.rest); }); assert.deepEqual([...seen], ['aground', 'settled']); assert.deepEqual(r.worldState.wrecks.map(w => w.rest), ['settled']);
});
test('開場資料裡有負零：存檔的開場經過 JSON，讀回來接著打，後面才進場的也一樣；傳進來的那一份不被改', () => {
  const late = group('late', 'red', 'hull', [-0, -0, -9000], { hdg: -0, enter: 'event' }), x = { groups: [group('bb', 'red', 'hull', [-0, 0, -20000], { hdg: -0 }), late], events: [{ id: 'in', when: { t: 20 }, do: { spawn: 'late' } }] }, b = open(x); assert.ok(Object.is(x.groups[1].hdg, -0));
  run(b, 5); const s = b.save(), c = b.core.restoreBattle({ ...s, setup: json(s.setup) }, RULES); assert.ok(!('code' in c)); assert.equal(c.log().head.setupHash, b.log().head.setupHash); run(b, 30); run(c, 30); assert.equal(named(b, 'late').length, 1); assert.equal(c.hash(), b.hash());
});
test('熱鬧的一場玩家真的坐上去了：有轉向、有投彈，不是只有按了不能用的備註', () => {
  const b = open({ ...BUSY(), endWhen: { t: 60 } }); finish(b, 120, hands(1, PILOT)); const did = new Set(b.log().entries.filter(e => e.kind === 'action').map(e => e.a)); for (const a of ['steer', 'fire.main', 'drop.main']) assert.ok(did.has(a), a);
});
test('動作的數字是負零：紀錄裡記成零，存了再讀逐位元相同', () => {
  const b = open(BUSY()); b.sit(PILOT); b.step(1); assert.equal(b.act('drop.main', -0), ''); b.step(1); const e = b.log().entries.find(x => x.a === 'drop.main'); assert.ok(e && Object.is(e.v, 0)); assert.deepStrictEqual(json(b.log()), b.log());
});
test('打完才存、讀回來再拿結果：和當場拿的一樣，過 JSON 也逐位元相同', () => {
  for (const hdg of [-0.3, 0.3, -2.5]) { const { r, first } = two(hdg), c = first.core.restoreBattle(first.save(), RULES); assert.ok(!('code' in c)); assert.deepStrictEqual(c.result(), r); assert.deepStrictEqual(json(c.result()), c.result()); }
});
