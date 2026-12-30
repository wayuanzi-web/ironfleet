// 沒救了、沉沒中、沉法定案、交給演出的那一包、排隊、存讀。真的大和與驅逐艦，直接叫船的行為。
import test from 'node:test';
import assert from 'node:assert/strict';
import { ship, boat, blow, flat, TABLE } from './sink.mjs';
import { makeShip } from '../../engine/ship/index.js';
import { RULE, verdict, ruleOf } from '../../engine/ship/verdict.js';
import { makeFlood } from '../../engine/ship/flood/index.js';

const Y = ship('yamato-1945'), at = (b, life) => b.life.find(l => l[1] === life)?.[0], P = z => blow('fish', [-18.5, -3, z]);
/** 左舷每六秒一發 */
const port = (b, n, sec, until) => { const z = [3, -25, 33, -60]; let i = 0; b.run(sec, x => { if (i < n && x.n >= i * 360) x.hit(P(z[i++])); return until?.(x); }); return b; };
const facts = (x = {}) => ({ half: 131, hits: [], heelDeg: 0, trimDeg: 0, maxHeelDeg: 0, capsizeIn: -1, side: '', boom: null, lateBoom: false, broke: false, burnt: false, ...x }), H = (...l) => l.map(([side, z]) => ({ side, z })), is = x => { const v = verdict(TABLE, facts(x)); return [v.sinkClass, ...v.also].join(' '); };

