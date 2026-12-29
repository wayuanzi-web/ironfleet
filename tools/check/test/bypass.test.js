'use strict';
// 繞得過檢查的寫法（1-1 第 1 輪審核退回的三種，和同一類的）。每一條旁邊都有合規的對照，確定不是整批誤抓
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { tree, hit, clean } = require('./_tree.js');
const pub = require('../public.js');
const deps = require('../deps.js');
const index = require('../../build/index.js');
const ROOT = path.resolve(__dirname, '../../..');
const API = 'engine/public.d.ts';
const REAL = fs.readFileSync(path.join(ROOT, API), 'utf8');
const P = '../../engine/public.d.ts';
const at = "import('../../engine/public.d.ts')";

// ── 一、測試：算「有」的和真的跑的是同一份
const GOOD = { 'engine/zz/README.md': '# 甲\n\n乙。\n', 'engine/zz/index.js': 'export const two = () => 2;\n' };
const T = (want, head = "import test from 'node:test';") => `${head}\nimport assert from 'node:assert';\nimport { two } from './index.js';\ntest('x', () => assert.strictEqual(two(), ${want}));\n`;
const mods = (files) => tree({ ...GOOD, ...files }, (d) => index.check(d));
const runAll = (files) => tree({ ...GOOD, 'package.json': '{}', ...files }, (d) => {
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  return spawnSync(process.execPath, [path.join(ROOT, 'tools/build/index.js'), '--test'], { cwd: d, env, encoding: 'utf8' }).status;
});
test('測試：.test.js 與 .test.mjs 都算、也都真的會跑，失敗就紅', () => {
  for (const f of ['engine/zz/a.test.js', 'engine/zz/a.test.mjs', 'engine/zz/test/a.test.mjs', 'test/zz/a.test.mjs']) {
    const back = f.startsWith('test/') ? '../../engine/zz/index.js' : f.includes('/test/') ? '../index.js' : './index.js';
    const of = (n) => ({ [f]: T(n).replace('./index.js', back) });
    clean(mods(of(2)));
    assert.strictEqual(runAll(of(2)), 0, f);
    assert.strictEqual(runAll(of(3)), 1, `${f} 失敗要紅`);
  }
});
test('測試：不會被跑的檔名、空的測試檔，都不算有測試；旁邊有好的也照樣紅', () => {
  for (const f of ['a.test.cjs', 'a.test.ts', 'a.spec.js', 'a_test.js', 'a-test.mjs', 'check.js']) {
    hit(mods({ [`engine/zz/${f}`]: T(3) }), `engine/zz/${f} 不會被跑到`, 'engine/zz/ 沒有測試');
    hit(mods({ [`engine/zz/${f}`]: T(3), 'engine/zz/ok.test.js': T(2) }), `engine/zz/${f} 不會被跑到`);
  }
  hit(mods({ 'engine/zz/a.test.js': '' }), 'engine/zz/ 沒有測試', '不會被跑到');
  hit(mods({ 'engine/zz/a.test.js': "import assert from 'node:assert';\nassert.ok(1);\n" }), 'engine/zz/ 沒有測試');
  hit(mods({ 'engine/zz/ok.test.js': T(2), 'tools/x/a.test.mjs': T(2), 'packs/a/a.test.js': T(2) }), 'tools/x/a.test.mjs', 'packs/a/a.test.js');
});

test('測試：npm run check 真的有跑那一份清單', () => {
  const steps = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts.check.split('&&').map((x) => x.trim());
  assert.ok(steps.includes('node tools/build/index.js --test'), 'check 一定要叫 index.js --test');
  assert.ok(steps.includes('node tools/build/index.js --check'));
});

