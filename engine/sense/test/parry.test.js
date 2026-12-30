// 打飛著的彈、逐座開砲、情報推到現在、自己這一隊在哪。真的感測加假的武器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, eye, radar, UNITS, quiet, group, setup } from './kit.js';
import { BEHAVIORS, WEAPONS } from '../../core/test/fakes.js';
import { of } from '../../core/test/lab.js';
import { meet, TOUCH_M } from '../../core/parry.js';
import { times } from '../../core/guns.js';
import { openIntel } from '../../core/intel.js';

const T = setup().tables, STILL = { kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } };
const GUNS = 12, ROUNDS = 8;
/** 守的一方：看到飛彈，十二座砲每 6 步各射一枚（一枚 8 發）。攻的一方從 4 公里外射一枚飛彈過來 */
function raid({ side = 'blue', hp = 20, blind = false, hot = true, flak = false, sensors = [eye(), radar()], power = 3, sec = 30, cut = 0, rounds = 90000, seen = [] } = {}) {
  const foe = side === 'blue' ? 'red' : 'blue', S = BEHAVIORS.static;
  const B = { ...BEHAVIORS, static: { ...S, create: d => ({ ...S.create(d), id: d.id, saw: 0, t: 0 }),
    think(s, q, list, ...r) { s.saw = list.find(c => c.type === 'missile')?.id ?? 0; if (s.spec.tag === 'aa') seen.push({ list: structuredClone(list), mates: structuredClone(q.mates), id: s.id }); return S.think(s, q, list, ...r); },
    control(s, p, w) { const c = S.control(s, p, w); if (s.spec.tag !== 'aa') return c; s.t++; return { ...c, fire: hot && s.saw && s.t % 6 === 0 ? Array.from({ length: GUNS }, (_, i) => ({ weapon: flak ? 'burst' : 'gun', contact: s.saw, muzzle: 'g' + i, gun: { id: 'g' + i, at: [i - 6, 6, 0], errRad: 0.002, rounds: ROUNDS } })) : [] }; } } };
  // 假的機砲照提前量射、照 errRad 散開；高射砲多一格定時，飛到就炸
  const lead = (w, from, to, rng, s) => { const g = from.gun, p = [...g.at], v = w.speed, q = to.body.pos, u = to.body.vel; let t = 0; for (let i = 0; i < 4; i++) t = Math.hypot(q[0] + u[0] * t - p[0], q[1] + u[1] * t - p[1], q[2] + u[2] * t - p[2]) / v; const r = () => { rng[0] = (rng[0] * 1103515245 + 12345) >>> 0; return rng[0] / 2 ** 32 - 0.5; }, a = [0, 1, 2].map(i => q[i] + u[i] * t - p[i] + r() * g.errRad * v * t), m = Math.hypot(...a); for (let i = 0; i < 3; i++) { s.pos[i] = p[i]; s.vel[i] = a[i] / m * v; } return t; };
  const W = { ...WEAPONS, gun: { ...WEAPONS.gun, canFire: () => '', spawn(w, from, to, _a, rng, s) { if (!from.gun) return WEAPONS.gun.spawn(w, from, to, _a, rng, s); lead(w, from, to, rng, s); s.dies = 240; } }, flak: { ...WEAPONS.flak, canFire: () => '', spawn(w, from, to, _a, rng, s) { s.dies = Math.max(1, Math.round(lead(w, from, to, rng, s) * 60)); } } };
  const weapons = { ...T.weapons, gun: { ...T.weapons.gun, damage: { kind: 'pierce', power } }, burst: { ...T.weapons.gun, class: 'flak', damage: { kind: 'frag', power, radiusM: 25 } }, dart: { ...T.weapons.dart, speed: 290, maxM: 20000, damage: { kind: 'blast', power: 10, radiusM: 0 }, fuzeSpec: { ...(hp === null ? {} : { hp }), signature: { eye: 1, radar: 1 } } } };
  const b = open({ weapons, groups: [group('me', side, 'aa', [0, 0, 0], { count: 2, ...quiet, more: {} }), group('it', foe, 'far', [0, 0, -4000], { order: { to: 'it', do: 'attack', target: 'me' } })],
    rules: { friendlyFire: 'warn', friendlyId: 'always' },
    units: { aa: { ...UNITS.post, tag: 'aa', move: [STILL], sensors: blind ? [] : sensors, zones: [], hp: 100, weapons: [], loadouts: { default: [{ store: 'gun', count: rounds }, { store: 'burst', count: 90000 }] } }, far: { ...UNITS.post, move: [STILL], sensors: [eye({ rangeM: 9000 })], weapons: [{ weapon: 'dart', range: 9000 }], loadouts: { default: [{ store: 'dart', count: 1 }] } } } }, { behaviors: B, weapons: W });
  if (!cut) return { b, ev: run(b, sec), seen };
  const ev = run(b, cut), c = b.core.restoreBattle(structuredClone(b.save()), b.rules); return { b, c, ev, a: run(b, sec), d: run(c, sec) };
}
const downed = ev => of(ev, 'intercepted'), struck = ev => of(ev, 'hit').filter(e => e.weapon === 'dart');

