// 彈頭爆炸與命中：打穿改演艙裡面、跟著船走、三拍、三種「沒用」各不相同。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gather, openings } from '../../engine/fx/director/gather.js';
import { look } from '../../engine/fx/director/pick.js';
import { KIND } from '../../engine/fx/draw/pool.js';
import { HIT } from '../../engine/fx/parts/hit.js';
import { DATA, ROOT, impact, rig } from './rig.mjs';
const hull = JSON.parse(readFileSync(`${ROOT}packs/pacific/units/shokaku-1944-06/hull.json`, 'utf8')), KIND_OF = { class: 'ship' }, base = { hull: () => hull, unit: () => KIND_OF };
const ship = (o = {}) => ({ id: 1, unit: 'a', group: '', side: '', pos: [0, 0, 0], prevPos: [0, 0, 0], rot: [0, 0, 0, 1], prevRot: [0, 0, 0, 1], vel: [0, 0, 0], life: 'ok', rest: null, parts: {}, aux: {}, zones: {}, ...o });
const none = () => undefined, book = { defaults: DATA.defaults, hull: () => hull, unit: () => KIND_OF, weapon: none, land: () => false, stepSec: 1 / 60 }, snap = u => ({ t: 0, step: 0, units: new Map([[1, u]]), shots: new Map(), areas: [], player: {} });
const hit = (o = {}) => ({ id: 1, step: 0, tau: 1, kind: 'hit', class: 'score', who: 9, by: 9, shot: 1, hand: true, target: 1, data: {}, impact: impact({ at: [2, 14, 20], chargeKg: 240, ...o }) });
const from = (o, u = ship()) => gather([hit(o)], snap(u), book, none);

