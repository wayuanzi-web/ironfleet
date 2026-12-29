'use strict';
// 接口落地（1-1）的檢查：公開接口、依賴方向的公開入口、模組要有說明與測試。每一種都有故意寫錯的樣本
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { tree, hit, clean } = require('./_tree.js');
const pub = require('../public.js');
const deps = require('../deps.js');
const index = require('../../build/index.js');

const ROOT = path.resolve(__dirname, '../../..');
const real = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const API = 'engine/public.d.ts';
const BOOK = 'engine/CONTRACT.md';
const demo = (f) => new RegExp(`\`\`\`js\\n// ${f.replace(/[.]/g, '\\.')}\\n([^]*?)\`\`\``).exec(real(BOOK))[1];
const RULES = 'modes/example/rules.js';
const SEAT = 'seats/example/index.js';
const T = "import('../../engine/public.d.ts')";
// 真的接口＋一頁空的約定，再加上要試的檔
const on = (files) => tree({ [API]: real(API), [BOOK]: '# 約定\n', ...files }, (d) => pub.check(d, []));

test('公開接口：現在這一份過得了，範例拿來當真的零件也過', () => {
  clean(pub.check(ROOT, []));
  clean(on({ [RULES]: demo(RULES), [SEAT]: demo(SEAT), 'modes/example/view.js': `/** @type {${T}.ModeViewModule} */\nexport const view = { id: 'example', create: (api) => ({ load: async () => {}, start() {}, onEvent() {}, frame() {}, end() {}, dispose() { api.text('x'); } }) };\n` }));
});
test('公開接口：零件用了沒公開的、交錯形狀、少交、改唯讀的，都抓得到', () => {
  const r = on({
    'modes/a/rules.js': demo(RULES).replace('ctx.distance(me, id)', 'ctx.truth(me, id)'),
    'modes/b/rules.js': demo(RULES).replace('export const rules', 'export const rule'),
    'modes/c/rules.js': `/** @type {${T}.ModeRules<{n: number}>} */\nexport const rules = { id: 'c', start: () => ({ n: 0 }), onEvent(ctx, s, ev) { ev.step = 3; }, end: (_c, s) => s };\n`,
    'modes/d/rules.js': "export const rules = { id: 'd', start: () => ({}), end: () => null, conditions: 1, tick: 'x' };\n",
    'seats/e/index.js': demo(SEAT).replace('dispose() {},', ''),
    'seats/f/index.js': demo(SEAT).replace("api.widget('reticle'", "api.widget('laser'"),
  });
  hit(r, 'modes/a/rules.js', "'truth'", "'rules'", 'read-only', "'dispose'", 'laser');
  for (const f of ['modes/b/', 'modes/c/', 'modes/d/', 'seats/e/', 'seats/f/']) assert.ok(r.bad.some((s) => s.includes(f)), f);
});
test('攻擊命令「在多遠、多高投」：不寫可以，要寫就是公尺的數字', () => {
  const order = (more) => on({ [RULES]: `${demo(RULES)}\n/** @type {${T}.Command} */\nexport const order = { to: 'tb2', do: 'attack', target: 'yamato'${more} };\n` });
  clean(order(''));
  clean(order(', releaseM: 1400, releaseAltM: 60'));
  for (const key of ['releaseM', 'releaseAltM']) for (const v of ["'1400'", 'null']) hit(order(`, ${key}: ${v}`), RULES, "is not assignable to type 'number");
});
test('公開接口：只有畫面、沒有主要那一個檔會紅', () => {
  hit(on({ 'modes/a/view.js': 'export const x = 1;', 'seats/a/keys.js': 'export const x = 1;' }), 'modes/a/ 少了 rules.js', 'seats/a/ 少了 index.js', 'modes/a/view.js 交出來的 ModeViewModule 不對');
});
test('公開接口：用 any 或關掉檢查繞過去會紅，字裡有 any 不會', () => {
  hit(on({ 'modes/a/rules.js': demo(RULES).replace('@typedef {{ hits: number,', '@typedef {{ more: any, hits: number,').replace('hits: 0,', 'hits: 0, more: 1,') }), '寫成 any');
  hit(on({ 'seats/a/index.js': `// @ts-nocheck\nexport const seat = 1;\n` }), '關掉型別檢查');
  clean(on({ [RULES]: `// any mode can read this\n${demo(RULES)}` }));
});
test('公開接口：宣告本身寫錯、沒寫【何時】會紅', () => {
  const bad = (more) => tree({ [API]: `${real(API)}\n${more}`, [BOOK]: '' }, (d) => pub.check(d, []));
  hit(bad('export interface Oops { readonly a: NoSuchType }'), 'NoSuchType');
  hit(bad('export declare function later(a: number): void;'), 'later 沒寫【何時】');
  hit(bad('export interface Later { go(): void }'), 'Later.go 沒寫【何時】');
  clean(bad('/** 【何時】隨時 */\nexport interface Later { go(): void; readonly n: number }'));
  hit(tree({ 'a.txt': '' }, (d) => pub.check(d, [])), '找不到');
  hit(tree({ [API]: real(API) }, (d) => pub.check(d, [])), '找不到 engine/CONTRACT.md');
});
test('約定頁：提到不存在的名稱、範例過不了型別會紅', () => {
  const say = (t) => tree({ [API]: real(API), [BOOK]: t }, (d) => pub.check(d, []));
  hit(say('用 `BattlePort.fly()`、`BattlePort.nope`、`Behaviour`、`launchAll()`'), 'BattlePort.fly()', 'BattlePort.nope', 'Behaviour', 'launchAll()');
  clean(say('用 `BattlePort.act()`、`ChainRun`、`createBattle(setup, rules)`、`README.md`、`core`、`end`'));
  hit(say(`\`\`\`js\n// modes/x/rules.js\n${demo(RULES).replace('ctx.player)', 'ctx.pilot)')}\`\`\``), '的範例', 'pilot');
});
test('已鎖的接口：多了不擋，少了、改了、多了必填的會擋；註解與空白不算', () => {
  const src = `/** 【何時】隨時 */
export interface ModeRules { readonly id: string; end(): void }
/** 【何時】隨時 */
export interface Port { act(a: string): string; stop(): void }
export type Act = "a" | "b";
export type N = number;
/** 【何時】隨時 */
export declare function go(n: N): void;
`;
  const was = pub.surface(src).out;
  const diff = (f) => pub.lost(was, pub.surface(f(src)).out);
  assert.deepStrictEqual(diff((s) => s.replace('stop(): void', 'stop():   void; /** 新的 */ more(): void').replace('"b"', '"b" | "c"').replace('end(): void', 'end(): void; tick?(): void').concat('export type New = 1;')), []);
  for (const [a, b, want] of [
    ['; stop(): void', '', '少了 Port.stop'], ['act(a: string)', 'act(a: number)', '改了 Port.act'], [' | "b"', '', '少了 Act.b'], ['N = number', 'N = string', '改了 N'],
    ['go(n: N)', 'go(n?: N)', '改了 go'], ['export declare function go', 'declare function go', '少了 go'], ['end(): void', 'end(): void; must(): void', 'ModeRules 多了必填的 must'], ['id: string', 'id?: string', '改了 ModeRules.id'],
  ]) assert.ok(diff((s) => s.replace(a, b)).some((x) => x.includes(want)), want);
  const lock = (text) => tree({ [API]: text, [BOOK]: '', 'engine/LOCKED.json': { public: pub.surface(real(API)).out } }, (d) => pub.check(d, []));
  clean(lock(real(API)));
  hit(lock(real(API).replace('drain(): readonly SimEvent[];', '')), '已鎖的接口：少了 BattlePort.drain');
});
test('還沒鎖以前：和主線比，少了與改了的列出來，不擋', () => {
  const r = tree({ [API]: real(API), [BOOK]: '' }, (d) => pub.check(d, [{ file: API, old: Buffer.from(`${real(API)}\nexport type Gone = 1;`), now: null }]));
  clean(r);
  assert.ok(r.notes.some((s) => s.includes('少了 Gone')));
});