test('兩枚彈什麼時候最近：迎面、擦過、離開、已經碰到', () => {
  const s = (prev, pos) => ({ prev, pos }); const f = (a, b, r = 1, end = 1) => meet(/** @type {any} */ (a), /** @type {any} */ (b), r, end);
  assert.ok(Math.abs(f(s([0, 0, 0], [10, 0, 0]), s([10, 0, 0], [0, 0, 0])) - 0.45) < 1e-9); assert.equal(f(s([0, 0, 0], [10, 0, 0]), s([5, 1.2, 0], [5, 1.2, 0])), -1);
  assert.equal(f(s([0, 0, 0], [-10, 0, 0]), s([5, 0, 0], [5, 0, 0])), -1); assert.equal(f(s([0, 0, 0], [1, 0, 0]), s([0.5, 0, 0], [9, 0, 0])), 0); assert.equal(f(s([0, 0, 0], [10, 0, 0]), s([9, 0, 0], [9, 0, 0]), 1, 0.5), -1); assert.ok(TOUCH_M > 0);
});
test('看得到的飛彈打得掉：雙方都一樣；打掉的不傷人，事件說是誰打的、落空的原因是被攔截', () => {
  const got = ['blue', 'red'].map(side => { const { ev } = raid({ side }); assert.equal(downed(ev).length, 1, side); assert.equal(struck(ev).length, 0, side); const e = downed(ev)[0], m = of(ev, 'miss').filter(x => x.weapon === 'dart'); assert.equal(m.length, 1); assert.equal(m[0].data.why, 'intercepted'); assert.equal(m[0].shot, e.data.shot); assert.equal(e.weapon, 'gun'); assert.ok([1, 2].includes(e.who) && e.credit === e.who); assert.equal(m[0].who, 3); return e.step; });
  assert.ok(Math.abs(got[0] - got[1]) < 120, String(got));
});
test('不打就會挨打；看不到就打不到：沒有感測器的砲一發都不射', () => {
  const a = raid({ hot: false }); assert.equal(downed(a.ev).length, 0); assert.equal(struck(a.ev).length, 1);
  const c = raid({ blind: true }); assert.equal(of(c.ev, 'fire').filter(e => e.weapon === 'gun').length, 0); assert.equal(struck(c.ev).length, 1);
});
test('沒寫耐久的打不掉；耐久越高越難打', () => {
  assert.equal(struck(raid({ hp: null }).ev).length, 1); const t = [6, 60, 240].map(hp => downed(raid({ hp }).ev)[0]?.step ?? Infinity); assert.ok(t[0] <= t[1] && t[1] <= t[2] && t[0] < t[2], String(t));
});
test('高射砲在空中炸開，半徑內的飛彈也會被打掉', () => { const { ev } = raid({ flak: true, hp: 40 }); assert.equal(downed(ev).length, 1); assert.equal(downed(ev)[0].weapon, 'burst'); assert.equal(struck(ev).length, 0); });
test('逐座開砲：同一步每一座都射得出去，砲口在各自的位置；一枚扣 8 發，最後不滿 8 發的也射得出去', () => {
  const { ev } = raid({ hp: null, sec: 12, rounds: 100 }), f = of(ev, 'fire').filter(e => e.weapon === 'gun'), first = f.filter(e => e.step === f[0].step && e.who === f[0].who); assert.equal(first.length, GUNS); assert.equal(new Set(first.map(e => e.data.muzzle)).size, GUNS);
  for (const who of [1, 2]) assert.equal(f.filter(e => e.who === who).length, GUNS + 1);
});
test('存下再還原，接著打的結果一樣：飛彈的耐久、一枚幾發都在', () => {
  const when = downed(raid({ hp: 240 }).ev)[0].step / 60, { a, d } = raid({ hp: 240, cut: when - 0.4 }); assert.equal(downed(a).length, 1); assert.deepEqual(d.map(e => [e.kind, e.step, e.who, e.shot]), a.map(e => [e.kind, e.step, e.who, e.shot]));
});
test('自己這一隊在哪：只有同一隊、還能動的；知道自己是幾號', () => {
  const { seen } = raid({ sec: 3 }); assert.ok(seen.length > 10); for (const x of seen) { assert.deepEqual(x.mates.map(m => m.index), [0, 1]); assert.ok([1, 2].includes(x.id)); for (const m of x.mates) assert.deepEqual(Object.keys(m).sort(), ['half', 'hdg', 'index', 'pos', 'speed']); }
});
test('情報每一筆都寫著是第幾步的位置', () => {
  const { seen } = raid({ hp: null, sec: 12 }); let n = 0, last = null;
  for (const x of seen) for (const c of x.list) { assert.ok(Number.isInteger(c.step)); if (c.type !== 'missile') continue; n++; if (last && last.step !== c.step) assert.equal((c.step - last.step) % 15, 0); last = c; } assert.ok(n > 5);
});
test('一枚代表好幾發：扣的、破口照發數乘，著火是每一發各一次機會', () => { const d = { power: 3, holeM2: 0.1, igniteP: 0.1 }; times(d, 1); assert.deepEqual(d, { power: 3, holeM2: 0.1, igniteP: 0.1 }); times(d, 8); assert.equal(d.power, 24); assert.ok(Math.abs(d.igniteP - (1 - 0.9 ** 8)) < 1e-12); });

