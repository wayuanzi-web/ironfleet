'use strict';
// 分層：每一個引擎資料夾都登記在模擬或畫面其中一邊，還沒建的也先登記；沒登記的不准放程式
const test = require('node:test');
const { tree, hit, clean } = require('./_tree.js');
const deps = require('../deps.js');
const run = (files) => tree(files, (d) => deps.check(d));

const SIM = ['core', 'sense', 'air', 'ship', 'sub', 'land', 'weapons/gun', 'schema', 'world', 'world/terrain'];
const DRAW = ['world/draw', 'base', 'base/look', 'padkit', 'padkit/draw', 'fx', 'fx/sink', 'shell', 'save'];
const up = (dir) => '../'.repeat(dir.split('/').length);

test('模擬的每一個資料夾：引用畫面的每一個資料夾都擋，讀網頁、引用套件也擋', () => {
  for (const a of SIM) {
    for (const b of DRAW) hit(run({ [`engine/${a}/x.js`]: `import y from '${up(a)}${b}/y.js';` }), `engine/${a}/x.js 第 1 行，模擬不可以引用畫面那一邊`);
    hit(run({ [`engine/${a}/x.js`]: 'const w = window.innerWidth;' }), '模擬不可以讀網頁');
    hit(run({ [`engine/${a}/x.js`]: "import * as T from 'three';" }), '不可以直接引用套件');
  }
});
test('畫面的每一個資料夾：可以引用模擬、讀網頁、用套件', () => {
  for (const b of DRAW) for (const a of SIM) clean(run({ [`engine/${b}/x.js`]: `import * as T from 'three';\nimport y from '${up(b)}${a}/y.js';\nconst w = window.innerWidth;` }));
});
test('沒登記的資料夾、直接放在 engine/ 底下的程式：擋下來，不會變成兩邊之間的後門', () => {
  for (const f of ['engine/newone/x.js', 'engine/x.js', 'engine/shipyard/x.js', 'engine/newone/test/x.test.js']) hit(run({ [f]: 'export const a = 1;' }), `${f} 不在任何一層`);
  clean(run({ 'engine/newone/README.md': '# 說明', 'engine/public.d.ts': 'export type A = 1;' }));
});
