// 艦上的火、前兆、掉東西、經典版的沉沒事件對照。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { surf } from '../../engine/ship/flood/record.js';
import { fallen, standing } from '../../engine/fx/director/gather.js';
import { fireLevel } from '../../engine/fx/director/size.js';
import { script } from '../../engine/fx/sink/cues.js';
import { shapeOf } from '../../engine/fx/sink/shape.js';
import { makeStir, edges } from '../../engine/fx/sink/water.js';
import { doomed, theatre } from '../sink/helm.mjs';
import { unit } from '../ship/shots.mjs';
import { DATA, ROOT, rig } from './rig.mjs';
const hull = JSON.parse(readFileSync(`${ROOT}packs/pacific/units/shokaku-1944-06/hull.json`, 'utf8')), KIND = { class: 'ship' }, base = { hull: () => hull, unit: () => KIND };
const ship = (zones = {}, o = {}) => ({ id: 1, unit: 'a', group: '', side: '', pos: [0, 0, 0], prevPos: [0, 0, 0], rot: [0, 0, 0, 1], prevRot: [0, 0, 0, 1], vel: [0, 0, 0], life: 'ok', rest: null, parts: {}, aux: {}, zones: Object.fromEntries(hull.zones.map(z => [z.zone, { state: 'ok', hpFrac: 1, fire: 0, ...zones[z.zone] }])), ...o });
const none = () => undefined, book = { defaults: DATA.defaults, hull: () => hull, unit: () => KIND, weapon: none, land: () => false, stepSec: 1 / 60 };

