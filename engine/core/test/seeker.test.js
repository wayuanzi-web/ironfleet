// 導引武器在核心的那一半：自動鎖定的情報編號、誘餌、近炸、目標多大朝哪邊、彈數變了的通知。全部用假單位、假武器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, about, UNITS, eye, group, intel, quiet, run } from '../../sense/test/kit.js';
import { BEHAVIORS, WEAPONS, setup, SIT, SPECS } from './fakes.js';
import { makeCore } from '../index.js';
import { of } from './lab.js';
import { lured, brush, BAIT } from '../seeker.js';

const T = setup().tables, still = { move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }] };
/** 會追、會近炸的飛彈；目標的誘餌 */
const DART = { ...T.weapons.dart, speed: 400, damage: { kind: 'blast', power: 5, radiusM: 25 }, guidance: { type: 'radar', decoyClass: 'flare' }, fuzeSpec: { proxM: 12, armSec: 0.3 } };
const CHAFF = { class: 'store', reloadSec: 1, guidance: { type: 'none', decoyClass: 'flare' } };
const store = { spawn(_w, a, _t, _aim, _r, s) { for (let i = 0; i < 3; i++) { s.pos[i] = a.body.pos[i]; s.vel[i] = a.body.vel[i] * 0.5; } s.vel[1] = -8; s.dies = 270; }, step(_w, s) { for (let i = 0; i < 3; i++) s.pos[i] += s.vel[i] / 60; }, onHit: () => ({}) };
/** 直直飛的飛彈：不轉彎也不撞，只從旁邊過 */
const past = off => ({ spawn(_w, a, b, _aim, _r, s) { const d = Math.hypot(...b.body.pos.map((v, i) => v - a.body.pos[i])); for (let i = 0; i < 3; i++) { s.pos[i] = a.body.pos[i]; s.vel[i] = (b.body.pos[i] + (i === 1 ? off : 0) - a.body.pos[i]) / d * 400; } s.dies = 1800; }, step(_w, s) { for (let i = 0; i < 3; i++) s.pos[i] += s.vel[i] / 60; }, onHit: w => ({ kind: w.damage.kind, power: w.damage.power, radiusM: w.damage.radiusM }) });
const G = BEHAVIORS.static, P = BEHAVIORS['fixed-wing'];
/** 紅方一座砲射一枚，藍方一架飛機每 `every` 秒丟一組、一組 `count` 枚；`swap`＝兩邊對調 */
function chase({ seed = 1, every = 1, count = 2, swap = false, p = 0.5, weapons = {}, cut = 0, resist = 0, parts = {}, shots = 1 } = {}) {
  let left = shots; const [me, foe] = swap ? ['blue', 'red'] : ['red', 'blue'], B = { static: { ...G, create: d => ({ ...G.create(d), left }), control(s, q, w) { const c = G.control(s, q, w), f = c.fire.filter(x => x.weapon === 'dart' && x.contact); if (!f.length || !s.left) return { ...c, fire: [] }; s.left--; return { ...c, fire: f }; } },
    'fixed-wing': { ...P, create: d => ({ ...P.create(d), n: 0 }), control(s, q, w) { const c = P.control(s, q, w); s.n++; return { ...c, fire: every && s.n % Math.round(every * 60) === 0 ? [{ weapon: 'chaff', count }] : [] }; } } };
  const d = { decoy: { vsPlayer: p, byEnemy: p } }, b = open({ seed, skill: d, weapons: { dart: { ...DART, guidance: { ...DART.guidance, decoyResist: resist } }, chaff: CHAFF, ...weapons }, units: { post: { ...UNITS.post, sensors: [eye({ rangeM: 20000 })], zones: [], weapons: [{ weapon: 'dart', range: 9000 }], loadouts: { default: [{ store: 'dart', count: 20 }] } }, jet: { ...UNITS.jet, hp: 1e6, sensors: [], weapons: [], loadouts: { default: [{ store: 'chaff', count: 60 }] } } },
    groups: [group('me', me, 'post', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'it' } }), group('it', foe, 'jet', [-1500, 900, -4000], { hdg: Math.PI / 2, speed: 180, order: { to: 'it', do: 'goto', at: [30000, 0, -4000] } })] }, { behaviors: { ...BEHAVIORS, ...B }, weapons: { ...WEAPONS, store }, ...parts });
  return { b, parts: { behaviors: { ...BEHAVIORS, ...B }, weapons: { ...WEAPONS, store } } };
}
const fate = ev => of(ev, 'hit').some(e => e.weapon === 'dart') ? 'hit' : of(ev, 'miss').find(e => e.weapon === 'dart')?.data.why ?? 'none';

