'use strict';
// 高度檔的幾種來源、大場景用的省檔案做法、空中走廊、誤差量測。都用手算得出來的假資料，不連網
const test = require('node:test');
const assert = require('node:assert');
const G = require('../lib/grid.js');
const B = require('../lib/build.js');
const D = require('../lib/dem.js');
const V = require('../lib/verify.js');
const { proxy } = require('../lib/proxy.js');
const { island } = require('./_island.js');

const refs = { sources: { x: { title: '假高度檔', license: '測試', url: 'https://example.org/a', licenseUrl: 'https://example.org/b' } }, credits: ['測試'] };
// 東半邊陸地高 5，西半邊海底深 6；中間有一格 20 公尺見方的小水塘（高度檔寫 0）
const half = (from, f = (e) => (e > 0 ? 5 : from ? -6 : 0)) => { const g = G.make([-400, -400], 20, 41, 41); g.v.forEach((_, i) => { g.v[i] = f(g.at[0] + (i % 41) * 20, g.at[1] + Math.floor(i / 41) * 20); }); return g; };
const scene = (g, d, more = {}) => proxy({ origin: [0, 0], radiusM: 400, seaM: -10, fall: 0.01, sources: [], anchors: {}, ...more }, { id: 'example-1944', target: 5, refs, dems: [{ id: 'x', ref: 'x', file: 'dem-x.bin', at: g.at, stepM: g.stepM, nx: g.nx, ny: g.ny, ...d }], demFiles: { x: D.pack(g) } });

test('有水深的高度檔照原來的深度；沒有水深的離岸越遠越深', () => {
  const deep = scene(half('cudem-hawaii'), { from: 'cudem-hawaii' }).b; assert.ok(Math.abs(deep.h(-60, 0) + 6) < 0.1); assert.ok(Math.abs(deep.h(-300, 0) + 6) < 0.1);
  const flat = scene(half(), {}).b; assert.ok(flat.h(-60, 0) > -1.2 && flat.h(-300, 0) < -2.5, `${flat.h(-60, 0)} ${flat.h(-300, 0)}`);
});
test('比門檻小的水塘填成地，連到海的不填；沒寫門檻就照原樣', () => {
  const pond = half(undefined, (e, n) => (e > 0 && !(e === 200 && n === 0) ? 5 : 0));
  assert.ok(scene(pond, {}).b.h(200, 0) < 0); const b = scene(pond, { pondHa: 1 }).b; assert.ok(b.h(200, 0) > 0.3); assert.ok(b.h(-200, 0) < 0);
});
test('取整：離海平面 2 公尺以內不動，岸線才不會跑；其他差不到半格', () => {
  const g = G.make([0, 0], 1, 5, 1); g.v.set([0.05, -1.95, 2.13, 100.26, -7.08]);
  const r = D.roundOff(g, 0.5).v; assert.deepStrictEqual([r[0], r[1]], [0.05, -1.95]); g.v.forEach((v, i) => assert.ok(Math.abs(v - r[i]) <= 0.25)); assert.strictEqual(D.roundOff(g).v, g.v);
});
test('CUDEM 的檔名照西北角；認不得的資料種類擋下來', () => {
  assert.match(D.FROM['cudem-hawaii'].urls(21.36, -157.96), /ncei19_n21x50_w158x00_2021v1\.tif$/); assert.match(D.FROM['cudem-hawaii'].urls(21.36, -158.01), /n21x50_w158x25/); assert.match(D.FROM['cudem-hawaii'].urls(21.24, -157.8), /n21x25_w158x00/);
  assert.throws(() => scene(half(), { from: 'guess' }), /沒有 guess 這種高度資料/);
});
test('空中走廊貼著地面、火點放在跑道上，都抓得到', () => {
  const world = (f) => island(f).world; const bad = (r) => r.bad.join('；');
  assert.doesNotMatch(bad(V.walk(world((n) => { n.anchors.lane_air = { line: [[-300, 0, 60], [300, 0, 60]] }; }))), /走廊太低/);
  assert.match(bad(V.walk(world((n) => { n.anchors.lane_air = { line: [[-300, 0, 30], [300, 0, 30]] }; }))), /走廊太低：lane_air/);
  assert.match(bad(V.ground(world((n) => { n.anchors.gun_strip = { at: [0, 112], hdg: 90 }; }))), /跑道 rwy_main 上面有火點：gun_strip/);
});
test('誤差量測：和原來的高度檔比，筆畫改過的地方不算', () => {
  const { measure } = require('../lib/error.js'); const { s } = scene(half('cudem-hawaii'), { from: 'cudem-hawaii' }, { strokes: [{ do: 'level', id: 'pad', at: [200, 0], r: 40, h: 9, why: '台', src: '測試' }] });
  const fake = (lift) => { const cut = D.cut; D.cut = (o, r, stepM, { box }) => { const g = G.make(box.at, stepM, box.nx, box.ny); const src = half('x'); g.v.forEach((_, i) => { g.v[i] = G.curve(src, g.at[0] + (i % g.nx) * stepM, g.at[1] + Math.floor(i / g.nx) * stepM) + lift; }); return g; }; try { return measure(s); } finally { D.cut = cut; } };
  const ok = fake(0); assert.ok(ok.land.max < 0.2 && ok.water.max < 0.2 && ok.shore.max === 0, JSON.stringify(ok)); const off = fake(1.5); assert.ok(off.land.p95 > 1.4 && off.water.p95 > 1.4, JSON.stringify(off));
  assert.ok(B.build(s).h(200, 0) > 8.9);
});