test('火勢五級：越大火點越多、畫的東西越多，級數一級一級上去', () => {
  const seen = [0.12, 0.3, 0.55, 0.8, 1].map(fire => { const r = rig(base), z = hull.zones[0].zone; r.units.set(1, ship({ [z]: { state: fire > 0.5 ? 'destroyed' : 'suppressed', hpFrac: fire > 0.5 ? 0 : 0.4, fire } })); r.run(12, [], 20); return { level: fireLevel(fire), bits: r.fx.cost.particles, live: r.fx.stat.live }; });
  assert.deepEqual(seen.map(s => s.level), [1, 2, 3, 4, 5]); for (let i = 1; i < 5; i++) assert.ok(seen[i].bits >= seen[i - 1].bits, JSON.stringify(seen)); assert.ok(seen[4].bits > seen[0].bits * 3, JSON.stringify(seen)); assert.ok(seen[4].live > seen[1].live, JSON.stringify(seen));
});
test('倒數取消：前兆一路退，退完就沒了，也不爆', () => {
  const r = rig(base), z = hull.zones[0].zone; r.units.set(1, ship()); r.run(1, [{ id: 1, kind: 'cookoff-start', target: 1, data: { zone: z, sec: 20 } }], 30); r.run(9, [], 30); const on = r.fx.stat.live; assert.ok(on >= 1); r.run(0.1, [{ id: 2, kind: 'cookoff-cancel', target: 1, data: { zone: z } }], 30); assert.ok(r.fx.stat.live >= 1, '一取消就不見，沒有退');
  r.run(3, [], 30); const mid = r.fx.stat.live; r.run(40, [], 30); assert.ok(mid >= 1); assert.equal(r.fx.stat.live, 0); assert.ok(!r.sounds.some(s => /blast/.test(s.id)), '取消了還是爆');
});
test('倒數到了：前兆立刻停，爆的是那一區', () => {
  const r = rig(base), z = hull.zones[0].zone; r.units.set(1, ship()); r.run(10, [{ id: 1, kind: 'cookoff-start', target: 1, data: { zone: z, sec: 10 } }], 30); const before = r.fx.stat.bits.live;
  r.run(0.5, [{ id: 2, kind: 'impact', target: 1, data: { zone: z, source: 'cookoff' }, impact: { at: [0, 12, 0], vel: [0, 0, 0], normal: [0, 1, 0], chargeKg: 100000, weapon: 'cookoff', result: 'pen', medium: 'skin', mat: 'steel', depthM: 0, radiusM: 50, seed: 7 } }], 30); assert.ok(r.fx.stat.bits.live > before + 80, `${before} → ${r.fx.stat.bits.live}`);
});
test('煙從船體檔標的火點與開著的破口冒，沉到水下的不冒', () => {
  const z = hull.zones.find(q => Object.values(hull.breaches).some(b => b.zone === q.zone)).zone, hot = { [z]: { state: 'destroyed', hpFrac: 0, fire: 0.9 } }, at = y => [...standing({ t: 0, units: new Map([[1, ship(hot, { pos: [0, y, 0] })]]), shots: new Map(), areas: [], player: {} }, book, null).values()].filter(w => /fire|smoke/.test(w.id));
  const up = at(0); assert.ok(up.length >= 2, `只有 ${up.length} 處`); const holes = Object.values(hull.breaches).filter(b => b.zone === z).map(b => b.at); assert.ok(up.some(w => holes.some(h => Math.hypot(w.local[0] - h[0], w.local[2] - h[2]) < 3)), JSON.stringify(up)); assert.equal(at(-80).length, 0);
});
test('會掉的零件：第一次看到不補演，新掉的只演一次', () => {
  const [name, d] = Object.entries(hull.drops)[0], r = rig(base), u = ship(); r.units.set(1, u); r.run(1, [], 30); assert.deepEqual(fallen(hull, u.zones), []); u.zones[d.zone] = { state: 'destroyed', hpFrac: 0, fire: 0 }; assert.ok(fallen(hull, u.zones).includes(name)); r.run(0.2, [], 30); assert.ok(r.fx.stat.live > 0 || r.fx.stat.bits.live > 0);
  r.run(60, [], 10); const rest = r.fx.stat.live; r.run(1, [], 30); assert.ok(r.fx.stat.live <= rest); const q = rig(base); q.units.set(1, ship({ [d.zone]: { state: 'destroyed', hpFrac: 0, fire: 0 } })); q.run(0.2, [], 30); assert.equal(q.fx.stat.solids.held.chips, 0, '還原存檔不該再掉一次');
});
test('經典版每一種沉沒事件都有對應的效果，編號都是有的', () => {
  const sink = unit('yamato-1945'), S = shapeOf(sink), rec = doomedRec('yamato-1945', 'magazine-2'), KINDS = { hit: /blast\.(torpedo|he)/, keelBlast: /blast\.torpedo/, mag: /blast\.magazine/, airJet: /splash\.surface|leak\.steam/, drain: /leak\.flood/, bulkhead: /leak\.flood/, crackStart: /break\.hull/, crackArrest: /break\.hull/, split: /break\.hull/, breakDone: /break\.hull/, turretOff: /debris\.steel/, bridgeOff: /splash\.slam/, funnelOff: /splash\.slam/, splash: /splash\.slam/, impact: /splash\.slam/, deckEdge: /splash\.surface/, capsize: /splash\.capsize/, vertical: /splash\.capsize/, submerged: /splash\.sink/, lightsOut: /debris\.spark/, bottom: /splash\.surface/ };
  for (const [type, want] of Object.entries(KINDS)) { const one = { ...rec, before: {}, W: new Float32Array(rec.W.length).fill(NaN), ev: [{ type, t: 0.5, b: 0, p: [0, 2, 0], lp: [0, 2, 0], z: 0, id: sink.magazines[0].id, yield: 80, m: 400, v: 12 }] }, cues = script(one, S); assert.ok(cues.some(c => want.test(c.cue.fx)), `${type} 沒有對到：${cues.map(c => c.cue.fx)}`); for (const c of cues) assert.ok(DATA.table[c.cue.fx], c.cue.fx); }
});
for (const [way, side] of [['cap-left', -1], ['cap-right', 1]]) test(`${way}：往哪一邊翻，和模擬定案的一樣`, () => {
  const rec = doomedRec('yamato-1945', way), d = doomed(unit('yamato-1945'), way, { unit: 'yamato' }), turn = rec.ev.find(e => e.type === 'capsize'); assert.ok(turn); const e = d.u.rot, tilt = 2 * (e[0] * e[1] + e[3] * e[2]); assert.ok(tilt * side < 0, `交接時傾 ${tilt}`); assert.match(d.u.sink.verdict.sinkClass, new RegExp(way));
});
test('沉船推海面：推的地方貼著水線，同一刻每次一樣，翻的時候推得比剛開始兇', () => {
  const rec = doomedRec('yamato-1945', 'cap-left'), W = new Float32Array(rec.NS * 8), late = rec.ev.find(e => e.type === 'capsize').t + 6; surf(rec, late, W); const sum = l => l.reduce((s, p) => s + p.foam + Math.abs(p.lift), 0), a = edges(rec, late, 1, 0), b = edges(rec, 2, 1, 0); assert.deepEqual(a, edges(rec, late, 1, 0)); assert.ok(a.length && sum(a) > sum(b), `${sum(a)} ${sum(b)}`);
  for (const p of a) { assert.ok(Object.values(p).every(Number.isFinite)); let near = 1e9; for (let i = 0; i < rec.NS; i++) for (const s of [0, 3]) if (W[i * 8] === W[i * 8]) near = Math.min(near, Math.hypot(W[i * 8 + s] - p.x, W[i * 8 + s + 2] - p.z)); assert.ok(near < 12, `離水線 ${near}`); }
  const got = [], stir = makeStir(p => got.push(p)), id = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 100, 0, 50, 1] }; for (let i = 0; i < 60; i++) stir.run({ id: 1, rec, shape: { size: 1, lengthM: 263 } }, late + i / 60, id, i / 60); assert.ok(got[0].hand && got.slice(1).every(p => p.join || p.hand)); assert.ok(got.length > 8 && got.length < 160, `一秒推 ${got.length} 下`); const x = got.slice(1).map(p => p.x); assert.ok(Math.min(...x) > 40 && Math.max(...x) < 160);
});

