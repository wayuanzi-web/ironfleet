// 挑效果、收事件、去重、合併、撐著的那些、名額與閃爍。不碰畫面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { gather, held, merge, pointOf, standing } from '../director/gather.js';
import { find, fits, impactFx, look, weaponFx, zoneFx } from '../director/pick.js';
import { makeGlare, makeKnob, ringOf } from '../director/ration.js';
const D = {
  weapons: [{ class: ['gun'], charge: false, trail: 'trail.a', burst: [{ mat: ['water'], id: 'splash.a' }, { id: 'debris.a' }], dud: 'debris.a', launch: 'muzzle.a' }, { class: ['bomb'], burst: 'blast.a', dud: 'debris.dud' }, { class: ['shell'], from: ['ship'], overMm: 200, launch: 'muzzle.big', burst: 'blast.a' }, { class: ['shell'], launch: 'muzzle.small', burst: 'blast.a' }],
  results: { ricochet: 'debris.ric' }, units: { ship: { fire: 'fire.ship', hurt: 'smoke.light', cookoff: 'blast.ord', big: { overKg: 2000, cookoff: 'blast.mag' } }, air: { fire: 'fire.air', hurt: 'smoke.air', crash: 'break.crash', breakup: 'break.air' }, fixed: { cookoff: 'blast.ammo' } },
  zones: { turret: { destroyed: ['blast.turret', 'fire.ship'], suppressed: ['smoke.light'], chain: ['fire.flash'] }, '': { destroyed: ['fire.ship'] } }, zonesBy: { air: { '': { suppressed: ['smoke.air'], destroyed: ['fire.air'] } } },
  events: { 'cookoff-start': ['fire.precook'], crack: ['break.hull'], capsize: ['splash.cap'], submerge: ['splash.sink'], 'submerge-whole': ['splash.sink'] }, world: { fires: 'fire.build', oil: 'fire.oil', slicks: 'leak.slick', wrecks: 'leak.flood' }, points: { fire: ['fire_'], blast: ['fire_'] }, builtin: 'blast.a',
};
const HULL = { points: { fire_one: { at: [0, 10, -20], dir: [0, 1, 0], sizeM: 5, zone: 't1' } }, zones: [{ zone: 't1', kind: 'turret', at: [0, 8, -20] }, { zone: 't2', kind: 'turret', at: [0, 8, 30], r: 2 }] };
const ship = (/** @type {any} */ x = {}) => ({ id: 1, unit: 'a', pos: [100, 0, 0], rot: [0, 0, 0, 1], vel: [0, 0, -5], life: 'ok', zones: { t1: { state: 'ok', fire: 0 }, t2: { state: 'ok', fire: 0 } }, ...x });
const book = { defaults: D, unit: (/** @type {string} */ id) => ({ a: { class: 'ship' }, p: { class: 'air', massKg: 3000 } })[id], hull: () => HULL, weapon: (/** @type {string} */ id) => /** @type {any} */ ({ w: { class: 'bomb', chargeKg: 100 }, g: { class: 'gun', calMm: 12 } })[id], land: (/** @type {number} */ x) => x > 500, stepSec: 1 / 60 };
const snap = (/** @type {any[]} */ units = [ship()], /** @type {any[]} */ shots = [], x = {}) => /** @type {any} */ ({ step: 100, t: 100 / 60, units: new Map(units.map(u => [u.id, u])), shots: new Map(shots.map(s => [s.id, s])), ...x });
const hit = (/** @type {any} */ x = {}) => ({ at: [0, 0, 0], vel: [0, -100, 0], normal: [0, 1, 0], chargeKg: 100, weapon: 'bomb', result: 'burst', medium: 'skin', mat: 'steel', depthM: 0, radiusM: 10, ...x });
const ev = (/** @type {any} */ x) => /** @type {any} */ ({ id: 7, step: 100, tau: 0.5, ...x });

