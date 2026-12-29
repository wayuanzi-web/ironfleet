'use strict';
// 印出來的訊息不漏個人資料（0-9f），很長的一段字不讓掃描當掉。樣本在執行時拼出來
const test = require('node:test');
const assert = require('node:assert');
const { tree, hit } = require('./_tree.js');
const { scanFolder } = require('../publish.js');
const { mask } = require('../redline.js');
const { unescape } = require('../publish.js');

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
test('沒寫 data: 的內嵌圖，剛好 200 個字、結尾有 = 的也拆開看', () => {
  for (const size of [147, 148, 149, 150]) for (const form of ['base64', 'base64url']) {
    const png = Buffer.alloc(size);
    png.write('\x89PNG\r\n\x1a\n', 'latin1');
    png.write(` 0123456789 ${m('someone', 'example.org')} `, 12);
    const r = tree({ 'a.js': `const p = "${png.toString(form)}";` }, (dir) => scanFolder(dir));
    // 147 個位元組是 196 個字，本來就不看；base64url 不補 =，148、149 個位元組也不到 200
    const n = png.toString(form).length;
    if (n < 200) assert.deepStrictEqual(r.bad, []);
    else for (const kind of ['沒登記授權的素材：a.js 裡的第 1 個內嵌檔', '個人信箱：a.js 裡的第 1 個內嵌檔']) hit(r, kind);
  }
});
const ID = ['A1', '2345', '6789'].join('');
const CHAT = ['claude', '.ai/code/', 'abcdef123456'].join('');
// 同一個東西用跳脫寫法寫：whole＝整串都換，不然只換裡面的符號
const WAYS = {
  百分比: (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`,
  百分比兩層: (c) => `%25${c.charCodeAt(0).toString(16).padStart(2, '0')}`,
  十進位實體: (c) => `&#${c.charCodeAt(0)};`,
  十六進位實體: (c) => `&#x${c.charCodeAt(0).toString(16)};`,
  反斜線u: (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  反斜線x: (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`,
  夾看不見的字: (c) => `\u200b${c}\u00ad`,
};
const write = (s, way, whole) => s.replace(whole ? /[^]/g : /[^A-Za-z0-9]/g, WAYS[way]);
test('身分證字號：檔名裡有，訊息裡遮掉；黏在別的字旁邊也一樣', () => {
  for (const s of [ID, `x${ID}`, `${ID}y`, `${ID}${ID}`, `${m('first', 'example.org')}${ID}`]) gone(`a/${s}.txt`, ID);
});
test('用跳脫寫法寫的信箱、手機、身分證字號、對話網址：遮完再還原，也看不到', () => {
  for (const s of [m('first', 'example.org'), m('first', 'github.com'), ['0912', '345', '678'].join('-'), ['0912', '345', '678'].join(' '), PHONE, ID, CHAT]) {
    for (const way of Object.keys(WAYS)) for (const whole of [false, true]) for (const [a, b] of [['', ''], ['assets/', '.png'], ['x_', '/b.txt'], ['王', `-${m('second', 'example.org')}`]]) {
      const name = a + write(s, way, whole) + b;
      assert.ok(unescape(name).includes(s));
      const seen = unescape(mask(name));
      assert.ok(!seen.includes(s) && !/first|second|345.?678|abcdef/.test(seen), `${way}：${JSON.stringify(name)} 印成 ${mask(name)}`);
    }
  }
});
test('拆在標籤裡、拆在上下兩層資料夾的，也遮', () => {
  gone('first<b>@<b>example.org.txt', 'first');
  gone('claude%2Eai/code/abcdef123456/x.js', 'abcdef123456');
});
test('信箱前面黏著撇號、中文字，那一小段也遮', () => {
  for (const [a, b] of [["o'", 'o'], ['o’', 'o’'], ['王小', '王'], ['é', 'é']]) gone(`a/${a}${m('first', 'example.org')}`, `/${b}`, 'first');
});
test('只遮有問題的那一層，其他資料夾看得到', () => {
  assert.strictEqual(mask(`assets/${write(m('first', 'example.org'), '十進位實體')}/b.js`), 'assets/＊＊＊/b.js');
  for (const f of ['assets/100%25.png', 'a&amp;b/c.js', 'assets/tmp/x.js', 'assets/A1b2c3d4e5.js', 'Ａ/全形.txt']) assert.strictEqual(mask(f), f);
});
test('整個掃描：檔名裡的身分證字號與跳脫寫法照樣擋，每一種訊息都不印出來', () => {
  const names = [ID, ['0912', '345', '678'].join('%20'), ['first', 'example.org'].join('&#64;'), write(CHAT, '百分比'), `fi\u200brst${m('', 'example.org')}`];
  for (const name of names) for (const ext of ['png', 'xyz', 'txt']) {
    const r = tree({ [`${name}/${name}.${ext}`]: Buffer.from([0xff, 0xfe, 0x41]) }, (dir) => scanFolder(dir));
    assert.ok(r.bad.some((b) => /^(?:個人信箱|手機號碼|個人資料|對話網址)：檔名/.test(b)), r.bad.join('\n'));
    assert.ok(!/first|A12345|345.{0,3}678|abcdef/.test(unescape(r.bad.join('\n'))), r.bad.join('\n'));
  }
});
test('網址、信箱、號碼黏在一起：一條遮掉的不會吃掉另一條的開頭', () => {
  const phone = ['0912', '345', '678'].join(' ');
  gone(CHAT + phone, 'abcdef', '345 678');
  gone(phone + '7+7' + OFFICIAL, '345');
  gone(m('first', 'example.org') + CHAT, 'first', 'abcdef');
  gone(`zq${PHONE}${m('', 'example.org')}`, 'zq', PHONE);
  gone(CHAT + ID, 'abcdef', ID.slice(3));
});
test('遮字的每一步都用得到：包在裡面的、跨兩層資料夾的、遮過以後才連起來的', () => {
  gone(`${CHAT.slice(0, 15)}${ID}wvutsr/b.js`, 'wvutsr');
  gone(`${m('first', 'example.org')}claude%2Eai/code/abcdef123456/x.js`, 'first', 'abcdef');
  gone('0912<b>345</b>678.txt', '345', '678');
  assert.strictEqual(mask(`assets/${['a', 'b', 'c', 'd.org'].join('@')}/x.js`), 'assets/＊＊＊/x.js');
});
