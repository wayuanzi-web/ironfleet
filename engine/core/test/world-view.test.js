// 快照的 `world`：畫面看得到彈坑、建物、著火的地方、海面油火、船骸；看的是核心那一份，看了不影響模擬。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, named, hands, BUSY } from './lab.js';
import { RULES, group, island } from './fakes.js';
import { add, setProp } from '../world-state.js';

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
  const go = look => { const b = open({ ...BUSY(), worldState: OLD() }), press = hands(4), out = []; run(b, 40, (x, n) => { press(x, n); if (look) copy(x); if (n % 300 === 0) out.push(x.hash()); }); return [...out, b.hash()]; };
  assert.deepEqual(go(true), go(false));
});
test('worldRev 沒變，world 就一模一樣；彈坑、火熄了、建物毀了、船沉在淺水，每一樣都會讓它變', () => {
  const h = {}, b = open({ ...BUSY(), worldState: OLD() }, spy(h)), press = hands(4); let rev = b.snapshot().worldRev, was = copy(b), turns = 0;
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
  const b = open({ ...BUSY(), worldState: OLD() }), press = hands(4); run(b, 30, press); const c = b.core.restoreBattle(b.save(), RULES); assert.ok(!('code' in c), JSON.stringify(c).slice(0, 80));
  assert.deepEqual(c.snapshot().world, b.snapshot().world); assert.equal(c.snapshot().worldRev, b.snapshot().worldRev); assert.notEqual(c.snapshot().world.marks, b.snapshot().world.marks, '讀回來的是另一份');
  for (let i = 0; i < 20; i++) { run(b, 1); run(c, 1); assert.equal(copy(c), copy(b), `再 ${i + 1} 秒`); assert.equal(c.snapshot().worldRev, b.snapshot().worldRev); }
});
test('除錯模式的 world 改不動，也碰不到模擬那一份', () => {
  const h = {}, b = open({ worldState: OLD() }, { ...spy(h), freeze: true }), w = b.snapshot().world;
  for (const f of [() => { w.marks.push({}); }, () => { w.marks[0].radiusM = 99; }, () => { w.wrecks[0].at[0] = 9; }, () => { w.props = []; }]) assert.throws(f); assert.notEqual(w.marks, h.live.marks); assert.equal(h.live.marks[0].radiusM, 6);
});