function doomedRec(id, way) { const sink = unit(id), d = doomed(sink, way, { unit: 'u' }), { S, step, notes } = theatre([d.u], { sinkOf: () => sink }); step(); S.show(1); step(); const rec = S.ships.get(1).rec; assert.ok(rec, notes.join()); return rec; }
test('殉爆的柱身是連續的一條：每一截都有煙，粗細慢慢變，靠近雲頂往外張開', async () => {
  const { GRAND } = await import('../../engine/fx/parts/grand.js'), { where } = await import('../../engine/fx/draw/pool.js'), { measure } = await import('../../engine/fx/director/size.js'), spec = DATA.table['blast.magazine'], z = measure(spec, { chargeKg: 230000 }, DATA.scale), bits = [];
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, c = { z, q: { mat: 'steel' }, rnd, src: () => ({ p: [0, 10, 0], v: [0, 0, 0] }), dir: [0, 1, 0], floor: 0, wind: [6, 0, 0], many: 1, fat: 1, near: true, every: 1 / 7, roll: () => null, add: b => bits.push(b) };
  for (const p of spec.parts.filter(p => p.p === 'cap' || p.p === 'stem')) if (p.p === 'cap') GRAND.cap.make(c, p, p.t, 0, 0); else for (let a = 0, i = 0; a < p.dur; a += 1 / p.rate) GRAND.stem.make(c, p, p.t + a, a, i++);
  for (const t of [10, 30]) {
    const on = bits.filter(b => t > b.t && t < b.t + b.life).map(b => { const u = (t - b.t) / b.life, [x, y] = where(b, t - b.t); return { x, y, r: b.s0 + (b.s1 - b.s0) * (1 - (1 - u) ** 2) }; }), top = Math.max(...on.map(b => b.y)), wide = [];
    for (let k = 1; k <= 16; k++) { const y = top * k / 20; let lo = Infinity, hi = -Infinity; for (const b of on) { const h = b.r * b.r - (b.y - y) ** 2; if (h > 0) { lo = Math.min(lo, b.x - Math.sqrt(h)); hi = Math.max(hi, b.x + Math.sqrt(h)); } } wide.push(hi - lo); }
    const show = `${t} 秒：${wide.map(Math.round)}`; assert.ok(wide.every(w => w > 0), show); for (let k = 1; k < 12; k++) assert.ok(wide[k] / wide[k - 1] < 1.6 && wide[k - 1] / wide[k] < 1.6, show); assert.ok(wide[13] > wide[6] * 1.3, show);
  }
});
