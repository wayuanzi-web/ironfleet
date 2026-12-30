// 座位包可以有自己的 package.json：讀座位檔的人只略過這一個檔名，其他的 .json 照舊當座位檔查。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { tree, clean } = require('./_tree.js');
const { pad } = require('../format/samples.js');
const { checkFiles } = require('../caps.js');
const { checkPad } = require('../../../engine/padkit/check.js');
const { makeLibrary } = require('../../../engine/schema/load.js');
const ROOT = path.join(__dirname, '../../..');

const NEEDS = ['engine/schema/pad', 'engine/padkit/layouts', 'engine/padkit/type.json', 'packs/common/lang/zh-TW/seats.json', 'docs/caps.json', 'seats', 'test/padkit/load.mjs'];
/** 正式的按鍵資料，再多放幾個檔。做完才刪暫存資料夾 */
async function withSeats(extra, fn) {
  const files = {};
  const put = (f) => { const p = path.join(ROOT, f); if (fs.statSync(p).isDirectory()) for (const x of fs.readdirSync(p)) put(`${f}/${x}`); else files[f] = fs.readFileSync(p); };
  NEEDS.forEach(put);
  let out;
  tree({ ...files, ...extra }, (dir) => { out = fs.mkdtempSync(`${dir}-kept-`); fs.cpSync(dir, out, { recursive: true }); });
  try { return await fn(out); } finally { fs.rmSync(out, { recursive: true, force: true }); }
}
/** 讀座位檔的兩支：檢查工具的、測試共用的 */
const readers = async (dir) => [pad(dir), (await import(pathToFileURL(path.join(dir, 'test/padkit/load.mjs')).href)).loadPad()];

test('座位包有 package.json：不當成座位檔，整套按鍵資料照樣通過', () => withSeats({ 'seats/ship/package.json': { name: 'seat-ship', type: 'module', auto: [{ do: 'x' }], views: [{}, {}] } }, async (dir) => {
  const names = Object.keys(pad(ROOT).seats).sort();
  for (const p of await readers(dir)) {
    assert.deepEqual(Object.keys(p.seats).sort(), names);
    assert.deepEqual(checkPad(p).bad, []);
  }
  const caps = checkFiles(dir);
  clean(caps);
  assert.ok(!caps.notes.some((s) => s.includes('package.json')));
}));

test('其他不認得的 .json 照舊擋，名字很像的也是', () => withSeats({ 'seats/ship/packages.json': { name: 'x' }, 'seats/ship/my-package.json': { name: 'x' } }, async (dir) => {
  for (const p of await readers(dir)) {
    assert.ok(p.seats['ship/packages'] && p.seats['ship/my-package']);
    let bad;
    try { bad = checkPad(p).bad; } catch (e) { bad = [e.message]; }
    assert.ok(bad.length, '不是座位檔的東西沒有被擋下');
  }
}));

test('戰役檔把座位寫成 package：說沒有這個座位', () => {
  const { has } = makeLibrary((f) => (['engine/schema/pad/vocab.json', 'seats/ship/captain.json', 'seats/ship/package.json'].includes(f) ? {} : undefined));
  assert.deepEqual(['ship/captain', 'ship/package', 'ship/none'].map((x) => has('seat', x)), [true, false, false]);
});
