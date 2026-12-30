// 船怎麼動：操舵、避碰、少了一艘怎麼補、看到魚雷就轉、之字、淺灘。數字是推估的兩種船（大船、驅逐艦）。七種隊形在 forms-*.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { sea, fleet, watch, units, wrap, group, SHIPS, UNITS, T, quiet, RAD } from './sea.mjs';
import { island, flatSea, WEAPONS, BEHAVIORS } from '../../engine/core/test/fakes.js';
import { makeShip } from '../../engine/ship/index.js';
import { sail, steer } from '../../engine/ship/helm.js';

const hull = (x = {}) => ({ pos: [0, 0, 0], vel: [0, 0, 0], hdg: 0, speed: 14, rudder: 0, yaw: 0, push: 1, power: true, jam: null, stuck: false, ...x });
const P = SHIPS.big.move[0].params, turnTo = (s, sec, c) => { for (let i = 0; i < sec * 60; i++) sail(s, c(s), P, 1 / 60); return s; };
test('操舵：滿舵轉得出兵器表寫的角速度、會掉速；舵要十秒才打滿；慢的時候轉得也慢', () => {
  const s = turnTo(hull(), 120, () => ({ throttle: 1, rudder: 1 })); assert.ok(Math.abs(s.speed - 14 * 0.7) < 0.05, String(s.speed)); assert.ok(Math.abs(s.yaw - 2 * RAD * 0.7) < 1e-3); assert.ok(Math.abs(turnTo(hull(), 5, () => ({ throttle: 1, rudder: 1 })).rudder - 0.5) < 0.01);
  const slow = turnTo(hull({ speed: 3 }), 30, () => ({ throttle: 3 / 14, rudder: 1 })); assert.ok(slow.yaw < s.yaw / 3);
});
test('操舵：要它轉到哪就停在哪，不會轉過頭超過 5 度；倒車、沒動力、舵卡住都照物理走', () => {
  for (const to of [0.3, 1.5, -2.5, 3]) { let over = 0; const s = turnTo(hull(), 200, s => { over = Math.max(over, Math.sign(to) * wrap(s.hdg - to)); return { throttle: 0.8, rudder: steer(s, to, P) }; }); assert.ok(Math.abs(wrap(s.hdg - to)) < 0.01, `${to} ${s.hdg}`); assert.ok(over < 5 * RAD, `${to} 過頭 ${over / RAD}`); }
  const back = turnTo(hull({ speed: 0 }), 120, () => ({ throttle: -1, rudder: 0 })); assert.ok(back.speed < -3 && back.pos[2] > 100); const dead = turnTo(hull({ power: false }), 60, () => ({ throttle: 1, rudder: 0 })); assert.ok(dead.speed > 5 && dead.speed < 13); assert.equal(turnTo(hull({ power: false }), 700, () => ({ throttle: 1, rudder: 0 })).speed, 0);
  const jam = hull({ jam: 1 }); let sum = 0, was = 0; turnTo(jam, 400, s => { sum += wrap(s.hdg - was); was = s.hdg; return { throttle: 1, rudder: -1 }; }); assert.ok(sum > 2 * Math.PI, '舵卡右滿舵的一直往右繞圈'); assert.ok(Math.hypot(jam.pos[0], jam.pos[2]) < 1500);
});

