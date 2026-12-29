'use strict';
// 公開前掃描：模型管線產生的授權登記（out/licenses.json）讀得到，沒登記、少一項的照擋；很長的重複字不會拖垮
const test = require('node:test');
const assert = require('node:assert');
const { tree, hit, clean } = require('./_tree.js');
const { scanFolder } = require('../publish.js');
const { mask } = require('../redline.js');
const licenses = require('../licenses.js');

const GLB = Buffer.concat([Buffer.from('glTF'), Buffer.from([2, 0, 0, 0, 20, 0, 0, 0, 0, 0, 0, 0]), Buffer.from('JSON')]);
const WEBP = Buffer.from('RIFF\x04\0\0\0WEBP', 'latin1');
const OK = { file: 'ship.glb', by: '本專案', license: '自己做的', from: '模型 pacific.example-1944' };
// 公開的資料夾裡有一個模型、一張貼圖；登記寫在 at
const run = (files, at = 'out/licenses.json') => tree({ [at]: { files }, 'out/public/assets/ship.glb': GLB, 'out/public/assets/ship.webp': WEBP }, (root) => scanFolder(`${root}/out/public`, { root }));
const [G, W] = [licenses.sha(GLB), licenses.sha(WEBP)];

test('管線產生的登記讀得到，每一個檔都登記好就過', () => {
  clean(run({ [G]: OK, [W]: { ...OK, file: 'ship.webp' } }));
});
test('少登記一個檔就擋，而且說得出是哪一個', () => {
  const r = run({ [G]: OK });
  hit(r, '沒登記授權的素材：assets/ship.webp，沒有登記');
  assert.strictEqual(r.bad.length, 1);
});
for (const k of Object.keys(OK)) {
  test(`登記少一項就擋：${k}`, () => {
    for (const v of [undefined, '', ' ', 7]) hit(run({ [G]: { ...OK, [k]: v }, [W]: OK }), `沒登記授權的素材：assets/ship.glb，少了 ${k}`);
  });
}
test('授權寫得不清楚、CC BY 沒附連結、內容換了沒重新登記，都擋', () => {
  hit(run({ [G]: { ...OK, license: '待查證' }, [W]: OK }), 'assets/ship.glb，授權寫得不清楚');
  hit(run({ [G]: { ...OK, license: 'CC BY 4.0' }, [W]: OK }), 'assets/ship.glb，CC BY 類的要附授權連結');
  hit(run({ [licenses.sha(Buffer.concat([GLB, GLB]))]: OK, [W]: OK }), 'assets/ship.glb，沒有登記');
});
test('登記檔放在公開的資料夾裡不算數，壞掉的登記檔不會當成過', () => {
  hit(run({ [G]: OK, [W]: OK }, 'out/public/licenses.json'), 'assets/ship.glb，沒有登記');
  assert.throws(() => tree({ 'out/licenses.json': '{ 壞掉', 'out/public/a.txt': 'x' }, (root) => scanFolder(`${root}/out/public`, { root })));
});
test('很長的重複字：三十萬個字在 20 秒內掃完，後面的信箱照樣抓得到', () => {
  const mail = ['someone', 'example.org'].join('@');
  for (const c of ['a', 'a.', '\\', '<a', '<!--']) {
    const start = Date.now();
    hit(tree({ 'a.html': `${c.repeat(300000 / c.length)} ${mail}` }, (dir) => scanFolder(dir)), '個人信箱：a.html');
    assert.ok(Date.now() - start < 20000, `「${c}」掃了 ${Date.now() - start} 毫秒`);
  }
});
test('印出來的檔名：幾個信箱連在一起，每一個都遮掉', () => {
  const m = (a, b) => [a, b].join('@');
  const all = [m('first', 'example.com'), m('second', 'example.org'), m('third', 'example.net'), m('fourth', 'example.edu')];
  for (const n of [1, 2, 3, 4]) {
    for (const sep of ['_', '-', '+', '%20', '7', '.', ' ', '，']) {
      const text = mask(all.slice(0, n).join(sep));
      for (const word of ['first', 'second', 'third', 'fourth']) assert.ok(!text.includes(word), `${n} 個，用「${sep}」隔開，留下 ${word}`);
    }
  }
  const r = tree({ [`${all.join('_')}.txt`]: '沒事' }, (dir) => scanFolder(dir));
  hit(r, '個人信箱：');
  assert.ok(!/first|second|third|fourth/.test(r.bad.join('\n')));
});