// ── 二、引用：換一種寫法一樣擋
const OTHER = { 'engine/core/inner.js': '', 'modes/b/view.js': '', 'seats/b/index.js': '' };
const dep = (src, f = 'modes/strike/view.js', more = {}) => tree({ ...OTHER, [f]: src, ...more }, (d) => deps.check(d));
test('引用：型別換成 @import、跨行、typeof、參考路徑，指到引擎內部或別的零件都紅', () => {
  for (const to of ['../../engine/core/inner.js', '../b/view.js', '../../seats/b/index.js']) for (const src of [
    `/** @import { Inner } from '${to}' */\nexport const x = 1;`,
    `/** @import * as Inner from "${to}" */\nexport const x = 1;`,
    `/** @import Inner from '${to}' */\nexport const x = 1;`,
    `/**\n * @import {\n *   Inner,\n * } from '${to}'\n */\nexport const x = 1;`,
    `/** @type {import(\n * '${to}').Inner} */\nexport const x = 1;`,
    `/** @typedef {typeof import('${to}')} All */\nexport const x = 1;`,
    `/** @typedef {object} A\n * @property {import('${to}').Inner} a */\nexport const x = 1;`,
    `/// <reference path="${to}" />\nexport const x = 1;`,
  ]) hit(dep(src), 'modes/strike/view.js 第', to.includes('engine') ? '只能用引擎公開的入口' : '不可以引用');
  clean(dep(`/** @import { SeatModule } from '${P}' */\n/** @import * as A from '${P}' */\n/** @type {${at}.SeatModule | null} */\nexport const x = null;`));
  clean(dep("// @import { A } from '../b/view.js'\nexport const s = \"import('../b/view.js')\";"));
  hit(dep("/** @import { Mesh } from 'three' */\nexport const x = 1;"), '套件「three」的型別');
});
test('引用：真的載入也一樣，轉出口、動態載入、工作執行緒、網址、算出來的字都看得到', () => {
  const to = '../../engine/core/inner.js';
  for (const src of [
    `import '${to}';`, `import a from '${to}';`, `import * as a from '${to}';`, `import a, {\n  b,\n} from '${to}';`, `import a from '${to}' with { type: 'json' };`,
    `export * from '${to}';`, `export * as a from '${to}';`, `export { a } from '${to}';`, `export { default } from '${to}';`,
    `const a = await import('${to}');`, `const a = import(\`${to}\`);`, `import(/* 說明 */ '${to}').then((m) => m);`, `const a = require('${to}');`, `import a from '\\u002e./../engine/core/inner.js';`,
    `const u = new URL('${to}', import.meta.url);`, `new Worker('${to}');`, `const u = import.meta.resolve('${to}');`,
  ]) hit(dep(src), '第 1 行', '只能用引擎公開的入口');
  for (const src of ["const a = await import('../../engine/' + 'core/inner.js');", 'export const go = (f) => import(f);', 'const a = import(`../../engine/${1}/x.js`);']) hit(dep(src), '用變數決定要載入哪個檔');
  // 檔名夾變數：前面固定的字照樣看得出往哪個資料夾
  const shell = (src) => dep(src, 'engine/shell/seats.js');
  hit(shell('export const load = (id) => import(`../../seats/${id}/index.js`);'), '引擎不可以引用 seats/');
  hit(shell('export const url = (z, f) => new URL(`../../packs/${z}/${f}`, import.meta.url);'), '引擎不可以引用 packs/');
  hit(shell("export const load = (id) => import('../../modes/' + id + '/index.js');"), '引擎不可以引用 modes/');
  hit(shell('export const go = (id) => new Worker(`../../seats/${id}/w.js`);'), '引擎不可以引用 seats/');
  for (const x of ['../../packs/a/${x}.png', '../b/${x}.png', './${x}/../../../seats/b/a.png']) hit(dep(`export const u = (x) => new URL(\`${x}\`, import.meta.url);`), '不可以引用');
  hit(dep('export const u = (x) => new URL(`../../engine/fx/${x}.png`, import.meta.url);'), '只能用引擎公開的入口');
  for (const x of ['${x}.png', '${x}']) hit(dep(`export const u = (x) => new URL(\`${x}\`, import.meta.url);`), '開頭要是固定的字');
  hit(dep('export const u = (x) => new URL(`../fx/${x}.png`, import.meta.url);', 'engine/core/a.js'), '模擬不可以引用畫面');
  for (const f of ['modes/strike/view.js', 'engine/core/a.js']) hit(dep('export const load = (x) => import(`./${x}.js`);', f), '用變數決定要載入哪個檔');
  for (const f of ['modes/strike/view.js', 'seats/a/index.js', 'engine/shell/a.js', 'engine/core/a.js']) clean(dep('export const u = (x) => [new URL(`./${x}.png`, import.meta.url), new URL(`./img/${x}`, import.meta.url)];', f));
  clean(shell('export const load = (x) => import(`./lang/${x}.js`);'));
  hit(dep("import { createRequire } from 'node:module';\ncreateRequire(import.meta.url)('../../engine/core/inner.js');"), '套件「node:module」');
  hit(dep("import a from './test/help.js';", 'modes/strike/view.js', { 'modes/strike/test/help.js': '' }), '測試用的檔');
  clean(dep("import a from './part.js';\nexport * from './part.js';", 'modes/strike/view.js', { 'modes/strike/part.js': '' }));
});
test('引用：引擎的型別也照方向；程式只准 .js、.mjs', () => {
  hit(dep("/** @import { A } from '../../modes/b/view.js' */\nexport const x = 1;", 'engine/core/a.js'), '引擎不可以引用 modes/');
  hit(dep("/** @type {import('../fx/a.js').A} */\nexport const x = 1;", 'engine/core/a.js'), '模擬不可以引用畫面');
  for (const f of ['modes/strike/a.cjs', 'seats/a/a.ts', 'modes/strike/types.d.ts', 'engine/core/a.tsx', 'engine/fx/a.mts']) hit(dep('', f), `${f}，程式只用 .js`);
  hit(dep('', 'packs/zone/a.cts'), '內容包不可以有程式');
  clean(dep('', 'modes/strike/a.mjs'));
});