test('沉法表每一列、先後順序、傾斜太小不判左右、某一種船自己的數字', () => {
  const { id: _i, schema: _s, ...file } = TABLE; assert.deepEqual(JSON.parse(JSON.stringify(RULE)), file);
  const five = H([-1, -90], [-1, 0], [-1, 10], [-1, -20], [-1, 30], [1, 0]), over = { capsizeIn: 20, side: 'port' };
  assert.equal(is({ hits: five, heelDeg: -20, ...over, lateBoom: true }), 'capsize-explode cap-left'); assert.equal(is({ hits: five, heelDeg: -20, ...over }), 'cap-left'); assert.equal(is({ hits: H([-1, 0], ...five.slice(1).map(h => [h.side, h.z])), heelDeg: -20, ...over, lateBoom: true }), 'cap-left');
  assert.equal(is({ boom: 'magazine-2', hits: five, heelDeg: -20, broke: true }), 'magazine-2 break cap-left'); assert.equal(is({ boom: 'hangar', burnt: true }), 'hangar burn-out'); assert.equal(is({ broke: true }), 'break');
  assert.equal(is({ hits: H([-1, 80], [1, 80], [-1, 0]), heelDeg: 9, trimDeg: 3 }), 'stern cap-right'); assert.equal(is({ hits: H([-1, 80], [1, 0]), heelDeg: 9 }), 'cap-right'); assert.equal(is({ hits: H([-1, -90], [1, -90]), trimDeg: -3, capsizeIn: 90, side: 'port' }), 'bow cap-left');
  assert.equal(is({ hits: H([-1, 0], [1, 0], [1, 9]), heelDeg: 4, trimDeg: 1, maxHeelDeg: 9 }), 'even'); assert.equal(is({ hits: H([-1, 0], [1, 0]), heelDeg: -4.9, maxHeelDeg: 11 }), 'even'); assert.equal(is({ hits: H([-1, 0]), heelDeg: -5 }), 'cap-left');
  assert.equal(is({ burnt: true, trimDeg: -4 }), 'burn-out'); const own = verdict(ruleOf(TABLE, { 'capsize-explode': { side: 'starboard', hits: 3 } }), facts({ hits: H([1, -90], [1, 0], [1, 9]), heelDeg: 20, capsizeIn: 9, side: 'starboard', lateBoom: true })); assert.equal(own.sinkClass, 'capsize-explode');
  const rad = { ...TABLE, cap: { listRad: 5 * Math.PI / 180 } }; assert.equal(verdict(rad, facts({ hits: H([1, 0]), heelDeg: 6 })).sinkClass, 'cap-right');
});
test('一枚沒有判成沒救；三枚先說沒救、報得準幾秒後開始沉，再沉、再定案', () => {
  const one = port(boat(Y), 1, 120); assert.deepEqual(one.life.map(l => l[1]), ['ok']); assert.ok(one.s.wet > 0);
  const b = port(boat(Y), 4, 300, x => x.body.sinkClass), d = at(b, 'doomed'), s = at(b, 'dying'); assert.ok(d < s); assert.equal(b.body.why.side, 'port'); assert.equal(b.body.why.counterFloodLeftM3, 0); assert.ok(Math.abs(d + b.body.why.etaSec - s) < 1, `${d}＋${b.body.why.etaSec} ${s}`);
  assert.equal(b.body.sinkClass, 'cap-left'); assert.equal(b.body.cause, 'capsize'); assert.ok(b.n / 60 - s > 1 && b.n / 60 - s < 5, '定案晚四秒以內');
});
test('交給演出的那一包：進入沉沒那一刻的船況、只交一次、交了不變、和定案一樣', () => {
  const b = boat(Y), was = []; let keep = null, text = ''; const F = makeFlood(); port(b, 4, 260, x => { if (x.s.life === 'dying' && !was.length) was.push(JSON.stringify(F.save(x.s.flood))); if (x.body.sink && !keep) { keep = x.body.sink; text = JSON.stringify(keep); } });
  assert.ok(keep); assert.equal(b.body.sink, keep); assert.equal(JSON.stringify(keep), text); assert.equal(JSON.stringify(keep.flood), was[0]); assert.ok(Math.abs(keep.at - at(b, 'dying')) < 0.1); assert.deepEqual(keep.verdict, { sinkClass: b.body.sinkClass, also: b.body.also }); assert.deepEqual(keep.depth, [5000, 5000, 5000]);
  assert.ok(F.restore(structuredClone(keep.flood), Y.sink).S); const n = k => b.news.filter(e => e.kind === k); assert.equal(n('capsize').length, 1); assert.equal(n('submerge').filter(e => e.data.part === 'whole').length, b.s.life === 'gone' ? 1 : 0);
});
test('沉沒中再挨打不改沉法；燒到、炸到都不當掉', () => {
  const b = port(boat(Y), 4, 200, x => x.s.life === 'dying'); for (const k of ['fish', 'bomb', 'ap', 'mg']) b.hit(blow(k, [18, 2, 90])); b.run(6); assert.equal(b.body.sinkClass, 'cap-left'); assert.equal(b.s.hits.length, 4);
});
test('同時沉三艘：排隊，一步只跑一艘；每步跑一半，判的一樣只是晚一點；跑到一半存讀，落在同一步', () => {
  const go = (ahead, cut) => {
    const kit = makeShip({ ahead }), world = flat(5000), l = [1, 2, 3].map(id => boat(Y, { id, kit, world })), done = []; let most = 0; const left = () => l.map(b => b.s.run?.a.left ?? 0);
    for (let n = 0; n < 60 * 110; n++) { for (const b of l) for (const [i, z] of [3, -25, 33, -60].entries()) if (n === i * 360) b.hit(P(z)); const was = left(), had = l.map(b => b.s.run); for (const b of l) b.tick(); const ran = l.filter((b, i) => had[i] && b.s.run === had[i] && b.s.run.a.left < was[i]).length; most = Math.max(most, ran); l.forEach((b, i) => { if (b.body.sinkClass && !done[i]) done[i] = [n, b.body.sinkClass, ...b.body.also]; }); if (n === cut) for (const b of l) b.swap(); if (done.filter(Boolean).length === 3) break; }
    return { most, done, end: l.map(b => JSON.stringify(b.kit.save(b.s))) };
  };
  const a = go(20, 0), dying = 0; assert.equal(a.most, 1); assert.equal(a.done.length, 3); assert.equal(new Set(a.done.map(d => d[0])).size, 3, '一艘一艘定案');
  for (const cut of [a.done[0][0] - 100, a.done[0][0] + 40]) { const b = go(20, cut); assert.deepEqual(b.done, a.done); assert.deepEqual(b.end, a.end); } const h = go(10, dying); assert.deepEqual(h.done.map(d => d.slice(1)), a.done.map(d => d.slice(1))); assert.ok(h.done[0][0] > a.done[0][0]);
});
test('淺水擱在海底：不再動、留著當障礙，照樣有沉法', () => { const b = port(boat(Y, { depth: 13 }), 4, 300, x => x.body.life === 'gone'); assert.equal(b.body.life, 'gone'); assert.ok(['settled', 'capsized'].includes(b.body.rest)); assert.ok(b.body.sinkClass); });