/** 真的行為模組，只是在第幾秒替某一艘開很大的洞，讓它自己灌水沉掉 */
const doomed = (id, sec) => { const m = makeShip(); return { ...BEHAVIORS, surface: { ...m, step(s, c, w, i, n) { if (s.id === id && i === 0 && (s.testClock = (s.testClock ?? 0) + 1) === sec * 60) for (const z of [-40, -20, 0, 20, 40]) for (const x of [-5, 5]) m.hurt(s, { kind: 'underwater', local: [x, -2.5, z], holeM2: 40, power: 0, radiusM: 5, cause: 'test' }, w); m.step(s, c, w, i, n); } } }; };
test('縱隊沉了一艘：沉中間的，後面的繞過去往前補；沉帶頭的，第二艘接著帶路；都不撞', () => {
  for (const [n, name] of [[2, '中間'], [0, '帶頭']]) {
    const f = { type: 'column', spacingM: 500 }, go = [fleet('a', 'dd', 5, f, { do: 'goto', at: [0, 0, -60000] })], who = units(sea(go))[n].id, b = sea(go, {}, { behaviors: doomed(who, 30) }), near = watch(b, 480), l = units(b).filter(u => u.life === 'ok' && u.id !== who);
    assert.equal(l.length, 4, `${name}：那一艘要真的沉`); assert.ok(!units(b).some(u => u.id === who && u.life === 'ok')); assert.ok(near > 25, `${name} 最近 ${near.toFixed()}`);
    for (let i = 1; i < 4; i++) { const d = l[i].pos[2] - l[i - 1].pos[2]; assert.ok(Math.abs(d - 500) < 150, `${name} 第 ${i} 艘間距 ${d.toFixed()}`); assert.ok(Math.abs(l[i].pos[0] - l[0].pos[0]) < 60); } assert.ok(l[0].speed > 10 && l[0].pos[2] < -4000, `${name} ${l[0].pos[2]}`);
  }
});
test('兩隊迎面、交叉、追上：都不撞，過了以後回到原來的路', () => {
  const col = { type: 'column', spacingM: 500 }, A = fleet('a', 'dd', 3, col, { do: 'goto', at: [0, 0, -30000] }, { speed: 14 });
  const cases = { 迎面: fleet('b', 'big', 2, col, { do: 'goto', at: [0, 0, 30000] }, { at: [40, 0, -5000], hdg: Math.PI }), 交叉: fleet('b', 'big', 2, col, { do: 'goto', at: [-30000, 0, -2500] }, { at: [2300, 0, -2500], hdg: -Math.PI / 2 }), 左邊來: fleet('b', 'dd', 3, col, { do: 'goto', at: [30000, 0, -2500] }, { at: [-2500, 0, -2500], hdg: Math.PI / 2, speed: 14 }), 追上: fleet('b', 'big', 1, col, { do: 'goto', at: [0, 0, -30000], speed: 5 }, { at: [0, 0, -900], speed: 5 }) };
  for (const k in cases) { const b = sea([A, cases[k]]), near = watch(b, 480); assert.ok(near > 40, `${k} ${near.toFixed()}`); const l = units(b).filter(u => u.group === 'a'); assert.ok(l.every(u => u.pos[2] < -4000 && Math.abs(wrap(u.hdg)) < 0.3), `${k} ${JSON.stringify(l.map(u => [u.pos[0] | 0, u.pos[2] | 0, u.hdg]))}`); }
});
test('驅逐艦圍著大船：大船轉彎，圓陣跟得上、間距誤差在半徑的兩成以內', () => {
  const b = sea([fleet('flag', 'big', 1, undefined, { do: 'follow-route', route: [[0, 0, -4000], [8000, 0, -8000], [30000, 0, -8000]] }), fleet('dd', 'dd', 6, { type: 'ring', spacingM: 1500, around: 'flag' }, { do: 'escort', target: 'flag' })]); let worst = 0;
  const near = watch(b, 900, (l, t) => { if (t < 60) return; const [f, ...d] = l; for (const u of d) worst = Math.max(worst, Math.abs(Math.hypot(u.pos[0] - f.pos[0], u.pos[2] - f.pos[2]) - 1500)); }); assert.ok(near > 100, String(near)); assert.ok(worst < 300, `差 ${worst.toFixed()}`);
});
test('好幾隊跟在大船後面：一隊接一隊排好，不疊在一起', () => {
  const col = { type: 'column', spacingM: 600 }, b = sea([fleet('flag', 'big', 1, col, { do: 'goto', at: [0, 0, -60000] }), fleet('a', 'dd', 2, col, { do: 'follow', target: 'flag' }, { at: [900, 0, 900] }), fleet('b', 'dd', 2, col, { do: 'follow', target: 'flag' }, { at: [-900, 0, 900] })]), near = watch(b, 600); assert.ok(near > 60, String(near));
  const l = units(b), at = l.map(u => u.pos[2] - l[0].pos[2]); assert.ok(l.every(u => Math.abs(u.pos[0]) < 80)); [0, 600, 1200, 1800, 2400].forEach((v, i) => assert.ok(Math.abs(at[i] - v) < 120, at.map(v => v | 0).join(' ')));
});

