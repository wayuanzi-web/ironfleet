// 座位檔的兩項（CAP-75、CAP-76）：錯誤樣本在 packs/_fake/bad/seats.json，每一筆抓不抓得到由 format-samples.test.js 一起跑。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { load, pad } = require('../format/samples.js');
const { checkPad } = require('../../../engine/padkit/check.js');
const { json } = require('../lib.js');
const ROOT = path.join(__dirname, '../../..');

test('座位檔的兩項（自動分工、第二個畫面）：有對的樣本，每一項也都有寫錯的', () => {
  const { caps } = json(ROOT, 'docs/caps.json');
  const seat = Object.entries(caps).filter(([, c]) => c.when === '留欄位' && c.fields.every(([k]) => k === 'seat')).map(([id]) => id);
  assert.deepEqual(seat, ['CAP-75', 'CAP-76']);
  const mine = load(ROOT).filter((s) => s.file === 'seats.json');
  assert.deepEqual([...new Set(mine.map((s) => s.cap))].sort(), seat);
  const now = pad(ROOT);
  assert.deepEqual(checkPad(now).bad, []);
  const { auto, views } = now.seats['ship/captain'];
  assert.ok(auto.length && views.length > 1, '對的樣本要兩項都有用到');
});
