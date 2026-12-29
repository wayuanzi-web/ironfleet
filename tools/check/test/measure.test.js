'use strict';
// 預算加總、截圖比對、接點命名
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { tree, hit, clean } = require('./_tree.js');
const { total, measure, imageSize } = require('../budget.js');
const png = require('../png-diff.js');
const { modelJoints, sceneJoints } = require('../joints.js');
const { proxy } = require('../../new-model.js');
const content = require('../content.js');
const BUDGET = { view: { tris: 1000, draws: 10, textureMB: 10, firstMB: 1 }, guard: { memoryMB: 100 } };
const MB = 1024 * 1024;

test('預算：面數、下載、貼圖超過只列出，不擋', () => {
  const r = total([{ name: 'a', bytes: 3 * MB, tris: 600, draws: 3, texture: 20 * MB, geometry: 0, times: 4 }], BUDGET);
  clean(r);
  for (const w of ['三角形 2400', '繪製次數 12', '貼圖記憶體 MB 20', '開打前下載 MB 3']) assert.ok(r.notes.some((s) => s.includes(w)), `${w}：${r.notes}`);
});
test('預算：記憶體估算超過門檻就擋；同一個模型擺很多份只算一次', () => {
  hit(total([{ name: 'a', texture: 101 * MB }], BUDGET), '硬保護：記憶體估算');
  clean(total([{ name: 'a', texture: 60 * MB, times: 20 }], BUDGET));
});
test('預算：背景下載的不算進開打前', () => {
  const r = total([{ name: 'a', bytes: 5 * MB, first: false }], BUDGET);
  assert.deepStrictEqual(r.notes, []);
  assert.strictEqual(r.total.backgroundMB, 5);
});
test('預算：直接讀 .glb 量面數，讀 PNG 的尺寸', () => {
  const { glb } = proxy({ kind: 'sea', id: 'a', size: [100, 10, 20], target: 5, zones: 4 });
  const m = measure(glb);
  assert.strictEqual(m.tris, 48);
  assert.strictEqual(m.draws, 4);
  assert.deepStrictEqual(imageSize(png.encode({ w: 7, h: 3, rgb: Buffer.alloc(63) })), [7, 3]);
});
test('內容檢查：一個模型的貼圖就撐爆記憶體，會擋', () => {
  const head = Buffer.alloc(33);
  Buffer.from('89504e470d0a1a0a', 'hex').copy(head);
  head.writeUInt32BE(30000, 16); head.writeUInt32BE(30000, 20); // 只有檔頭說自己是 30000 × 30000
  const g = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, images: [{ bufferView: 0 }], bufferViews: [{ buffer: 0, byteLength: 33 }] }).padEnd(160));
  const h = Buffer.alloc(20);
  h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(g.length, 12); h.write('JSON', 16);
  const b = Buffer.alloc(8);
  b.writeUInt32LE(33); b.write('BIN', 4);
  tree({ 'docs/caps.json': { caps: {} }, 'packs/zone/models/sea/a/a.glb': Buffer.concat([h, g, b, head]) }, (d) => hit(content.check(d), '硬保護'));
});

const pic = (n) => { const rgb = Buffer.alloc(100 * 100 * 3, 90); for (let i = 0; i < n; i++) rgb[i * 3] = 250; return png.encode({ w: 100, h: 100, rgb }); };
const both = (now, fn) => tree({ 'a/x.png': pic(0), ...now }, (d) => fn(png.folders(path.join(d, 'a'), path.join(d, 'b'), path.join(d, 'out')), d));
test('截圖比對：差 2.01% 就紅，而且留下並排圖；差 2% 以內過', () => {
  both({ 'b/x.png': pic(201) }, (r, d) => { hit(r, '差 2.01%'); assert.strictEqual(png.decode(fs.readFileSync(path.join(d, 'out/x.png'))).w, 300); });
  both({ 'b/x.png': pic(200) }, (r) => clean(r));
});
test('截圖比對：少截一張、尺寸不同、沒有基準都紅，新增的只列出', () => {
  both({ 'b/y.png': pic(0) }, (r) => { hit(r, '沒有截到'); assert.match(r.notes.join(), /y\.png 是新的/); });
  both({ 'b/x.png': png.encode({ w: 9, h: 9, rgb: Buffer.alloc(243) }) }, (r) => hit(r, '100.00%'));
  tree({ 'a/r.txt': '', 'b/x.png': pic(0) }, (d) => hit(png.folders(path.join(d, 'a'), path.join(d, 'b')), '基準資料夾裡沒有'));
});

test('接點命名：開頭不在清單、重複、替身分區太少，都抓', () => {
  hit({ bad: modelJoints(['gun_1', 'zone_a', 'zone_a']) }, 'gun_1', '重複');
  hit({ bad: modelJoints(['zone_a', 'zone_b'], { proxy: true }) }, '3 到 6 塊');
  assert.deepStrictEqual(modelJoints(['zone_a', 'muzzle_1', 'eye_bridge', 'LOD0', 'hull']), []);
  hit({ bad: sceneJoints(['tree_1', 'spawn_A']) }, 'tree_1', 'spawn_A');
  assert.deepStrictEqual(sceneJoints(['@smoke_row', 'spawn_1', 'tgt_hangar_2']), []);
});
