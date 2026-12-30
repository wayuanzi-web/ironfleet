// 分批進場（CAP-95）：總數固定、同時在場守上限、慢打也會來、名額滿就待命、清光就贏、存了再讀接著來。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of, finish } from './lab.js';
import { SPECS, ARMS, BEHAVIORS, SLOTS, RULES, group, setup, parts } from './fakes.js';
import { enlist, lineUp } from '../roster.js';
import { makeCore } from '../index.js';

/** 會自己沒的：進場幾秒後沉（墜）。時間寫在兵器表，存了再讀、重播都一樣 */
const mortal = B => ({ ...B, create: d => ({ ...B.create(d), age: 0 }), step(s, c, w, i, k) { B.step(s, c, w, i, k); if (i === 0 && s.spec.fuse && ++s.age === Math.round(s.spec.fuse * 60)) { s.life = 'dying'; s.sinkClass = 'test'; } } });
const P = { behaviors: { ...BEHAVIORS, surface: mortal(BEHAVIORS.surface), static: mortal(BEHAVIORS.static), 'fixed-wing': mortal(BEHAVIORS['fixed-wing']) } };
const units = { ...SPECS, boat: { ...SPECS.hull, weapons: [], loadouts: {}, fuse: 10 }, boat2: { ...SPECS.hull, weapons: [], loadouts: {}, fuse: 10 }, rock: { ...SPECS.post, weapons: [], loadouts: {}, fuse: 8 }, bird: { ...SPECS.jet, weapons: [], loadouts: {}, fuse: 9 } }, tables = { ...setup().tables, units };
const R = { refillSec: {}, comboSec: 10, showCombo: true, respawnSec: 3, failAfterSec: 1200, usedSec: 0 };
const entry = (id, base, x = {}) => ({ id, groups: [id], base, total: base * (x.times ?? 2), batch: 2, liveMax: 3, nextAt: 1, maxWaitSec: 40, gapSec: 5, lastTogether: 1, from: 'same', queue: [], spots: [], launchFrom: null, stoppedSec: 20, ...x });
const play = (groups, scale, x = {}) => open({ tables, groups, scale, rampage: R, goal: { win: { cleared: { group: 'any', atLeast: 'all' } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, ...x }, P);
const view = (b, id) => b.snapshot().rampage.groups.find(g => g.group === id);
/** 一步一步跑，記每一步在場幾個 */
const watch = (b, id, sec) => { const most = { n: 0 }, ev = run(b, sec, () => { let n = 0; for (const u of b.snapshot().units.values()) if (u.group === id && u.life !== 'dying' && u.life !== 'gone') n++; most.n = Math.max(most.n, n); }); return { ev, most: most.n }; };

test('2 倍、3 倍：總數剛好是底數乘倍數，同時在場不超過上限，清光就贏', () => {
  for (const times of [2, 3]) {
    const b = play([group('foe', 'red', 'boat', [0, 0, 0], { count: 4 })], [entry('foe', 4, { times })]); assert.equal(view(b, 'foe').total, 4 * times); assert.equal(view(b, 'foe').entered, 3);
    const { ev, most } = watch(b, 'foe', 400); assert.equal(most, 3); assert.equal(of(ev, 'end')[0]?.data.outcome, 'win'); const c = b.result().counts.foe; assert.equal(c.entered, 4 * times); assert.equal(c.sunk, 4 * times);
  }
});
test('叫了以後等 gapSec 才進來，畫面先知道方向；同一批錯開進', () => {
  const b = play([group('foe', 'red', 'boat', [0, 0, 0], { count: 3 })], [entry('foe', 3, { nextAt: 0, from: [{ at: [8000, 0, 6000], hdg: 0, speed: 0 }] })]); run(b, 10.5); const v = view(b, 'foe');
  assert.equal(v.state, 'countdown'); assert.ok(v.nextSec > 4 && v.nextSec <= 5, String(v.nextSec)); assert.ok(Math.abs(v.fromDeg - 90) < 3, String(v.fromDeg)); assert.equal(v.batch, 2); assert.equal(v.batches, 3);
  const at = of(run(b, 6), 'spawn').map(e => e.step); assert.equal(at.length, 2); assert.equal(at[1] - at[0], 12);
});
test('打不掉：滿 40 秒下一批照樣來，到上限就待命，空出來才進', () => {
  const tough = { ...tables, units: { ...units, boat: { ...units.boat, fuse: 100 } } }, b = play([group('foe', 'red', 'boat', [0, 0, 0], { count: 2 })], [entry('foe', 2, { times: 3, liveMax: 3, batch: 2, nextAt: 0 })], { tables: tough });
  // 開場 3 個（上限）；40 秒叫下一批，45 秒該進卻滿了
  const a = run(b, 44); assert.equal(of(a, 'wave').filter(e => e.data.state === 'called').length, 1); const c = run(b, 4); assert.equal(of(c, 'spawn').length, 0); assert.equal(of(c, 'wave')[0].data.state, 'standby'); assert.equal(view(b, 'foe').state, 'standby'); assert.equal(view(b, 'foe').nextSec, null);
  const d = run(b, 56); assert.equal(of(d, 'spawn').length, 2); assert.ok(of(d, 'spawn')[0].step >= 6000 && of(d, 'spawn')[0].step < 6010, String(of(d, 'spawn')[0].step));
});
test('maxWaitSec 寫 null：只看剩幾個，再久也不來', () => {
  const tough = { ...tables, units: { ...units, boat: { ...units.boat, fuse: 100 } } }, b = play([group('foe', 'red', 'boat', [0, 0, 0], { count: 2 })], [entry('foe', 2, { nextAt: 0, liveMax: 2, maxWaitSec: null })], { tables: tough });
  assert.equal(of(run(b, 90), 'wave').length, 0);
});
test('那一類的名額滿了：先待命，照進場表的先後補', () => {
  const b = play([group('one', 'red', 'boat', [0, 0, 0], { count: 2 }), group('two', 'red', 'boat', [4000, 0, 0], { count: 2 })], [entry('one', 2, { liveMax: 2, nextAt: 0, batch: 2 }), entry('two', 2, { liveMax: 2, nextAt: 0, batch: 2 })], { slots: { ...SLOTS, ship: 3 } });
  assert.equal(view(b, 'one').entered, 2); assert.equal(view(b, 'two').entered, 1); assert.equal(view(b, 'two').state, 'standby'); let most = 0;
  const ev = run(b, 200, () => { let n = 0; for (const u of b.snapshot().units.values()) if (u.life === 'ok' && u.group !== 'pilot') n++; most = Math.max(most, n); }); assert.equal(most, 3); assert.equal(of(ev, 'end')[0]?.data.outcome, 'win');
});
test('最後兩批一起進（lastTogether）', () => {
  const b = play([group('foe', 'red', 'boat', [0, 0, 0], { count: 3 })], [entry('foe', 3, { times: 3, liveMax: 6, nextAt: 0, batch: 1, lastTogether: 3 })]); assert.equal(view(b, 'foe').batches, 2);
  assert.equal(of(run(b, 17), 'spawn').length, 3);
});
test('好幾隊併成一群：照原來的比例輪流；queue 照順序換型號，用完就用原來那一型', () => {
  const n = { a: { count: 1, unit: 'x' }, b: { count: 2, unit: 'y' }, c: { count: 6, unit: 'z' } }, l = lineUp({ groups: ['a', 'b', 'c'], total: 27, queue: [{ unit: 'y' }, { unit: 'z' }, { unit: 'w' }] }, id => n[id]);
  assert.equal(l.length, 27); assert.ok(l.slice(0, 9).every(x => !x.extra)); assert.deepEqual(['a', 'b', 'c'].map(g => l.slice(0, 9).filter(x => x.group === g).length), [1, 2, 6]); assert.deepEqual(l.slice(9, 12).map(x => x.unit), ['y', 'z', 'w']); assert.equal(l[9].group, 'b'); assert.equal(l[10].group, 'c');
  const rest = l.slice(12); assert.ok(rest.filter(x => x.unit === 'z').length >= 9 && rest.some(x => x.unit === 'x') && rest.some(x => x.unit === 'y'));
});
test('底數比原來的少：多的那幾個這一場就沒有', () => {
  const b = play([group('foe', 'red', 'boat', [0, 0, 0], { count: 6 })], [entry('foe', 1, { liveMax: 2, nextAt: 0 })]); assert.equal(view(b, 'foe').total, 2); assert.equal(of(finish(b, 60).ev, 'end')[0].data.outcome, 'win');
});
test('不會動的：打掉一座開下一個位置；位置用完，重新啟用打掉的那一處', () => {
  const b = play([group('post', 'red', 'rock', [0, 0, 0])], [entry('post', 1, { times: 3, batch: 1, liveMax: 1, nextAt: 0, spots: [{ at: [700, 0, 0], hdg: 0, speed: 0 }] })]), at = [];
  run(b, 60, () => { for (const u of b.snapshot().units.values()) if (u.group === 'post' && !at.some(x => x[0] === u.id)) at.push([u.id, Math.round(u.pos[0])]); }); assert.deepEqual(at.map(x => x[1]), [0, 700, 0]);
});
test('事件才進場的群：進來以後才歸進場表管，沒進來以前不補', () => {
  const b = play([group('foe', 'red', 'boat', [0, 0, 0], { count: 3, enter: 'event' })], [entry('foe', 3)], { events: [{ id: 'come', when: { t: 20 }, do: { spawn: 'foe' } }] });
  assert.equal(of(run(b, 19), 'spawn').length, 0); assert.equal(view(b, 'foe').entered, 0); assert.equal(of(run(b, 3), 'spawn').length, 3); assert.equal(of(run(b, 200), 'end')[0]?.data.outcome, 'win');
});
test('從母艦來的：在母艦那裡出現；母艦沉了後面的不再放，當場算清掉', () => {
  const t = { ...tables, units: { ...units, flat: { ...SPECS.deck, fuse: 20 } } }, b = play([group('cv', 'red', 'flat', [3000, 0, 0]), group('cap', 'red', 'bird', [0, 800, 0], { count: 2, speed: 160 })], [entry('cap', 2, { times: 3, liveMax: 2, nextAt: 0, batch: 2, launchFrom: 'cv' })], { tables: t });
  let first = null; const ev = run(b, 70, () => { for (const u of b.snapshot().units.values()) if (u.group === 'cap' && u.id > 3 && !first) first = [...u.pos]; }); assert.ok(Math.abs(first[0] - 3000) < 200, String(first)); assert.equal(of(ev, 'end')[0]?.data.outcome, 'win'); const c = b.result().counts.cap; assert.ok(c.entered >= 4 && c.entered < 6, JSON.stringify(c));
});
test('同一批不疊在一起', () => {
  const b = play([group('foe', 'red', 'boat', [0, 0, 0], { count: 4 })], [entry('foe', 4, { liveMax: 8, batch: 4, nextAt: 4 })]); run(b, 8); const l = [...b.snapshot().units.values()].filter(u => u.group === 'foe'); assert.equal(l.length, 8);
  // 開場那四艘照戰役檔擺，不動；多出來的離每一艘都比船身遠
  for (const u of l.slice(4)) for (const o of l) if (o !== u) assert.ok(Math.hypot(u.pos[0] - o.pos[0], u.pos[2] - o.pos[2]) > 130, `${u.id} ${o.id}`);
});
test('船被打停滿 20 秒：讓出名額，下一批補進來；寫 null 的一直佔著', () => {
  const stop = { ...BEHAVIORS.surface, create: d => ({ ...BEHAVIORS.surface.create(d), power: d.initial.power !== 'off' }) }, mk = stoppedSec => open({ tables: { ...tables, units: { ...units, boat: { ...units.boat, fuse: 0, zones: SPECS.hull.zones } } }, groups: [group('foe', 'red', 'boat', [0, 0, 0], { count: 2, more: { initial: { all: 'destroyed', power: 'off' } } })], scale: [entry('foe', 2, { liveMax: 2, nextAt: 0, maxWaitSec: null, stoppedSec })], rampage: R, goal: { ...setup().goal, win: { t: 900 } } }, { ...P, behaviors: { ...P.behaviors, surface: stop } });
  const a = mk(20), e = run(a, 40); assert.ok(of(e, 'spawn').length === 0 || of(e, 'spawn')[0].step >= 1500, '還沒滿 20 秒不補'); const b = mk(null); assert.equal(of(run(b, 60), 'spawn').length, 0);
});
test('存了再讀、照紀錄重播，和一路跑下來一樣', () => {
  const go = () => play([group('foe', 'red', 'boat', [0, 0, 0], { count: 4 }), group('post', 'red', 'rock', [900, 0, 900])], [entry('foe', 4, { from: [{ at: [8000, 0, 6000], hdg: 0, speed: 5 }, { at: [-8000, 0, 0], hdg: 1, speed: 5 }] }), entry('post', 1, { times: 3, batch: 1, liveMax: 1, nextAt: 0 })]);
  for (const cut of [12, 16.1, 33]) { const a = go(); run(a, cut); const b = makeCore(parts(P)).restoreBattle(JSON.parse(JSON.stringify(a.save(), (_k, v) => v instanceof Uint8Array ? { u8: [...v] } : v), (_k, v) => v?.u8 ? new Uint8Array(v.u8) : v), RULES); run(a, 60); run(b, 60); assert.equal(a.hash(), b.hash(), String(cut)); }
});
test('沒開無雙：編號、結果和沒有這一塊時一樣', () => {
  const b = open({ tables }, P); assert.deepEqual([...b.snapshot().units.keys()], [1, 2]); assert.equal(b.snapshot().rampage, null);
});
void ARMS;
test('帶進後一段的：原來的、多出來的都是前一段的同一艘；沒帶到的才是新的', () => {
  const carried = ['0:7', '0:8', '0:9'].map((same) => ({ same })), made = enlist({ ...setup({ groups: [group('foe', 'red', 'boat', [0, 0, 0], { count: 2, more: { carried } })], scale: [entry('foe', 2)] }), roles: [] }, units), got = made.units.map((u) => u.same);
  assert.equal(got.length, 4); assert.deepEqual(got.slice(0, 3), ['0:7', '0:8', '0:9']); assert.equal(new Set(got).size, 4);
});
test('前一段換算出 0 個的隊也在進場表上：不當掉、不會再來，清光別的就贏', () => {
  const b = play([group('none', 'red', 'boat', [0, 0, 0], { count: 0 }), group('foe', 'red', 'boat', [0, 0, 0], { count: 2 })], [entry('none', 0), entry('foe', 2)]); assert.equal(view(b, 'none').total, 0); assert.equal(of(run(b, 200), 'end')[0]?.data.outcome, 'win');
});
