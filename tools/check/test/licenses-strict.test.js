'use strict';
// 授權登記收緊（0-9e）：只寫符號、全形或看不見的字、英文全名沒附連結，都混不過去
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { tree, hit, clean } = require('./_tree.js');
const { scanFolder } = require('../publish.js');
const licenses = require('../licenses.js');

const ROOT = path.join(__dirname, '../../..');
const URL = 'https://creativecommons.org/licenses/by/4.0/';
const E = { file: 'a.png', by: '某館', license: 'CC BY 4.0', from: 'https://example.org/a', url: URL };
const flaw = (x) => licenses.flaw({ ...E, ...x });
const wide = (t) => [...t].map((c) => (c === ' ' ? '\u3000' : String.fromCharCode(c.charCodeAt(0) + 0xfee0))).join('');

test('只寫符號、看不見的字：四格都算沒寫，有附連結也一樣', () => {
  for (const k of ['file', 'by', 'license', 'from']) for (const v of ['-', '－', '—', '…', '.', '／', '***', '\u200b', '\u3164', '\u2800', '\u00ad', '\ufeff \u200d', '\u3000']) assert.strictEqual(flaw({ [k]: v }), `少了 ${k}`, `${k} 寫 ${JSON.stringify(v)}`);
});
test('授權看不出是什麼：擋，全形、夾看不見的字也擋', () => {
  for (const v of ['待查證', '待\u200b查證', 'abc\u200bunknown', 'unknown', wide('unknown'), 'un\u200bknown', wide('N/A'), 'n.a.', 'TBD', 'tbc', 'Not specified', '未標示', '無授權', '沒有授權', '版權所有', '保留所有權利', wide('All rights reserved'), 'x', '1']) assert.strictEqual(flaw({ license: v }), '授權寫得不清楚', v);
});
test('CC BY 換任何寫法都要附連結', () => {
  for (const v of ['CC BY 4.0', 'CC-BY-SA', 'ccby', wide('CC BY 4.0'), 'C\u200bC BY', 'Creative Commons Attribution', wide('Creative Commons Attribution 4.0'), 'creative  commons', 'CreativeCommons']) {
    assert.strictEqual(flaw({ license: v, url: undefined }), 'CC BY 類的要附授權連結 url', v);
    assert.strictEqual(flaw({ license: v }), '', v);
  }
});
test('不是自己做的都要附連結，認不得的寫法也一樣', () => {
  for (const v of ['MIT', 'Public domain', '公有領域', 'CC0', 'СС ВY 4.0', '姓名標示 4.0', '署名 4.0', '自己做的，改作自別人的圖', '本專案自製（部分取自某館）', '不是自己做的']) {
    assert.match(flaw({ license: v, url: undefined }), /^不是自己做的，要附授權連結 url/, v);
    assert.strictEqual(flaw({ license: v }), '', v);
  }
});
test('連結要是真的網址；好幾個用空白隔開，每一個都要對', () => {
  for (const url of ['', ' ', '-', 'https://', 'https://x', 'http://example.org/', 'https:// example.org', '見網站', `${URL} -`, `${URL} http://example.org`, 7, null, [URL]]) assert.notStrictEqual(flaw({ url }), '', JSON.stringify(url));
  for (const url of [URL, 'https://example.org', `${URL} https://example.org/b?c=d#e`]) assert.strictEqual(flaw({ url }), '', url);
});
test('自己做的不用附連結', () => {
  for (const v of ['自己做的', '自己做的，用程式產生', '自己做的,用程式產生', ' 本專案自製 ']) assert.strictEqual(flaw({ license: v, url: undefined }), '', v);
});
test('整個掃描也擋；登記指令不收', () => {
  const png = Buffer.from('\x89PNG\r\n\x1a\n\0\0\0\0', 'latin1');
  const run = (x) => tree({ 'out/licenses.json': { files: { [licenses.sha(png)]: { ...E, ...x } } }, 'out/public/a.png': png }, (root) => scanFolder(`${root}/out/public`, { root }));
  clean(run({}));
  hit(run({ license: '-' }), '沒登記授權的素材：a.png，少了 license');
  hit(run({ license: 'Creative Commons Attribution', url: undefined }), '沒登記授權的素材：a.png，CC BY 類的要附授權連結');
  tree({ 'a.png': png }, (root) => {
    const add = (...x) => spawnSync('node', [path.join(ROOT, 'tools/check/licenses.js'), 'add', 'licenses.json', 'a.png', '--by', '某館', '--from', '某頁', ...x], { cwd: root, encoding: 'utf8' });
    assert.strictEqual(add('--license', '-').status, 1);
    assert.strictEqual(add('--license', wide('CC BY')).status, 1);
    assert.strictEqual(fs.existsSync(path.join(root, 'licenses.json')), false);
    assert.strictEqual(add('--license', wide('CC BY'), '--url', URL).status, 0);
  });
});
test('repo 裡現有的登記，和共用材質的授權（會寫進 out/licenses.json）全部過', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter((f) => fs.existsSync(path.join(ROOT, f)));
  const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const books = files.filter((f) => /(^|\/)licenses\.json$/.test(f)).flatMap((f) => Object.values(read(f).files).map((e) => [`${f} ${e.file}`, e]));
  const own = files.filter((f) => /^packs\/[^/]+\/materials\/[^/]+\.json$/.test(f)).map((f) => [f, read(f)]).filter(([, m]) => m.license).map(([f, m]) => [f, { file: f, by: '本專案', license: m.license, from: f }]);
  assert.ok(books.length && own.length);
  assert.deepStrictEqual([...books, ...own].map(([f, e]) => [f, licenses.flaw(e)]).filter(([, bad]) => bad), []);
});
