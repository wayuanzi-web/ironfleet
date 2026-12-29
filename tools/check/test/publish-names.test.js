'use strict';
// 0-9g：檔名裡的真實人名、鎖住場次的標題與代號，訊息裡也不印；信箱的＠寫成八進位、CSS 短寫法也認得。樣本在執行時拼出來，標題與人名都是假的
const test = require('node:test');
const assert = require('node:assert');
const { tree, hit, clean } = require('./_tree.js');
const hidden = require('../hidden.js');
const { mask } = require('../redline.js');
const { scanFolder } = require('../publish.js');

const [TITLE, NAME, LATIN] = ['測試用的假標題', '測試用的假人名', 'Zzfirst Zzlast'];
const list = structuredClone(hidden.load());
list.campaigns['zone.fake-1900'] = { titles: [hidden.seal(TITLE, list.salt)] };
const names = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../names.json'), 'utf8'));
names.names.push(NAME, LATIN);
const run = (files) => tree(files, (dir) => scanFolder(dir, { root: dir, list, names, book: new Map() }));
const m = (a, b, at = '@') => [a, b].join(at);
const uri = (s) => encodeURIComponent(s);
const seen = (r) => r.bad.join('\n');

test('檔名裡的人名、標題、代號：照樣擋，每一種訊息都不印出來', () => {
  const cases = [[NAME, '真實人名：檔名'], [LATIN, '真實人名：檔名'], ['zzfirst_zzlast', '真實人名：檔名'], [TITLE, '鎖住場次的標題或代號：檔名'], ['測試用-的假 標題', '鎖住場次的標題或代號：檔名'], ['bay-fake-1900', '鎖住場次的標題或代號：檔名'], [uri(NAME), '真實人名：檔名'], [uri(TITLE), '鎖住場次的標題或代號：檔名']];
  for (const [s, kind] of cases) for (const [a, b] of [['', ''], ['x-', '-y']]) for (const ext of ['png', 'xyz', 'js', 'txt']) {
    const r = run({ [`assets/${a}${s}${b}/${a}${s}${b}.${ext}`]: ext === 'txt' ? Buffer.from([0xff, 0xfe, 0x41]) : `"${m('someone', 'example.org')}"` });
    hit(r, kind, 'assets/＊＊＊');
    assert.ok(!/假人名|假標題|的假|zzfirst|zzlast|fake|%E/i.test(seen(r)), seen(r));
  }
});
test('拆在兩層資料夾的標題、和信箱黏在一起的人名，也不留', () => {
  for (const f of [`${TITLE.slice(0, 4)}/${TITLE.slice(4)}.js`, `${m(NAME, 'example.org')}.js`, `${LATIN}${m('', 'example.org')}.js`]) {
    const r = run({ [f]: 'x' });
    assert.ok(r.bad.length && !/假標題|測試用|zz/i.test(seen(r)), seen(r));
  }
});
test('代號緊黏著號碼：號碼遮掉以後，代號也不留', () => {
  const r = run({ [`assets/fake-1900${['09', '12345678'].join('')}.xyz`]: 'x' });
  hit(r, '不認得的檔：assets/＊＊＊');
  assert.ok(!/fake|12345/.test(seen(r)), seen(r));
});
test('鎖住的場自己的檔：代號照印才找得到檔，標題不印', () => {
  hit(run({ 'packs/zone/campaigns/fake-1900.json': `{"a":"${m('someone', 'example.org')}"}` }), '個人信箱：packs/zone/campaigns/fake-1900.json');
});
test('沒有這些字的檔名照原樣印', () => {
  hit(run({ 'assets/sea/yamato-1945.xyz': 'x' }), '不認得的檔：assets/sea/yamato-1945.xyz');
});
const BS = String.fromCharCode(92);
test('信箱的＠與點寫成八進位、CSS 短寫法：後面接什麼字都擋', () => {
  const wasm = Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
  for (const host of ['example.org', 'abc.org', 'def.net', '1abc.org', 'zoo.org']) for (const [at, dot] of [['100', '.'], ['0100', '.'], ['100', '056'], ['40 ', '.'], ['40 ', '2e '], ['40\n', '.']]) for (const n of [1, 2, 4]) {
    const s = m('someone', host.replace('.', dot === '.' ? '.' : BS.repeat(n) + dot), BS.repeat(n) + at);
    const text = `const a = "說明文字 ${s} 說明文字";`;
    hit(run({ 'a.js': text, 'a.css': text, 'a.wasm': Buffer.concat([wasm, Buffer.from(text)]) }), '個人信箱：a.js', '個人信箱：a.css', '個人信箱：a.wasm');
    assert.ok(!mask(`a/${s.replace(/\n/g, ' ')}.js`).includes('someone'), s);
  }
  hit(run({ 'a.css': `a{content:"${m('someone', 'zoo.org', `${BS}40`)}"}` }), '個人信箱：a.css');
});
test('長得像的不擋：圖示字型、樣式名、正規表示式', () => {
  clean(run({ 'a.css': `.a::before{content:"${BS}100e"}.w-1${BS}/2{width:50%}.sm${BS}:b{color:red}`, 'a.js': `const a = /(a)${BS}1${BS}40/, b = "${BS}1004.png";` }));
});
test('遮字：標籤的斜線把檔名切成兩層時不留後半段；token 與對話代號黏著字母也遮', () => {
  const phone = ['09', '12345678'].join('');
  assert.ok(!/345|678/.test(mask(`${phone}0912<b>-</b>345678.txt`)));
  assert.ok(!/345|678|first/.test(mask(`${m('first', 'example.org')}-0912<b>345</b>678.txt`)));
  for (const s of [`ghp_${'a1'.repeat(12)}`, `session_${'a1'.repeat(10)}`, `sk-ant-${'a1'.repeat(8)}`]) assert.ok(!mask(`x${s}/b.js`).includes('a1a1'));
  for (const f of ['assets/session_state.js', 'hub/browsersession_id.json']) assert.strictEqual(mask(f), f);
});
