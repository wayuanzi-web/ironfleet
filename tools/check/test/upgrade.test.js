'use strict';
// 升級分級：三個樣本判出一、二、三級
const test = require('node:test');
const assert = require('node:assert');
const { tree } = require('./_tree.js');
const { level, owner } = require('../upgrade-level.js');
const f = (...files) => files.map((file) => ({ file }));
const at = (list, files = {}) => tree(files, (d) => level(d, list));

test('第一級：只動自己資料夾、沒有別人用到', () => {
  assert.strictEqual(at(f('packs/pacific/models/air/a/spec.json', 'packs/pacific/models/air/a/params.json')).level, 1);
  assert.strictEqual(at(f('modes/raid/rules.js'), { 'packs/zone/campaigns/a.json': { modes: ['raid'] } }).level, 1);
});
test('第二級：共用的、跨編號的、兩場以上用到的', () => {
  assert.strictEqual(at(f('tools/new-task.js')).level, 2);
  assert.strictEqual(at(f('packs/pacific/models/air/a/spec.json', 'packs/pacific/models/sea/b/spec.json')).level, 2);
  assert.strictEqual(at(f('modes/raid/rules.js'), { 'packs/zone/campaigns/a.json': { modes: ['raid'] }, 'packs/zone/campaigns/b.json': { modes: ['raid'] } }).level, 2);
});
test('第三級：地基鎖住後刪改已鎖的接口；只加新的、還沒鎖以前都是第二級', () => {
  const lock = { 'engine/LOCKED.json': { version: '1.0.0', api: ['fireAt', 'sinkState'] } };
  const src = 'export function fireAt() {}\nexport function sinkState() {}\n';
  const change = (now) => [{ file: 'engine/public.js', old: Buffer.from(src), now: Buffer.from(now) }];
  const r = at(change('export function sinkState() {}\n'), lock);
  assert.strictEqual(r.level, 3);
  assert.match(r.why.join(), /fireAt/);
  assert.strictEqual(at(change(`${src}export function added() {}\n`), lock).level, 2);
  assert.strictEqual(at(change('export function sinkState() {}\n')).level, 2);
  const whole = { 'engine/LOCKED.json': { files: ['engine/schema/campaign.json'] } };
  assert.strictEqual(at([{ file: 'engine/schema/campaign.json', old: Buffer.from('{}'), now: Buffer.from('{"a":1}') }], whole).level, 3);
});
test('找得到檔案的主人，寫得細的優先', () => {
  assert.strictEqual(owner('packs/pacific/models/sea/a/spec.json'), '22');
  assert.strictEqual(owner('engine/fx/a.js'), '27');
});