test('打穿而且有炸藥，改演艙裡面；其他結果、沒炸藥的、不是船的都不改', () => {
  const m = (o, b = book) => gather([hit(o)], snap(ship()), b, none)[0].dose.medium;
  assert.equal(m({ result: 'pen' }), 'inside'); assert.equal(m({ result: 'burst' }), 'skin'); assert.equal(m({ result: 'pen', chargeKg: 0 }), 'skin'); assert.equal(m({ result: 'pen', medium: 'under', depthM: 4 }), 'under'); assert.equal(m({ result: 'pen', medium: 'inside' }), 'inside');
  assert.equal(m({ result: 'pen' }, { ...book, unit: () => ({ class: 'plane' }) }), 'skin');
});
test('打在船上的跟著船走；同一秒打在不同地方的不併成一個', () => {
  const [a] = from({}, ship({ pos: [100, 0, 50] })); assert.equal(a.unit, 1); assert.ok(Math.abs(a.local[0] - (2 - 100)) < 1e-6 && Math.abs(a.local[2] - (20 - 50)) < 1e-6, JSON.stringify(a.local));
  const two = gather([hit({}), { ...hit({ at: [2, 14, 60] }), id: 2, shot: 2 }], snap(ship()), book, none); assert.equal(two.filter(c => c.id === 'blast.he').length, 2);
});
test('火從附近張開的口冒：最多三個、不含彈藥庫、越大的彈找越遠', () => {
  const near = openings(hull, [0, 14, 20], 240), far = openings(hull, [0, 14, 20], 4000); assert.ok(near.vents.length <= 3 && far.vents.length <= 3); assert.ok(far.vents.length >= near.vents.length); assert.ok(near.hull.half > 5);
});
/** 記下每一顆粒子的出生 */
function births(o, sec = 2, u = ship()) { const r = rig(base); r.units.set(1, u); r.run(0.05, [hit(o)], 60); const early = r.fx.stat.bits.live; r.run(sec, [], 60); return { r, early }; }
test('艙裡再爆有先後：入口先一下，停一會兒，火才從裡面擠出來', () => {
  const parts = look(DATA.table['blast.he'], { medium: 'inside', mat: 'steel', result: 'pen' }).parts, at = n => parts.find(p => p.p === n)?.t ?? 0; const spark = at('spark'), fire = at('blowout');
  assert.equal(spark, 0); assert.ok(fire - spark >= 0.02 && fire - spark <= 0.1, `停了 ${fire - spark} 秒`); assert.ok(at('portholes') <= fire); assert.ok(!parts.some(p => p.p === 'ball' || p.p === 'fireball' || p.p === 'flash'), '外面不該有一顆整的火球');
  const { r, early } = births({ result: 'pen' }, 0.4); assert.ok(r.fx.stat.bits.live > early, `${early} → ${r.fx.stat.bits.live}`);
});
test('三種「沒用」演的不一樣，都沒有火球、沒有燒過的煙、沒有後續的爆炸', () => {
  const show = { dud: {}, ricochet: {}, 'no-pen': {} }, HOT = /^(ball|fireball|blowout|smolder|puff|fingers|column|heat|scar|lit)$/;
  for (const result of Object.keys(show)) { const [c] = from({ result, chargeKg: result === 'dud' ? 0 : 30 }), l = look(DATA.table[c.id], c.dose); show[result] = l.parts.map(p => p.p).join(); assert.ok(!l.parts.some(p => HOT.test(p.p)), `${result}：${show[result]}`); assert.equal(l.then.length, 0, `${result} 接著演 ${l.then}`); assert.ok(!c.id.startsWith('blast'), c.id); }
  assert.equal(new Set(Object.values(show)).size, 3, JSON.stringify(show));
});
test('玩家親手打的「沒用」隔很遠也看得到：火花只加長加快，彈體與灰放大；別人打的照實際大小', () => {
  const seen = (part, px) => { let s = 7; const got = [], c = { z: { S: 3, ballM: 5 }, q: { vel: [0, -200, -600], massKg: 460, mat: 'steel' }, rnd: () => (s = s * 16807 % 2147483647) / 2147483647, src: () => ({ p: [0, 7, 0], v: [0, 0, 0] }), dir: [0, 1, 0], floor: 0, wind: [0, 0, 0], many: 1, fat: 1, near: true, px, add: b => got.push(b), toss: b => got.push(b), across: () => null, vents: () => [] }; HIT[part].make(c, { p: part }, 0, 0, 0); return got; };
  for (const part of ['deflect', 'splat']) { const near = seen(part, 0).filter(b => b.kind === KIND.spark), far = seen(part, 3).filter(b => b.kind === KIND.spark), long = l => Math.max(...l.map(b => Math.hypot(b.vx, b.vy, b.vz) * b.len)), wide = l => Math.max(...l.map(b => b.s0)); assert.ok(long(far) > long(near) * 4, `${part} ${long(near)} → ${long(far)}`); assert.ok(long(far) / wide(far) > 8, `${part} 又短又粗`); for (const b of far) assert.ok(b.b < b.gr && b.gr < b.r * 0.6 && b.s1 < b.s0 * 0.5, `${part} 火花要偏橙、越飛越細`); }
  const size = px => Math.max(...seen('carcass', px).filter(b => b.shape !== undefined).map(b => b.size)); assert.ok(size(3) > size(0) * 2);
});
test('魚雷打在船側：水面留下的痕跡過 30 秒還在，爆過很久就收乾淨', () => {
  const r = rig(base); r.units.set(1, ship()); r.run(30, [hit({ at: [13, -4, 20], vel: [-18, 0, 0], normal: [1, 0, 0], weapon: 'torpedo', chargeKg: 270, medium: 'under', depthM: 4, result: 'pen' })], 20); assert.ok(r.fx.stat.marks.live >= 5, `只剩 ${r.fx.stat.marks.live} 片`); assert.ok(r.fx.stat.bits.live > 5, '破口沒有在冒');
  r.run(120, [], 10); assert.equal(r.fx.stat.live, 0); assert.equal(r.fx.stat.marks.live, 0); assert.equal(r.fx.stat.bits.live, 0);
});
test('漂著的東西跟著海面起伏，不會沉、不會飄在空中', () => {
  const r = rig({ surface: () => Math.sin(r?.snap.t ?? 0) }); r.fx.play('debris.float', [0, 0, 0], { dose: { sizeM: 120, medium: 'surface' } }); r.run(40, [], 10); assert.ok(r.fx.stat.solids.held.chips >= 12, `只有 ${r.fx.stat.solids.held.chips} 件`);
});
test('這一組都到了該到的等級，不再是替身', () => {
  for (const [id, level] of Object.entries({ 'blast.he': 5, 'blast.small': 5, 'blast.missile': 5, 'blast.torpedo': 5, 'debris.spark': 5, 'debris.ricochet': 4, 'debris.steel': 5, 'debris.float': 5, 'splash.bullet': 5, 'smoke.after-blast': 5, 'debris.dud': 4, 'debris.through': 5 })) { const s = DATA.table[id]; assert.equal(s.level, level, id); assert.equal(s.level, s.targetLevel, id); assert.ok(!s.flags?.proxy, id); }
});