test('誘餌：沒丟就打得到；機率滿的一定被騙走，落空原因是 decoyed；敵我對調結果一樣', () => {
  for (const swap of [false, true]) { assert.equal(fate(run(chase({ every: 0, swap }).b, 30)), 'hit'); const ev = run(chase({ p: 99, swap }).b, 75); assert.equal(fate(ev), 'decoyed'); assert.equal(of(ev, 'miss').filter(e => e.weapon === 'chaff').length, 0, '誘餌燒完不算落空'); }
  assert.equal(fate(run(chase({ p: 99, resist: 1 }).b, 30)), 'hit', '完全抗干擾的騙不走'); assert.equal(fate(run(chase({ p: 99, weapons: { chaff: { ...CHAFF, guidance: { type: 'none', decoyClass: 'noise' } } } }).b, 30)), 'hit', '種類不對的騙不走');
});
test('誘餌：每一枚彈對每一組只擲一次，丟的枚數多不會比較容易騙走', () => {
  const N = 4000, u = { id: 2, body: { pos: [0, 0, -2000], vel: [0, 0, -200], prevPos: [0, 0, -2000] } }, w = DART, spec = () => CHAFF, go = (/** @type {number} */ groups, /** @type {number} */ each) => {
    let n = 0; for (let k = 0; k < N; k++) { const s = { id: k + 1, pos: [0, 0, 0], tried: [] }, live = []; for (let g = 0; g < groups; g++) for (let j = 0; j < each; j++) live.push({ id: 1e6 + g * 10 + j, on: true, cls: 'store', by: 2, born: 0, weapon: 'chaff', pos: [j * 9, 0, -1950], rel: { salvo: g + 1 } }); let hit = 0; for (let t = 0; t < 20 && !hit; t++) hit = lured(s, w, u, live, spec, 0.2, t * 6, 7); if (hit) n++; else assert.equal(s.tried.length, groups); } return n / N;
  };
  const one = go(1, 2), five = go(5, 2); assert.ok(Math.abs(one - 0.2) < 0.02, `一組 ${one}`); assert.ok(Math.abs(go(1, 8) - 0.2) < 0.02, '一組八枚還是擲一次'); assert.ok(Math.abs(five - (1 - 0.8 ** 5)) < 0.03, `五組 ${five}`);
});
test('誘餌：太舊、太遠、偏太多、比目標遠很多、別人丟的都不算；正橫飛的比較容易騙走，最多九成', () => {
  const S = () => ({ id: 1, pos: [0, 0, 0], tried: [] }), f = (/** @type {any} */ x) => ({ id: 9, on: true, cls: 'store', by: 2, born: 0, weapon: 'c', pos: [0, 0, -1500], rel: { salvo: 1 }, ...x }), U = (vel = [0, 0, -200], d = 1500) => ({ id: 2, body: { pos: [0, 0, -d], vel } }), ask = (x, u = U(), step = 10) => lured(S(), DART, u, [f(x)], () => CHAFF, 99, step, 3), many = u => { let n = 0; for (let i = 0; i < 4000; i++) n += lured({ ...S(), id: i }, DART, u, [f({})], () => CHAFF, 0.3, 10, 3) ? 1 : 0; return n / 4000; };
  const loose = [...Array(40).keys()].map(i => lured({ ...S(), id: i + 1 }, DART, U(), [f({})], () => CHAFF, 99, 10, 3)); assert.ok(loose.filter(Boolean).length > 28, '該騙得走');
  for (const [x, u, step, why] of [[{}, U(), BAIT.ageSteps + 1, '太舊'], [{ pos: [0, 0, -3100] }, U([0, 0, -200], 3000), 10, '太遠'], [{ pos: [900, 0, -1200] }, U(), 10, '偏太多'], [{ pos: [0, 0, -2200] }, U(), 10, '比目標遠很多'], [{ by: 3 }, U(), 10, '別人丟的'], [{ on: false }, U(), 10, '已經沒了']]) for (let i = 1; i < 20; i++) assert.equal(lured({ ...S(), id: i }, DART, u, [f(x)], () => CHAFF, 99, step, 3), 0, why);
  assert.ok(Math.abs(many(U()) - 0.3) < 0.03); assert.ok(Math.abs(many(U([200, 0, 0])) - 0.66) < 0.03, '正橫 2.2 倍'); assert.equal(ask({ weapon: 'x' }, U()) === 0 || ask({}, U()) === 9, true);
});
test('誘餌：存檔讀回來，已經擲過的不重擲，之後每一步都一樣', () => {
  for (let seed = 1; seed <= 6; seed++) for (const cut of [500, 700]) { const { b, parts } = chase({ seed, p: 0.25, every: 0.7 }); b.step(cut); const core = b.core, save = b.save(), a = []; for (let i = 0; i < 45; i++) { b.step(20); a.push(b.hash()); } const c = core.restoreBattle(save, b.rules), d = []; for (let i = 0; i < 45; i++) { c.step(20); d.push(c.hash()); } assert.deepEqual(d, a, `種子 ${seed}`); assert.ok(parts && makeCore); }
});
test('近炸：從旁邊過、沒撞到，最近的那一刻炸，算打中不算落空；沒寫 `proxM` 的照舊是落空', () => {
  const go = (off, x = {}) => { const { b } = chase({ every: 0, weapons: { dart: { ...DART, ...x } }, parts: { weapons: { ...WEAPONS, store, missile: past(off) }, behaviors: { ...BEHAVIORS, static: { ...G, create: d => ({ ...G.create(d), left: 1 }), control(s, q, w) { const c = G.control(s, q, w), f = c.fire.filter(k => k.contact); if (!f.length || !s.left) return { ...c, fire: [] }; s.left--; return { ...c, fire: f }; } }, 'fixed-wing': { ...P, step: () => {}, control: (s, q, w) => ({ ...P.control(s, q, w), fire: [] }) } } } }); return run(b, 40); };
  const [hit, wide, old] = [go(8), go(60), go(8, { fuzeSpec: undefined })]; const h = of(hit, 'hit').filter(e => e.weapon === 'dart'); assert.equal(h.length, 1); assert.equal(h[0].impact.result, 'near-miss'); assert.equal('meant' in h[0].data, false); assert.equal(of(hit, 'miss').length, 0);
  assert.equal(of(wide, 'hit').length, 0); assert.equal(of(wide, 'miss').length, 1); assert.equal(of(old, 'hit').length, 0); assert.equal(of(old, 'miss').length, 1);
});
test('近炸：掃到的不是原本要打的那一個，也算，事件說得出打到誰、本來要打誰；離架幾秒內不炸；射的人自己不算', () => {
  const box = { lo: [-5, -2, -5], hi: [5, 2, 5] }, unit = (id, x, more = {}) => ({ id, entered: true, left: null, body: { life: 'ok', reach: 8, pos: [x, 0, -100], prevPos: [x, 0, -100], rot: [0, 0, 0, 1], box, ...more } }), s = { by: 1, pos: [0, 0, -106], prev: [0, 0, -94], near: Infinity };
  assert.equal(brush(s, 5, [unit(1, 0)]), null, '自己'); const b = brush(s, 5, [unit(2, 9)]); assert.ok(b && b.tau > 0.05 && b.tau < 0.95); assert.equal(brush({ ...s, pos: [0, 0, -94.9], prev: [0, 0, -90] }, 5, [unit(2, 9, { pos: [9, 0, -110], prevPos: [9, 0, -110] })]), null, '還在靠近先不炸'); assert.equal(brush(s, 3, [unit(2, 9)]), null, '太遠'); assert.equal(brush(s, 5, [unit(2, 9, { life: 'gone' })]), null);
  const stand = { ...UNITS.jet, hp: 1e6, sensors: [], weapons: [], loadouts: {} }, B = { ...BEHAVIORS, 'fixed-wing': { ...P, step: () => {} }, static: { ...G, create: d => ({ ...G.create(d), left: 1, far: 0, n: 0 }), think(s, q, list, ...r) { s.far = list.filter(c => c.level !== 'unknown').sort((a, z) => a.pos[2] - z.pos[2])[0]?.id ?? 0; return G.think(s, q, list, ...r); }, control(s, q, w) { const c = G.control(s, q, w); if (++s.n < 300 || !s.far || !s.left) return { ...c, fire: [] }; s.left--; return { ...c, fire: [{ weapon: 'dart', contact: s.far }] }; } } };
  const go = armSec => run(open({ weapons: { dart: { ...DART, fuzeSpec: { proxM: 12, armSec } } }, units: { jet: stand, kite: stand, post: { ...UNITS.post, zones: [], sensors: [eye({ rangeM: 20000 })], weapons: [{ weapon: 'dart', range: 9000 }], loadouts: { default: [{ store: 'dart', count: 5 }] } } }, groups: [group('me', 'red', 'post', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'it' } }), group('it', 'blue', 'jet', [0, 900, -4000], { speed: 0 }), group('by', 'blue', 'kite', [0, 459, -2000], { speed: 0 })] }, { behaviors: B, weapons: { ...WEAPONS, missile: past(0) } }), 30);
  const ev = go(0.3), h = of(ev, 'hit').filter(e => e.weapon === 'dart'); assert.equal(h.length, 1); assert.deepEqual([h[0].target, h[0].data.meant], [3, 2]); assert.equal(of(ev, 'miss').length, 0); assert.equal(of(go(8), 'hit').find(e => e.weapon === 'dart').target, 2, '還沒解除保險，從第一架旁邊過去');
});
test('自動鎖定：玩家親手射可以給情報編號；不在情報裡的射不出去，按鍵說 no-target', () => {
  const J = { ...P, actions: [...P.actions, 'fire.third'], create: d => ({ ...P.create(d), want: 0 }), fromActions(s, a, ...r) { const c = P.fromActions(s, a, ...r); s.saw = a.target; return { ...c, fire: a.held['fire.third'] ? [{ weapon: 'dart', contact: s.want }] : [] }; }, think(s, q, list, ...r) { s.list = list.filter(c => c.type === 'blind').map(c => c.id); return P.think(s, q, list, ...r); }, keys(s, a, out) { if (a !== 'fire.third') return P.keys(s, a, out); out.why = ''; out.at = 'missile'; out.store = 'dart'; out.contact = s.want; } };
  const x = setup(), mind = []; let cur; const B = { ...BEHAVIORS, 'fixed-wing': { ...J, create: d => { cur = J.create(d); mind.push(cur); return cur; } } };
  const b = open({ player: x.player, roles: [{ ...x.roles[0], unit: 'jet', start: { at: [0, 600, 0], hdg: 0, speed: 100 } }], weapons: { dart: DART }, units: { jet: { ...UNITS.jet, sensors: [eye({ rangeM: 20000 })], loadouts: { default: [{ store: 'dart', count: 9 }] } }, blind: { ...UNITS.blind, ...still } }, groups: [group('a', 'red', 'blind', [-800, 0, -4000], quiet), group('b', 'red', 'blind', [800, 0, -4000], quiet)] }, { behaviors: B });
  const me = b.snapshot().player.unit; b.sit({ ...SIT, unit: me }); b.step(120); const l = intel(b, 'blue').filter(c => c.unit !== me); assert.equal(l.length, 2); const s = mind.at(-1), key = () => { b.step(6); return b.snapshot().player.keys['fire.third']; };
  for (const c of l) { b.drain(); s.want = c.id; assert.equal(key().why, ''); assert.equal('contact' in key(), false, '編號不外流到按鍵格'); b.act('fire.third'); b.step(2); b.act('fire.third', undefined, true); b.step(90); assert.deepEqual(of(b.drain(), 'fire').map(e => e.target), [c.unit]); }
  s.want = 9999; assert.equal(key().why, 'no-target'); assert.equal(b.act('fire.third'), 'no-target'); s.want = 0; assert.equal(key().why, '');
});
test('目標多大、朝哪邊：看得出型號才有大小，航向照情報的速度推，不給真的', () => {
  const got = [], W = { ...WEAPONS, gun: { ...WEAPONS.gun, spawn(w, a, to, ...r) { got.push(structuredClone(to)); WEAPONS.gun.spawn(w, a, to, ...r); } } }, go = (at, speed) => { got.length = 0; const b = open({ weapons: { gun: { ...T.weapons.gun, maxM: 20000 } }, units: { post: { ...UNITS.post, sensors: [eye({ rangeM: 20000 })], weapons: [{ weapon: 'gun', range: 20000 }] }, hull: { ...UNITS.hull, sensors: [] } }, groups: [group('me', 'red', 'post', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'it' } }), group('it', 'blue', 'hull', at, { hdg: Math.PI / 2, speed, order: speed ? { to: 'it', do: 'goto', at: [30000, 0, at[2]] } : undefined })] }, { weapons: W }); run(b, 20); const c = about(b, 'red', 2); return { m: got.at(-1), c }; };
  const { m, c } = go([-800, 0, -3000], 12); assert.ok(c.level !== 'unknown'); assert.deepEqual(m.size, { lo: [...SPECS.hull.size.lo], hi: [...SPECS.hull.size.hi] }); assert.ok(Math.abs(m.hdg - Math.PI / 2) < 0.05); assert.equal(go([-800, 0, -3000], 0).m.hdg, null, '不動的看不出朝哪邊');
});
test('彈數變了：開場、開火後都收到剩幾發，而且是自己的', () => {
  const got = [], B = { ...BEHAVIORS, static: { ...G, stores(s, ammo) { got.push(ammo.gun); } } }, b = open({ groups: [group('me', 'red', 'post', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'it' } }), group('it', 'blue', 'blind', [0, 0, -1500], quiet)] }, { behaviors: B }), n = of(run(b, 10), 'fire').reduce((k, e) => k + e.data.count, 0), l = got.filter(k => k !== undefined); assert.equal(l[0], 900); assert.ok(n > 5); assert.equal(l.at(-1), 900 - n);
});