/** 交給武器的那一份：第 `step` 步時，情報寫著第 0 步的位置 */
const markAt = (step, c) => openIntel({ S: { step, intel: {}, squads: [] }, R: {}, spec: {}, always: true }).markOf({ id: 1, type: '', errM: 9, bearingOnly: false, pos: [0, 50, 0], vel: [100, 0, -20], step: 0, ...c });
test('瞄準的位置照情報的速度推到現在，最多 2 秒；只有方位的一公尺都不推；情報那一份不動', () => {
  const c = { pos: [0, 50, 0], vel: [100, 0, -20] }; assert.deepEqual(markAt(60, c).body.pos, [100, 50, -20]); assert.deepEqual(markAt(120, c).body.pos, [200, 50, -40]); assert.deepEqual(markAt(3600, c).body.pos, [200, 50, -40]); assert.deepEqual(c.pos, [0, 50, 0]);
  const m = markAt(60, { bearingOnly: true }); assert.deepEqual([m.body.pos, m.bearingOnly], [[0, 50, 0], true]);
});
test('跟丟以後：情報的位置與它寫的那一步一起往前走，瞄準的最多再推 2 秒，不會跟著真的位置轉', () => {
  const it = group('it', 'red', 'track', [0, 0, -5000], { ...quiet, speed: 12, hdg: Math.PI / 2 }), R = radar({ updateSec: 3, errM: 0, errRad: 0 }), b = open({ groups: [group('me', 'blue', 'post', [0, 0, 0], quiet), it], units: { post: { ...UNITS.post, sensors: [R] } }, events: [{ id: 'smoke', when: { t: 20 }, do: { area: { id: 's', kind: 'smoke', at: [0, 0, -2500], radiusM: 2000, topM: 4000, blocks: ['eye', 'radar'] } } }] });
  run(b, 19); const at = () => b.intel('blue').find(c => c.unit === 2); let last = structuredClone(at()), lost = 0; assert.ok(last);
  for (let i = 0; i < 40; i++) { b.step(15); const c = at(); if (!c) break; if (c.ageSec > 0) { lost++; const t = (c.step - last.step) / 60; for (const k of [0, 2]) assert.ok(Math.abs(c.pos[k] - last.pos[k] - last.vel[k] * t) < 0.01, `第 ${i} 輪`); assert.ok(b.clock.step - c.step <= 180 + 15); } last = structuredClone(c); }
  assert.ok(lost > 10, String(lost));
});