test('依賴方向：公開接口只能當型別、寫在註解裡；指到引擎別的檔、別的零件都會紅', () => {
  const r = (src, f = 'seats/a/index.js') => tree({ [f]: src, 'engine/ship/hull.js': '', 'seats/b/index.js': '' }, (d) => deps.check(d));
  clean(r(`/** @type {${T}.SeatModule} */\nexport const seat = 1;`));
  clean(r("/** @type {import('../../engine/public').SeatModule} */\nexport const seat = 1;"));
  hit(r("import { createBattle } from '../../engine/public.d.ts';"), '只有型別');
  hit(r("import { createBattle } from '../../engine/public.js';"), '只有型別');
  hit(r("const x = await import('../../engine/public.d.ts');"), '只有型別');
  hit(r("/** @type {import('../../engine/ship/hull.js').Hull} */\nexport const seat = 1;"), '第 1 行', '只能用引擎公開的入口');
  hit(r("/** @type {import('../b/index.js').X} */\nexport const seat = 1;"), '不可以引用 seats/b');
  hit(r("/** @type {import('three').Mesh} */\nexport const seat = 1;"), '套件「three」的型別');
});

test('模組：沒有說明、說明沒寫做什麼、沒有測試會紅；都有就過，目錄列得出來', () => {
  const T1 = "require('node:test').test('x', () => {});\n";
  const ok = { 'engine/air/core.js': 'export const step = 1;\nexport function fly() {}\n', 'engine/air/README.md': '# 飛行\n\n一架飛機怎麼動。\n', 'engine/air/core.test.js': T1 };
  const at = (files) => tree(files, (d) => index.check(d));
  clean(at(ok));
  clean(at({ 'engine/air/core.js': '', 'engine/air/README.md': ok['engine/air/README.md'], 'test/air/core.test.js': T1 }));
  clean(at({ 'engine/core/limits.json': '{}', 'engine/VERSION': '0.1.0' }));
  hit(at({ 'modes/a/rules.js': '' }), 'modes/a/ 沒有 README.md', 'modes/a/ 沒有測試');
  hit(at({ 'engine/weapons/gun/x.js': '', 'engine/weapons/gun/README.md': '# 槍\n' }), 'engine/weapons/gun/README.md 標題下面', 'engine/weapons/gun/ 沒有測試');
  const md = tree(ok, (d) => index.render(d));
  assert.match(md, /`engine\/air\/` \| 一架飛機怎麼動。 \| 01 \| `step` `fly` \| 1 \|/);
});