test('條件：每一格都要符合；沒寫條件的都符合', () => { assert.ok(fits(undefined, {})); assert.ok(fits({ medium: ['air'], mat: ['none'] }, { medium: 'air', mat: 'none' })); assert.ok(!fits({ medium: ['air'], mat: ['none'] }, { medium: 'air', mat: 'steel' })); });
test('武器：自己寫的優先，沒寫查預設；口徑與從哪裡打出來會分', () => {
  assert.equal(weaponFx(D, { class: 'shell', calMm: 400 }, 'launch', {}, 'ship'), 'muzzle.big'); assert.equal(weaponFx(D, { class: 'shell', calMm: 120 }, 'launch', {}, 'ship'), 'muzzle.small'); assert.equal(weaponFx(D, { class: 'shell', calMm: 400 }, 'launch', {}, 'vehicle'), 'muzzle.small');
  assert.equal(weaponFx(D, { class: 'bomb', fx: { burst: 'blast.own' } }, 'burst', {}), 'blast.own'); assert.equal(weaponFx(D, { class: 'laser' }, 'burst', {}), undefined);
});
test('命中：啞彈、跳彈照結果；打進海裡照介質', () => {
  assert.equal(impactFx(D, hit({ result: 'dud' }), { class: 'bomb', chargeKg: 100 }), 'debris.dud'); assert.equal(impactFx(D, hit({ result: 'ricochet' }), { class: 'gun' }), 'debris.ric');
  assert.equal(impactFx(D, hit({ medium: 'surface', mat: 'water', result: 'ricochet' }), { class: 'gun' }), 'splash.a'); assert.equal(impactFx(D, hit({ fx: 'blast.vap' }), { class: 'bomb', chargeKg: 1 }), 'blast.vap'); assert.equal(impactFx(D, hit({ weapon: 'bomb' }), null), 'blast.a');
});
test('同一發彈炸到三艘，只演一次；直接命中的那一筆說了算', () => {
  const s = snap([ship(), ship({ id: 2 }), ship({ id: 3 })]), near = (/** @type {number} */ t) => ev({ kind: 'hit', shot: 9, target: t, weapon: 'w', impact: hit({ result: 'near-miss', medium: 'surface' }) });
  const out = gather([near(2), ev({ kind: 'hit', shot: 9, target: 1, weapon: 'w', impact: hit() }), near(3)], s, book); assert.equal(out.length, 1); assert.equal(out[0].dose.medium, 'skin'); assert.equal(out[0].unit, 1);
  assert.equal(gather([near(2), near(3)], s, book).length, 1); assert.equal(gather([near(2), ev({ ...near(3), shot: 10 })], s, book).length, 2);
});
test('演的時刻是事件那一刻，不是收到的那一格', () => { const s = snap(), a = gather([ev({ kind: 'miss', shot: 1, weapon: 'w', step: 98, tau: 0.25, impact: hit() })], s, book)[0]; assert.ok(Math.abs(a.t - (s.t - 2.75 / 60)) < 1e-9); });
test('時間表的爆炸只說在表面：那裡是陸地就當土，是海就當水', () => { const at = (/** @type {number} */ x) => gather([ev({ kind: 'blast', impact: hit({ at: [x, 0, 0], medium: 'surface', mat: 'none' }) })], snap(), book)[0].dose; assert.deepEqual([at(900).medium, at(900).mat], ['ground', 'soil']); assert.deepEqual([at(0).medium, at(0).mat], ['surface', 'water']); });
test('一區被打壞：一次性的由事件演，會一直冒的不在這裡演', () => { const out = gather([ev({ kind: 'zone', target: 1, data: { zone: 't1', state: 'destroyed' } })], snap(), book); assert.deepEqual(out.map(c => c.id), ['blast.turret']); assert.deepEqual(out[0].at, [100, 10, -20]); });
test('分區沒有點就用分區自己的位置；連分區都沒有也不出錯', () => { assert.deepEqual(pointOf(D, HULL, 't2', 'fire.ship').at, [0, 9, 30].map((v, i) => i === 1 ? 8 + 2 : v)); assert.deepEqual(pointOf(D, null, 'x', 'fire.ship').at, [0, 1, 0]); });
test('兵器檔自己寫的分區效果優先', () => { assert.deepEqual(zoneFx(D, { class: 'ship' }, { kind: 'turret', fx: { destroyed: [{ id: 'blast.own' }] } }, 'destroyed'), [{ id: 'blast.own' }]); assert.deepEqual(zoneFx(D, { class: 'air' }, { kind: 'turret' }, 'destroyed'), [{ id: 'fire.air' }]); });
test('不認得的事件、找不到的單位、沒登記的武器：略過，不丟例外', () => { assert.deepEqual(gather([ev({ kind: 'whatever', target: 1, data: {} }), ev({ kind: 'zone', target: 99, data: { zone: 'x', state: 'destroyed' } }), ev({ kind: 'fire', who: 1, weapon: 'none', data: {} })], snap(), book), []); });

