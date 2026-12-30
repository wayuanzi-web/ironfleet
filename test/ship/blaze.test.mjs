// 火、機庫誘爆、開場狀態、燒成空殼、砲彈破口、帶到下一段。真的航母與驅逐艦檔。
import test from 'node:test';
import assert from 'node:assert/strict';
import { ship, boat, blow } from './sink.mjs';
import { weak } from '../../engine/ship/blaze.js';

const CV = ship('hiyo-1944'), DD = ship('kagero-1945'), Y = ship('yamato-1945'), hot = blow('bomb', [2, 12, 12], { igniteP: 1, power: 90 });
const one = (initial, id, what = CV) => { const b = boat(what, { initial, id }); b.hit(hot); return b; };

test('同一枚炸彈：機庫滿的一區一區炸過去、沉；空的只燒一陣子', () => {
  const lit = [2, 3, 4, 5].filter(id => one({ hangar: 'armed' }, id).s.zones.hangar.fire > 0); assert.ok(lit.length >= 2);
  for (const id of lit.slice(0, 2)) {
    const full = one({ hangar: 'armed' }, id), empty = one({ hangar: 'empty' }, id); full.run(300, b => b.body.sinkClass); empty.run(300); assert.equal(full.body.sinkClass, 'hangar'); assert.equal(full.body.cause, 'cook-off'); assert.equal(empty.body.life, 'ok'); assert.ok(!empty.news.length); assert.ok(empty.s.zones.hangar.fire < 0.5);
    const c = full.news.filter(e => e.kind === 'chain'), boom = full.news.filter(e => e.kind === 'blast'); assert.ok(c.length >= 2 && c.every(e => e.zone === 'hangar' && e.data.from === 'hangar' && e.data.to)); assert.ok(c[0].t > 19 && c[0].t < 62); assert.ok(boom.every(e => e.at.length === 3 && e.hurt.power > 0 && e.data.zone === e.zone));
    const pre = full.news.filter(e => e.kind === 'cookoff-start'); assert.ok(pre.length && pre.every(e => e.data.sec > 30 && CV.spec.zones.some(z => z.zone === e.data.zone)), '前兆先說');
  }
});
test('船體檔自己寫的狀態弱點優先；甲板停著飛機也算；條件不合不往下燒', () => {
  const zones = CV.spec.zones.map(z => (z.zone === 'hangar' ? { ...z, whenState: [{ if: { hangar: 'armed', power: 'on' }, fuel: 3, chain: ['fuel-1'], delaySec: [5, 6] }] } : z)), own = { spec: { ...CV.spec, zones }, sink: CV.sink };
  const id = [2, 3, 4, 5].find(i => one({ hangar: 'armed' }, i, own).s.zones.hangar.fire > 0), b = one({ hangar: 'armed' }, id, own); b.run(10); assert.deepEqual(b.news.filter(e => e.kind === 'chain').map(e => e.data.to), ['fuel-1']); const off = one({ hangar: 'armed', power: 'off' }, id, own); off.run(10); assert.equal(off.news.length, 0);
  assert.deepEqual(weak([{ zone: 'fd', kind: 'flightdeck' }, { zone: 'h', kind: 'hangar' }])[0].when[0], { if: { parked: 1 }, fuel: 2, chain: ['h'], delay: [20, 60] });
});
test('時間表把機庫改成掛彈，著火就會炸；放完了改回空的就不會', () => { const id = [2, 3, 4, 5].find(i => one({ hangar: 'empty' }, i).s.zones.hangar.fire > 0), b = one({ hangar: 'empty' }, id); b.kit.set(b.s, 'hangar', 'armed', b.n); b.run(62); assert.ok(b.news.some(e => e.kind === 'chain')); });
test('打成空殼還在燒的，自己燒穿、沉，不會永遠浮著', () => { const b = boat(DD); for (let i = 0; i < 10; i++) b.hit(blow('bomb', [(i % 3 - 1) * 3, 6, (i * 13 % 80) - 40], { chargeKg: 30, igniteP: 0.6 })); b.run(400, x => x.body.sinkClass); assert.ok(b.body.sinkClass); assert.ok([b.body.sinkClass, ...b.body.also].includes('burn-out')); assert.ok(b.body.hull < 0.35); });
test('砲彈打在水線才算破口，太小的不算水下命中；穿不過、打在上面的不進水', () => {
  const side = y => blow('ap', [-19, y, 10], { localDir: [1, 0, 0], localNormal: [-1, 0, 0], penMm: 900 }), low = boat(Y), high = boat(Y), weakShell = boat(Y); low.hit(side(-1)); low.run(60); assert.ok(low.s.wet > 0); assert.equal(low.s.hits.length, 0); high.hit(side(20)); high.run(60); assert.equal(high.s.wet, 0); weakShell.hit(side(-1)); assert.equal(weakShell.hit({ ...side(-1), penMm: 10 }).result, 'no-pen');
});
test('舵旁邊炸開：舵那一區壞，回報給核心', () => { const b = boat(Y), r = b.hit(blow('fish', [-3, -4, 118])); assert.deepEqual(r.zones, [{ zone: 'rudder', from: 'ok', to: 'destroyed' }]); assert.equal(b.hit(blow('fish', [-3, -4, 118])).zones.length, 0); });
test('傷口帶到下一段：進水、水下命中接著算；開場就歪的站得住', () => {
  const a = boat(Y); for (const z of [3, -25]) a.hit(blow('fish', [-18.5, -3, z])); a.run(30); const from = JSON.parse(JSON.stringify(a.body.flood)); assert.equal(from.hits.length, 2);
  const b = boat(Y, { carried: { flood: from } }); assert.equal(b.s.hits.length, 2); assert.ok(Math.abs(b.s.wet - from.floodT) < 5, `${b.s.wet} ${from.floodT}`); b.hit(blow('fish', [-18.5, -3, 33])); b.hit(blow('fish', [-18.5, -3, -60])); b.run(200, x => x.body.sinkClass); assert.equal(b.body.sinkClass, 'cap-left');
  const tilt = boat(Y, { initial: { heelDeg: 6 } }); assert.ok(Math.abs(tilt.s.heel * 57.3 - 6) < 0.6); tilt.run(60); assert.equal(tilt.body.life, 'ok');
});
test('艦橋、煙囪被大炸彈炸壞會倒，只報一次；機槍打不倒，砲塔壞了不算倒', () => {
  const b = boat(Y), z = id => Y.spec.zones.find(q => q.zone === id).at, fell = () => b.news.filter(n => n.kind === 'collapse').map(n => n.data.zone); b.hit(blow('mg', z('funnel'))); assert.equal(fell().length, 0);
  for (let i = 0; i < 12; i++) b.hit(blow('bomb', z('funnel'))); assert.equal(fell().filter(x => x === 'funnel').length, 1); assert.ok(fell().every(x => /funnel|bridge/.test(x)), fell().join());
});