// ── 三、型別：等於沒有型別的寫法
const all = (files) => tree({ [API]: REAL, 'engine/CONTRACT.md': '', 'seats/a/index.js': SEAT, ...files }, (d) => pub.check(d, []));
const on = (src, f = 'seats/a/part.js') => all({ [f]: src });
const SEAT = `/** @type {${at}.SeatModule} */\nexport const seat = { seat: 'a', create: () => ({ load: async () => {}, start() {}, onEvent() {}, frame() {}, camera: () => ({ mode: 'chase', on: { unit: 0 }, offset: [0, 4, 15], look: { yaw: 0, pitch: 0 }, up: 'world', fovDeg: 60, lagSec: 0.15 }), end() {}, dispose() {} }) };\n`;
const API_T = `${at}.SeatApi`;
test('型別：any 放在哪一種標記、哪一行都紅；*、?、Function、Object 一樣', () => {
  const list = [
    ['any', '@typedef {object} A\n * @property {any} a'], ['any', '@param {{\n *   a: any\n * }} x'], ['*', '@param {*} x'], ['any', '@param {Array<any>} x'], ['any', '@param {any[]} x'], ['any', '@param {Record<string,\n * any>} x'],
    ['?', '@param {?} x'], ['Function', '@param {Function} x'], ['Object', '@param {Object} x'], ['any', '@param {(a: any) => void} x'], ['any', '@callback F\n * @param {any} a\n * @returns {void}'],
    ['any', '@template {any} Q'], ['any', '@this {any}'], ['any', '@typedef {{ a: string, b: any }} A'], ['any', '@returns {Promise<any>}'],
  ];
  // 一次放很多檔，只過一次型別，比較快
  const r = all(Object.fromEntries(list.map(([, doc], i) => [`seats/a/p${i}.js`, `/**\n * ${doc}\n */\nexport function f(x) { return x; }\n`])));
  list.forEach(([name, doc], i) => assert.ok(r.bad.some((s) => s.includes(`seats/a/p${i}.js 第`) && s.includes(`不可以把型別寫成 ${name}，`)), `${doc}：${JSON.stringify(r.bad)}`));
  hit(on('export const x = /** @type {any} */ (1);'), '不可以把型別寫成 any');
  hit(on('export const x = /** @satisfies {any} */ (1);'), '不可以把型別寫成 any');
  clean(on('/** any 這個字寫在說明裡沒關係，* 也是，Function 也是\n * @param {string} x 可以是 any 字 */\nexport const f = (x) => `any ${x}`;\n'));
});
test('型別：沒寫 any 也會變成 any 的，拿來用就紅；先寫明型別就過', () => {
  hit(on("export const n = JSON.parse('{}').deep.er;"), 'JSON.parse', '的型別是 any');
  hit(on("const { a } = JSON.parse('{}');\nexport const n = a;"), '的型別是 any');
  hit(on('const m = new Map();\nexport const n = m.get(1).x;'), '的型別是 any');
  hit(on(`/** @param {${API_T}} api */\nexport const f = (api) => api.text(JSON.parse('1'));`), '傳進去也沒有人檢查');
  clean(on("/** @type {{ a: number }} */\nconst j = JSON.parse('{}');\n/** @type {Map<number, { x: number }>} */\nconst m = new Map();\nexport const n = j.a + (m.get(1)?.x ?? 0);"));
});
test('型別：硬轉、多寫一格，也拿不到沒公開的東西；一般的轉型可以', () => {
  const f = (body) => on(`/** @param {${API_T}} api */\nexport const f = (api) => ${body};`);
  hit(f(`/** @type {${API_T} & { truth(): number }} */ (api).truth()`), '公開接口沒有的 truth');
  hit(f('/** @type {{ truth(): number }} */ (/** @type {unknown} */ (api)).truth()'), '不可以先轉成 unknown');
  hit(on(`/** @param {${API_T}} api */\nexport function f(api) {\n  /** @type {unknown} */\n  const u = api;\n  return /** @type {{ truth(): number }} */ (u).truth();\n}`), '不可以先轉成 unknown');
  const wide = SEAT.replace('create: () =>', `create: /** @param {${at}.SeatSpec} _s @param {${API_T} & { truth(): number }} api */ (_s, api) =>`);
  assert.notStrictEqual(wide, SEAT);
  hit(on(wide, 'seats/a/index.js'), "Property 'truth' is missing"); // 函式本體是對的，只有參數多一格
  clean(on("export const f = () => { try { return 1; } catch (e) { return /** @type {Error} */ (e).message; } };\nexport const v = /** @type {[number, number]} */ ([1, 2]);"));
  clean(on(`/** @param {${at}.SimEvent} ev */\nexport const g = (ev) => /** @type {${at}.SimEvent & { kind: 'hit' }} */ (ev).data;`));
});

