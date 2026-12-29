// 存檔還原、好幾艘一起跑、從指定的樣子開始、淺水、帶到下一段、往後預跑
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { dice, shoot, unit, way } from './shots.mjs';
const F = makeFlood(); const bb = unit('yamato-1945'); const cv = unit('shokaku-1944-06'); const dd = unit('kagero-1945'); const cl = unit('yahagi-1945');
const DEG = 180 / Math.PI; const go = (s, sec, depth = 5000, f = F) => { for (let n = 0; n < sec * 20; n++) f.step(s, depth); return s; };
const json = (s, f = F) => JSON.stringify(f.save(s)); const hurt = (s, name, seed) => { for (const [, k, at] of way(name, dice(seed), { beam: s.sink.beamWlM / 2, scale: s.sink.lengthM / 263, mags: [[0, 11, -48]] })) shoot(F, s, k, at); return s; };

test('存了再還原，再跑 60 秒，一個位元都不差', () => {
  for (const [sink, name, at] of [[bb, 'cap-left', 12], [bb, 'magazine-1', 40], [cv, 'stern', 50], [dd, 'even', 6]]) {
    const s = hurt(F.create(sink), name, 3); go(s, at); const file = JSON.parse(json(s)); const G = makeFlood(); const b = G.restore(file, structuredClone(sink)); assert.equal(json(b, G), json(s)); go(s, 60); go(b, 60, 5000, G); assert.equal(json(b, G), json(s), `${sink.id} ${name}`);
  }
});
test('兩艘同型的交錯跑，和各自單獨跑一樣；錯開幾步開始也不影響結果', () => {
  const a = hurt(F.create(bb), 'cap-left', 4); const b = hurt(F.create(bb), 'stern', 5); const a1 = F.copy(a); const b1 = F.copy(b); for (let n = 0; n < 20 * 60; n++) { F.step(a, 5000); F.step(b, 5000); } go(a1, 60); go(b1, 60); assert.equal(json(a), json(a1)); assert.equal(json(b), json(b1));
  const late = F.create(bb); go(late, 0.35); hurt(late, 'cap-left', 4); go(late, 60); assert.equal(JSON.stringify(F.save(late).S), JSON.stringify(F.save(a).S));
});
test('沒受傷的船不佔空間；受傷以後沒給水深就丟例外', () => {
  const s = go(F.create(bb), 5); assert.equal(s.S, null); assert.ok(json(s).length < 200); assert.equal(F.pose(s).state, 'ok'); hurt(s, 'cap-left', 1); assert.throws(() => F.step(s, undefined), /水深要由世界給/);
});
test('從指定的進水與傾斜開始：到得了指定的樣子，靜止 60 秒不亂翻', () => {
  const cases = [[bb, { heelDeg: -6 }], [bb, { heelRad: 10 / DEG }], [bb, { trimDeg: -2 }], [bb, { flood: [{ zone: 'B2', frac: 0.8 }, { zone: 'VAP', frac: 0.5 }] }], [cv, { heelDeg: -5, trimDeg: -1 }], [dd, { heelDeg: 5 }], [cl, { heelDeg: -8 }]];
  for (const [sink, initial] of cases) { const s = F.create(sink, {}, { initial }); const p = F.pose(s); const say = `${sink.id} ${JSON.stringify(initial)}`; const heel = initial.heelDeg ?? (initial.heelRad ?? 0) * DEG; if (heel) assert.ok(Math.abs(p.heel * DEG - heel) < 0.3, `${say}：傾 ${p.heel * DEG}`); if (initial.trimDeg) assert.ok(Math.abs(p.trim * DEG - initial.trimDeg) < 0.3, `${say}：縱 ${p.trim * DEG}`); assert.ok(F.drift(s) < 3, `${say} 漂 ${F.drift(s)}`); go(s, 60); assert.equal(F.pose(s).state, 'afloat', say); }
  assert.throws(() => F.create(bb, {}, { initial: { flood: [{ zone: 'X', frac: 1 }] } }), /沒有艙 X/);
});
test('一邊的機艙全滿：站不住，量得出來要寫 unstable', () => { const s = F.create(bb, {}, { initial: { flood: ['VFP', 'VAP', 'BOP', 'BIP', 'EOP', 'EIP'].map((zone) => ({ zone, frac: 1 })) } }); assert.ok(F.drift(s) > 3); });
test('水深由外面給：淺水坐底、留著不刪掉、還能存；深水才沉到看不見', () => {
  const six = (sink) => { const s = F.create(sink); for (let i = 0; i < 6; i++) F.hole(s, { local: [(i % 2 ? 1 : -1) * sink.beamWlM / 2, -3, sink.z1 * 0.9 * (-0.6 + 0.24 * i)] }); return s; };
  for (const [sink, depth, most] of [[bb, 13, 13 - 10.4 + 0.6], [cv, 12, 12 - 8.9 + 0.6], [bb, [12, 13, 14], 4]]) { const s = go(six(sink), 300, depth); const p = F.pose(s); assert.equal(p.state, 'settled', sink.id); assert.ok(p.sink < most, `${sink.id} 沉 ${p.sink}`); assert.ok(Math.abs(p.heel * DEG) < 5); const again = go(F.restore(JSON.parse(json(s)), sink), 60, depth); assert.deepEqual(F.pose(again), p); assert.equal(s.S.B.filter((b) => b.alive && b.kind !== 'turret').length, 1); assert.ok(s.news.some((n) => n.kind === 'bottom')); }
  const s = go(six(bb), 900, 5000); assert.equal(F.pose(s).state, 'under');
});
test('海底讀三個點：船首、舯、船尾，跟著船頭的方向轉', () => { const world = { depth: (x, z) => 100 + x + 2 * z }; const s = F.create(bb); const r = F.seabed(s, world, [10, 0, 20], Math.PI / 2); const h = 131.5 * 0.9; assert.ok(Math.abs(r[0] - (150 + h)) < 1); assert.equal(r[1], 150); assert.ok(Math.abs(r[2] - (150 - h)) < 1); });
test('帶到下一段：傷口接得回來，浮的樣子差不多', () => {
  const s = F.create(bb); for (const z of [-20, 20]) F.hole(s, { local: [-18, -3, z] }); go(s, 60); const w = JSON.parse(JSON.stringify(F.wounds(s))); const t = F.create(bb, {}, { from: w }); const [a, b] = [F.pose(s), F.pose(t)]; assert.ok(Math.abs(a.floodT - b.floodT) < 5, `${a.floodT} ${b.floodT}`); assert.ok(Math.abs(a.heel - b.heel) * DEG < 1, `${a.heel * DEG} ${b.heel * DEG}`); assert.ok(Math.abs(a.sink - b.sink) < 0.3); assert.equal(F.wounds(F.create(bb)), null);
});
test('段間只跑浮沉：能扶正就扶正；不反注水就留著', () => {
  const s = F.create(bb); for (const z of [-20, 20]) F.hole(s, { local: [-18, -3, z] }); go(s, 20); const ship = { flood: F.wounds(s) }; const settle = F.settle(() => ({ sink: bb })); const a = settle(ship, 600, 'finish'); const b = settle(ship, 600, 'none'); assert.ok(Math.abs(a.heel) < Math.abs(b.heel), `${a.heel * DEG} ${b.heel * DEG}`); assert.deepEqual(settle({}, 600, 'finish'), {}); assert.ok(a.flood.floodT > ship.flood.floodT);
});
test('往後預跑：分幾步跑、中途存檔都得到同一個答案，而且和真的跑下去一樣', () => {
  const s = hurt(F.create(bb), 'stern2', 9); go(s, 30); const a = F.ahead(s, 5000); const b = F.ahead(s, 5000); while (!F.advance(a, 20)); for (let i = 0; i < 40; i++) F.advance(b, 10); const c = F.restoreAhead(JSON.parse(JSON.stringify(F.saveAhead(b))), bb); while (!F.advance(c, 10)); assert.deepEqual(c.facts, a.facts); assert.ok(a.facts.sinksIn > 0);
  const t0 = s.t; while (s.dyingAt < 0) F.step(s, 5000); assert.ok(Math.abs(s.dyingAt - t0 - a.facts.sinksIn) < 0.06, `${s.dyingAt - t0} ${a.facts.sinksIn}`);
});
test('核心每 3 步輪一次，各船錯開', () => { const at = [0, 1, 2, 3].map((slot) => Array.from({ length: 9 }, (_, n) => n).filter((n) => F.due(n, slot))); assert.deepEqual(at, [[0, 3, 6], [2, 5, 8], [1, 4, 7], [0, 3, 6]]); });
