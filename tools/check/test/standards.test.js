'use strict';
// 把關的標準：假的合併請求。改功能同時改鬆會紅；只收緊、只加新測試、單獨一筆改鬆不會紅
const test = require('node:test');
const assert = require('node:assert');
const { hit, clean } = require('./_tree.js');
const { judge } = require('../standards.js');

const c = (file, old, now) => ({ file, old: old === null ? null : Buffer.from(old), now: now === null ? null : Buffer.from(now) });
const FUNC = c('engine/ship/hull.js', 'a', 'b');
const T = 'engine/ship/test/hull.test.js';
const base = ["test('沉', () => {", '  assert.strictEqual(sink(6), 40);', '  assert.ok(err < 0.05);', '  const maxDrift = 3;', '  assert.ok(rate >= 0.6);', '});'].join('\n');
const pr = (from, to, ...more) => judge([FUNC, c(T, base, base.replace(from, to)), ...more]);

for (const [name, from, to] of [
  ['改預期值', 'sink(6), 40', 'sink(6), 45'], ['放寬容許值', '< 0.05', '< 0.08'], ['調高上限常數', 'maxDrift = 3', 'maxDrift = 5'],
  ['降低下限', '>= 0.6', '>= 0.5'], ['刪掉一條檢查', '  assert.ok(err < 0.05);\n', ''], ['跳過測試', "test('沉'", "test.skip('沉'"],
  ['換成比較鬆的比法', 'assert.strictEqual(sink(6), 40)', 'assert.ok(sink(6))'], ['註解掉', '  assert.ok(err', '  // assert.ok(err'],
]) test(`改功能同時${name}：紅`, () => hit(pr(from, to), '同一筆改了功能'));

for (const [name, from, to] of [
  ['收緊容許值', '< 0.05', '< 0.03'], ['調低上限常數', 'maxDrift = 3', 'maxDrift = 2'], ['提高下限', '>= 0.6', '>= 0.7'],
  ['加新的檢查', '});', '  assert.ok(x > 1);\n});'], ['只改呼叫方式', 'sink(6), 40', 'sinkShip({ torpedoes: 6 }), 40'],
]) test(`改功能同時${name}：不紅`, () => clean(pr(from, to)));

test('改功能加上全新的測試檔：不紅', () => clean(judge([FUNC, c('engine/ship/test/new.test.js', null, base)])));
test('測試檔整個刪掉：紅；搬到新檔名：不紅', () => {
  hit(judge([FUNC, c(T, base, null)]), '不見了');
  clean(judge([FUNC, c(T, base, null), c('engine/ship/test/moved.test.js', null, base)]));
});
test('單獨一筆改鬆：不紅，但會列出來給主控', () => {
  const r = judge([c(T, base, base.replace('< 0.05', '< 0.08'))]);
  clean(r);
  assert.match(r.notes.join(), /主控要決定/);
});
test('基準圖、基準資料、通關率範圍、上限檔：改鬆紅，收緊不紅', () => {
  hit(judge([FUNC, c('test/baseline/a.png', 'x', 'y')]), '基準換了');
  hit(judge([FUNC, c('test/a/golden.json', '{"sinkSec":10}', '{"sinkSec":12}')]), 'sinkSec');
  hit(judge([FUNC, c('test/bot.json', '{"winRange":[0.4,0.6]}', '{"winRange":[0.3,0.6]}')]), 'winRange');
  clean(judge([FUNC, c('test/bot.json', '{"winRange":[0.4,0.6]}', '{"winRange":[0.45,0.6]}')]));
  hit(judge([FUNC, c('tools/check/budget.json', '{"guard":{"memoryMB":900}}', '{"guard":{"memoryMB":1200}}')]), 'memoryMB');
  clean(judge([FUNC, c('tools/check/budget.json', '{"guard":{"memoryMB":900}}', '{"guard":{"memoryMB":800}}')]));
});
test('check 少跑一項：紅；多跑一項：不紅', () => {
  const p = (s) => JSON.stringify({ scripts: { check: s } });
  hit(judge([FUNC, c('package.json', p('a && b'), p('a'))]), '少跑了「b」');
  clean(judge([FUNC, c('package.json', p('a && b'), p('a && c && b'))]));
});
test('可接受的答案變少是收緊，變多是改鬆', () => {
  const l = (a) => `assert.ok([${a}].includes(sink(6)));`;
  clean(judge([FUNC, c(T, l('40, 45'), l('45'))]));
  hit(judge([FUNC, c(T, l('40'), l('40, 45'))]), '同一筆改了功能');
});
test('藏在函式參數裡的容許值也算；加了別的測試檔不能掩護刪掉的測試', () => {
  hit(judge([FUNC, c(T, 'assert.ok(near(a, b, 0.05));', 'assert.ok(near(a, b, 0.08));')]), '同一筆改了功能');
  hit(judge([FUNC, c(T, `${base}\ntest('空的', run);`, base), c('engine/ship/test/other.test.js', null, "test('別的', run2);")]), '測試的數目變少');
});
test('鎖住名單、人名清單、紅線壞樣本拿掉：單獨一筆也紅', () => {
  const L = (...codes) => JSON.stringify({ salt: 's', campaigns: Object.fromEntries(codes.map((k) => [k, { titles: [{ n: 4, r: 1, h: k }] }])) });
  const r = judge([c('tools/check/locked.json', L('z.a', 'z.b'), L('z.b'))]);
  hit(r, '拿掉了第 1 場');
  assert.ok(!r.bad.join().includes('z.a'), '訊息不寫出代號');
  hit(judge([c('tools/check/names.json', '{"names":["甲","乙"]}', '{"names":["甲"]}')]), '人名');
  hit(judge([c('tools/check/test/_repo.js', 'const BAD = {\n  甲: 1,\n  乙: 2,\n};', 'const BAD = {\n  甲: 1,\n};')]), '「乙」');
  clean(judge([c('tools/check/locked.json', L('z.a'), L('z.a', 'z.b')), c('tools/check/names.json', '{"names":["甲"]}', '{"names":["甲","乙"]}')]));
});