// ── 四、結算規則在模擬裡跑：不碰網頁、時鐘、亂數，不留檔案層級的狀態
const rule = (src, more = {}) => dep(src, 'modes/strike/rules.js', more);
test('結算規則：網頁、時間、亂數、全域、檔案層級的變數都紅，它載入的檔也算', () => {
  for (const [src, what] of [
    ['export const f = () => document.title;', '網頁（document）'], ['export const f = () => ({ window });', '網頁（window）'], ['export const f = () => typeof localStorage;', '網頁（localStorage）'],
    ['export const f = () => Math.random();', '自己的亂數'], ["export const f = () => Math['random']();", '自己的亂數'], ['const { random } = Math;\nexport const f = () => random();', '自己的亂數'], ['const M = Math;\nexport const f = () => M.random();', '自己的亂數'], ['export const f = () => crypto.randomUUID();', '自己的亂數'],
    ['export const f = () => Date.now();', '真實時間（Date）'], ['export const f = () => new Date();', '真實時間（Date）'], ['export const f = () => performance.now();', '真實時間（performance）'], ['export const f = () => setTimeout(f, 1);', '真實時間'],
    ['export const f = () => globalThis.x;', '全域（globalThis）'], ['let n = 0;\nexport const f = () => n++;', '檔案層級會變的變數（n）'], ['export var n = 0;', '檔案層級會變的變數（n）'], ['const seen = new Map();\nexport const f = () => seen;', '檔案層級會變的變數（seen）'], ['const l = [];\nexport const f = () => l;', '檔案層級會變的變數（l）'],
  ]) hit(rule(src), `結算規則不可以有${what}`);
  hit(rule("import { f } from './sum.js';\nexport const g = f;", { 'modes/strike/sum.js': "export * from './deep.js';", 'modes/strike/deep.js': 'export const f = () => Math.random();' }), 'modes/strike/deep.js 第 1 行');
  clean(rule("const NAMES = ['a'];\nconst K = { a: 1 };\nexport const f = (document, s) => { let n = Math.max(1, Math.PI); n += document.title + s.Date.window; return { n, window: K, l: NAMES }; };\n// Math.random()\nexport const s = 'Date.now()';"));
  hit(rule('const g = (document) => document;\nexport const f = () => document.title + g(1);'), '第 2 行', '網頁（document）');
  clean(dep('let n = 0;\nexport const f = () => document.title + Math.random() + Date.now() + n++;'));
});
test('引擎的模擬那一半：網頁、亂數、日期也紅', () => {
  hit(dep('export const f = () => Math.random() + Date.now();', 'engine/core/a.js'), '模擬不可以用自己的亂數', '模擬不可以用真實時間');
  hit(dep('export const f = () => ({ document });', 'engine/ship/a.js'), '模擬不可以讀網頁');
  clean(dep('export const f = () => document.title + Math.random();', 'engine/fx/a.js'));
});