test('撐著的只看現在的狀態：同一份快照算幾次都一樣，火滅了就沒有', () => {
  const s = snap([ship({ zones: { t1: { state: 'destroyed', fire: 0.8 }, t2: { state: 'ok', fire: 0 } } })]), a = standing(s, book, null); assert.deepEqual([...a.keys()], ['1:t1:fire.ship']); assert.deepEqual([...standing(s, book, null)], [...a]);
  assert.deepEqual([...standing(snap([ship({ zones: { t1: { state: 'destroyed', fire: 0 } } })]), book, null).values()].map(x => x.id), ['smoke.light']); assert.equal(standing(snap(), book, null).size, 0); assert.equal(standing(snap([ship({ life: 'gone', zones: { t1: { state: 'destroyed', fire: 1 } } })]), book, null).size, 0);
});
test('持續的火、油、船骸：組裝的人交進來；快照自己帶了就用快照的', () => {
  const world = { fires: [{ id: 1, at: [1, 0, 1], radiusM: 10, fire: 0.5 }], slicks: [{ id: 2, at: [5, 0, 5], radiusM: 60, burning: true }], wrecks: [{ id: 3, at: [0, -50, 0] }] }; assert.deepEqual([...standing(snap(), book, world).values()].map(x => x.id).sort(), ['fire.build', 'fire.oil', 'leak.flood', 'leak.slick']);
  assert.equal(standing(snap([ship()], [], { world: { fires: [], slicks: [], wrecks: [] } }), book, world).size, 0); assert.equal(standing(snap(), book, { fires: null }).size, 0);
});
test('一次性與撐著的分得開', () => { assert.ok(held('fire.ship') && held('smoke.light') && held('leak.slick')); assert.ok(!held('fire.flash') && !held('blast.he') && !held('smoke.after-blast')); });
test('一格太多就合併：不超過名額，炸藥量一公斤不少，玩家打的記號留著', () => {
  const cue = (/** @type {number} */ i, x = {}) => /** @type {any} */ ({ id: 'blast.a', at: [i, 0, 0], t: 0, seed: i, dose: { chargeKg: 10 }, ...x }), all = Array.from({ length: 100 }, (_, i) => cue(i, i === 99 ? { hand: true } : {})), out = merge(all, 8);
  assert.equal(out.length, 8); assert.equal(out.reduce((s, c) => s + (c.dose.chargeKg ?? 0), 0), 1000); assert.ok(out.some(c => c.hand)); assert.equal(all[0].dose.chargeKg, 10, '原來的清單不改'); assert.equal(merge(all, 100), all);
});
test('找不到的效果：改過名的照舊找得到，再來同一族，再來內建那一個', () => {
  const T = /** @type {any} */ ({ 'blast.a': { id: 'blast.a', moved: { 'blast.old': 'blast.b' } }, 'blast.b': { id: 'blast.b' }, 'fire.x': { id: 'fire.x' } }); assert.equal(find(T, 'blast.old', 'blast.a').id, 'blast.b'); assert.equal(find(T, 'blast.old', 'blast.a').why, '');
  assert.equal(find(T, 'fire.none', 'blast.a').id, 'fire.x'); assert.ok(find(T, 'fire.none', 'blast.a').why); assert.equal(find(T, 'wind.none', 'blast.a').id, 'blast.a'); assert.equal(find({}, 'a.b', 'blast.a').spec, null); assert.equal(find(T, 'constructor', 'blast.a').id, 'blast.a');
});
test('樣子：由上往下第一個符合的，都不符合用最外層', () => { const s = /** @type {any} */ ({ parts: [{ p: 'a' }], then: ['x'], looks: { w: { when: { medium: ['surface'] }, parts: [{ p: 'b' }], then: [] }, d: { when: { medium: ['air'] }, parts: 'default' } } }); assert.deepEqual(look(s, { medium: 'surface' }), { name: 'w', parts: [{ p: 'b' }], then: [] }); assert.deepEqual(look(s, { medium: 'air' }).parts, s.parts); assert.deepEqual(look(s, { medium: 'skin' }), { name: '', parts: s.parts, then: ['x'] }); });

test('越遠越省；大的效果、玩家親手打的，在遠處也演得完整', () => { const k = { m: [300, 1000, 4000], refM: 60 }; assert.deepEqual([100, 500, 2000, 9000].map(d => ringOf(d, 60, 1, false, k)), [0, 1, 2, 3]); assert.equal(ringOf(2000, 600, 1, false, k), 0); assert.equal(ringOf(9000, 60, 1, true, k), 0); assert.equal(ringOf(290, 60, 1, false, k, 0.5), 1); });
test('大閃：任何一秒之內最多三次，慢慢來就都給', () => {
  const g = makeGlare({ perSec: 3 }), yes = []; for (let i = 0; i < 300; i++) if (g.ask(i * 0.02)) yes.push(i * 0.02); for (const t of yes) assert.ok(yes.filter(x => x >= t && x < t + 1 - 1e-9).length <= 3); assert.ok(yes.length >= 15);
  g.clear(); g.push(0, 1, 0.5); assert.ok(g.level(0) > g.level(0.3)); assert.equal(g.level(0.6), 0);
});
test('讓路：一步一步給，給完說沒有了；收回去會回到原樣', () => { const k = makeKnob(); let n = 0; while (k.give()) n++; assert.equal(k.left(), 0); assert.ok(n > 0 && k.now().many < 1); for (let i = 0; i < n; i++) assert.equal(k.takeBack(), 'done'); assert.equal(k.takeBack(), 'full'); assert.deepEqual(k.now(), { reach: 1, many: 1 }); });
