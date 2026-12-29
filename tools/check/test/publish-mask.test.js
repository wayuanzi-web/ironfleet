'use strict';
// 印出來的訊息不漏個人資料（0-9f），很長的一段字不讓掃描當掉。樣本在執行時拼出來
const test = require('node:test');
const assert = require('node:assert');
const { tree, hit } = require('./_tree.js');
const { scanFolder } = require('../publish.js');
const { mask } = require('../redline.js');

const m = (a, b, at = '@') => [a, b].join(at);
const PHONE = ['09', '12345678'].join('');
const OFFICIAL = m('noreply', 'github.com');
const gone = (text, ...words) => { for (const w of words) assert.ok(!mask(text).includes(w), `${JSON.stringify(text)} 印成 ${mask(text)}`); };

test('官方網域的個人帳號、標點、官方信箱、號碼黏在一起，全部遮掉', () => {
  for (const site of ['github.com', 'anthropic.com']) for (const sep of ['-', '_', '.', '+', '%20', '']) gone(m('first', site) + sep + OFFICIAL + PHONE, 'first', PHONE);
});
test('單獨一個官方信箱後面黏號碼，號碼也遮', () => {
  for (const mail of [OFFICIAL, m('noreply', 'anthropic.com'), m('1+x', 'users.noreply.github.com')]) for (const sep of ['', '-', '_', 'a', '7']) gone(mail + sep + PHONE, PHONE);
});
test('號碼黏在字母、數字旁邊也遮，有國碼的一樣', () => {
  for (const n of [PHONE, ['+886', '912', '345', '678'].join('-'), ['0912', '345', '678'].join(' ')]) for (const [a, b] of [['x', ''], ['7', '7'], ['', 'x'], ['%20', '.png']]) gone(a + n + b, n);
});
test('一般信箱和官方網域的帳號混著相連，一個都不留', () => {
  const all = [m('first', 'example.com'), m('second', 'github.com'), m('third', 'example.org'), m('fourth', 'anthropic.com')];
  for (const sep of ['_', '-', '+', '.', '7', '%20', '']) for (let k = 0; k < 4; k++) gone([...all.slice(k), ...all.slice(0, k)].join(sep), 'first', 'second', 'third', 'fourth');
});
test('疊在一起的（字＠字＠字）、＠ 寫成全形或 %40，也不留帳號', () => {
  gone(m(m('first', 'second'), 'example.org'), 'first', 'second');
  for (const at of ['＠', '%40', '%2540']) gone(m('first', 'example.org', at), 'first');
});
test('一般的檔名不遮，不然看不出是哪一個檔', () => {
  for (const f of ['assets/index-B3kf02.js', 'packs/pacific/models/sea/yamato-1945/refs.json', '說明 1945-04-07.md', 'node_modules/@types/node/index.d.ts', 'assets/dcb8941c2813c6faa118.glb']) assert.strictEqual(mask(f), f);
});
test('整個掃描照樣擋，每一種訊息裡的檔名都是遮過的', () => {
  const name = `${m('first', 'github.com')}-${OFFICIAL}${PHONE}`;
  const r = tree({ [`${name}.png`]: 'x', [`${name}.xyz`]: 'x', [`${name}.txt`]: Buffer.from([0xff, 0xfe, 0x41]), [`${name}.js`]: `const a = "${m('someone', 'example.org')}";` }, (dir) => scanFolder(dir));
  for (const kind of ['個人信箱：檔名', '沒登記授權的素材：', '不認得的檔：', '看不進去的檔：', '個人信箱：＊']) hit(r, kind);
  assert.ok(!/first|12345678/.test(r.bad.join('\n')), r.bad.join('\n'));
});
test('連著 8 MB 可讀的字：不當掉，後面的信箱照擋', () => {
  const wasm = Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
  const mail = m('someone', 'example.org');
  const long = 'a'.repeat(8 << 20);
  hit(tree({ 'a.wasm': Buffer.concat([wasm, Buffer.from(`${long} ${mail}`)]) }, (dir) => scanFolder(dir)), '個人信箱：a.wasm');
  hit(tree({ 'a.js': `${long} ${mail}` }, (dir) => scanFolder(dir)), '個人信箱：a.js');
});
test('網頁裡塞很大的內嵌檔：整個拆出來看，不只看前面', () => {
  const inner = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(6 << 20, 1), Buffer.from(` 說明文字說明文字說明文字 ${m('someone', 'example.org')} `)]);
  const r = tree({ 'a.html': `<img src="data:image/png;base64,${inner.toString('base64')}">` }, (dir) => scanFolder(dir));
  hit(r, '個人信箱：a.html 裡的第 1 個內嵌檔');
});
test('真的長到掃不完：當成沒過，說得出是哪個檔，其他檔照掃', () => {
  const r = tree({ 'a.js': '\\x41'.repeat(8 << 20), 'b.txt': m('someone', 'example.org') }, (dir) => scanFolder(dir));
  assert.ok(r.bad.some((b) => /^看不進去的檔：a\.js（有一段太長/.test(b)));
  hit(r, '個人信箱：b.txt');
});
