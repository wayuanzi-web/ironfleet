'use strict';
// 接點的六項比對：好的那一份全過；每一項都有故意做錯的樣本，要抓得到
const test = require('node:test');
const assert = require('node:assert');
const { island } = require('./_island.js');
const V = require('../lib/verify.js');

const good = island().world; good.anchors.frozen = true;
const clone = (f) => { const a = structuredClone(good.anchors); f(a); return a; };
const caught = (r, re) => assert.ok(r.bad.some((x) => re.test(x)), `沒抓到 ${re}：${r.bad.join('；') || '沒有錯'}`);
const war = (f) => [{ file: 'packs/pacific/campaigns/x.json', json: { segments: [{ id: 'a', terrain: 'example-1944', spawns: f }] } }];

test('好的那一份：六項全過', () => { for (const [k, r] of Object.entries(V.all(good, { before: good, campaigns: war(['@gun_flat', '@guns_all', '@tide_low', '@beach_east']) }))) assert.deepStrictEqual(r.bad, [], k); });
test('1 接點前後：改名、搬動、刪掉、解凍、改整批名單都抓得到；只新增可以', () => {
  caught(V.names(good.anchors, clone((a) => { a.anchors.gun_new = a.anchors.gun_flat; delete a.anchors.gun_flat; })), /gun_flat 不見了/);
  caught(V.names(good.anchors, clone((a) => { a.anchors.gun_flat.at = [0, 40.1]; })), /gun_flat 被改了/); caught(V.names(good.anchors, clone((a) => { a.anchors.beach_east.hdg = 271; })), /beach_east 被改了/);
  caught(V.names(good.anchors, clone((a) => { a.frozen = false; })), /解凍/); caught(V.names(good.anchors, clone((a) => { a.sets.guns_all.pop(); })), /guns_all/);
  assert.deepStrictEqual(V.names(good.anchors, clone((a) => { a.anchors.gun_more = { at: [1, 1], hdg: 0 }; })).bad, []);
});
test('2 戰役用到的接點：指到沒有的接點、沒有的潮位抓得到；沒人用的列出來', () => { caught(V.used(good, war({ at: '@gun_ghost' })), /沒有的接點 @gun_ghost/); caught(V.used(good, war(['@tide_spring'])), /沒有的潮位/); assert.match(V.used(good, war(['@gun_flat'])).notes.join(), /beach_east/); });
test('3 接點和地面：每一條規則各一個錯的', () => {
  const g = (f) => V.ground({ ...good, anchors: clone(f), solid: null });
  caught(g((a) => { a.anchors.beach_east.at = [170, 0]; }), /beach_east 離岸線/); caught(g((a) => { a.anchors.beach_east.hdg = 90; }), /beach_east 離岸線/);
  caught(g((a) => { a.anchors.gun_flat.at = [230, 0]; }), /gun_flat 在水裡/); caught(g((a) => { a.anchors.gun_flat.at = [-80, 32]; }), /gun_flat 站在/); caught(g((a) => { a.anchors.gun_flat = { at: [40, 20], hdg: 90 }; }), /gun_flat 前方 50 公尺被擋住/);
  caught(g((a) => { a.anchors.rwy_main.line = [[60, -60], [120, -60]]; }), /rwy_main 起伏/); caught(g((a) => { a.anchors.rwy_main.line = [[0, -110], [80, -110]]; }), /rwy_main 上面有東西：depot/);
  caught(g((a) => { a.anchors.pier_north.line = [[0, 196], [0, 250]]; }), /pier_north 的面要到 1\.2/); caught(V.ground(island((n) => { n.buildings.find((x) => x.id === 'jetty').size[2] = 1.2; }).world), /pier_north 的面要到/);
  caught(g((a) => { a.anchors.tgt_depot.prop = 'ghost'; }), /沒有的 ghost/); caught(g((a) => { a.anchors.depth_reef.m = -2; }), /depth_reef 寫 -2/); caught(g((a) => { a.anchors.wall_sea.line = [[102, 40], [170, 40]]; }), /wall_sea 斷了/);
});
test('4 高度前後：交戰區差 0.3、岸線移 10 公尺、外圈差 6 都抓得到；差 0.2 可以', () => {
  caught(V.heights(good, island((n) => { n.hills[0].topM = 28.6; }).world), /交戰區最多差/); caught(V.heights(good, island((n) => { n.islands[0].poly = n.islands[0].poly.map((p) => p.map((v) => v * 1.05)); }).world), /岸線移動了/);
  caught(V.heights(good, island((n) => { n.seaM = -26.5; }).world), /外圈最多差/); assert.deepStrictEqual(V.heights(good, island((n) => { n.hills[0].topM = 28.2; }).world).bad, []);
});
test('5 看不看得到：出生點前面多一棟大房子抓得到', () => caught(V.sight(good, island((n) => { n.buildings.push({ id: 'wall-1', at: [120, 0], size: [6, 260, 40] }); }).world), /看不看得到：.*變了/));
test('6 走不走得通：壕溝、房子、淺水擋住路線抓得到', () => {
  caught(V.walk(island((n) => { n.strokes.push({ do: 'level', id: 'ditch', at: [0, 0], r: 60, h: 14, blendM: 1, why: '高台', src: '測試' }); }).world), /走不通：beach_east 到 area_mid/);
  caught(V.walk(island((n) => { n.anchors.lane_in.line = [[330, 0], [215, 0]]; n.paths.lane_in = 'ship'; }).world), /走不通：lane_in/);
  caught(V.walk(island((n) => { n.buildings.push({ id: 'block', at: [100, 0], size: [30, 398, 5] }); }).world), /走不通/);
});