// ── 魚雷
const FISH = { fish: { ...T.weapons.fish, speed: 22, maxM: 12000, fuzeSpec: { signature: { eye: 0.5 } }, damage: { kind: 'underwater', power: 0, holeM2: 0.01 } } }, tube = { ...UNITS.post, sensors: [{ kind: 'eye', rangeM: 20000 }], zones: [], weapons: [{ weapon: 'fish', range: 11000 }], loadouts: { default: [{ store: 'fish', count: 1 }] } };
/** 替身魚雷：照情報的航向、速度算好提前量，之後直走 */
const straight = { ...WEAPONS.torpedo, canFire: () => '', spawn(w, from, to, _a, _r, s) { const p = from.body.pos, q = to.body.pos, v = to.body.vel; let t = 0; for (let i = 0; i < 20; i++) t = Math.hypot(q[0] + v[0] * t - p[0], q[2] + v[2] * t - p[2]) / w.speed; const h = Math.atan2(q[0] + v[0] * t - p[0], -(q[2] + v[2] * t - p[2])); s.pos = [p[0], -3, p[2]]; s.vel = [Math.sin(h) * w.speed, 0, -Math.cos(h) * w.speed]; s.dies = 60 * 400; } };
/** 一枚魚雷從右前方過來；船躲得掉就不會挨到 */
function run(nerve, x = {}) { const b = sea([fleet('me', 'big', 1, undefined, { do: 'goto', at: [0, 0, -60000] }), group('foe', 'blue', 'tube', x.at ?? [3000, 0, -1500], { order: { to: 'foe', do: 'attack', target: 'me' } })], { weapons: FISH, tables: { units: { ...UNITS, tube, big: { ...SHIPS.big, nerve } } } }, { weapons: { ...WEAPONS, torpedo: straight } }); const out = { hdg: 0, ev: [] }; watch(b, 240, l => { out.hdg = Math.abs(l[0].hdg) > Math.abs(out.hdg) ? l[0].hdg : out.hdg; }); out.ev = b.drain(); return out; }
test('看到魚雷衝著自己來：轉到和航跡平行，躲得掉；不會躲的照直走、挨打', () => {
  const a = run({ dodgeTorpedo: true }), c = run({ dodgeTorpedo: false }), n = e => e.filter(x => x.kind === 'hit').length; assert.equal(n(c.ev), 1, '不躲的會中'); assert.ok(Math.abs(c.hdg) < 0.05); assert.equal(n(a.ev), 0, '躲的沒中'); assert.ok(Math.abs(a.hdg) > 40 * RAD, String(a.hdg / RAD));
});
test('之字：看得到敵機才走，每 85 秒換邊；整隊一起轉，隊形不散；沒有敵機走直線', () => {
  const go = foe => { const g = [fleet('me', 'big', 1, undefined, { do: 'goto', at: [0, 0, -60000] }), fleet('dd', 'dd', 2, { type: 'line', spacingM: 3000 }, { do: 'goto', at: [1500, 0, -60000] }, { at: [1500, 0, 0] }), ...(foe ? [group('spy', 'blue', 'jet', [0, 900, 9000], { speed: 100, order: { to: 'spy', do: 'patrol', area: [0, 9000] }, more: { ammo: {} } })] : [])], b = sea(g); const h = []; const near = watch(b, 340, l => h.push(l.map(u => u.hdg))); return { h, near }; };
  const a = go(true), c = go(false); assert.ok(c.h.every(l => l.every(v => Math.abs(v) < 0.02))); const lo = Math.min(...a.h.map(l => l[0])), hi = Math.max(...a.h.map(l => l[0])); assert.ok(hi > 18 * RAD && lo < -18 * RAD, `${lo / RAD} ${hi / RAD}`); assert.ok(a.near > 800, String(a.near));
});

// ── 淺灘
test('前面有島：繞過去，不擱淺；擱住了會倒車出來', () => {
  const b = sea([fleet('me', 'dd', 1, undefined, { do: 'goto', at: [0, 0, -8000] }, { at: [100, 0, 6000], speed: 14 })], {}, { world: island }); let near = Infinity; watch(b, 900, ([u]) => { near = Math.min(near, Math.hypot(u.pos[0], u.pos[2])); }); const [u] = units(b); assert.ok(near > 1250, String(near)); assert.ok(u.pos[2] < -4000, String(u.pos));
  const c = sea([fleet('me', 'dd', 1, undefined, { do: 'goto', at: [0, 0, 8000] }, { at: [0, 0, 1290], speed: 0, hdg: 0 })], {}, { world: { create: x => { const w = flatSea().create(x); return { ...w, depth: (_x, z) => z > 1250 ? 50 : 2 }; } } }); c.step(60); assert.equal(c.snapshot().units.get(1).rest, 'aground'); watch(c, 200); assert.equal(c.snapshot().units.get(1).rest, null); assert.ok(units(c)[0].pos[2] > 1300);
});

test('存下再還原，接著跑一模一樣；兵器表不進存檔', () => {
  const make = () => sea([fleet('a', 'dd', 4, { type: 'column', spacingM: 500 }, { do: 'goto', at: [30000, 0, 3000] }), fleet('c', 'big', 1, undefined, { do: 'escort', target: 'a' }, { at: [900, 0, 900] })]), b = make(); watch(b, 60); const save = b.save(), d = b.core.restoreBattle(structuredClone(save), b.rules); assert.ok(typeof d !== 'string'); assert.equal(d.hash(), b.hash()); watch(b, 60); watch(d, 60); assert.equal(d.hash(), b.hash()); assert.ok(save.bytes.length < 60000, String(save.bytes.length));
});
