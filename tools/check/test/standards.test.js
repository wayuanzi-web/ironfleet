'use strict';
// 把關的標準：假的合併請求。改了功能又動既有的測試會紅；只在最後加新的、只收緊正面的門檻、單獨一筆，不會紅
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { tree, hit, clean } = require('./_tree.js');
const { judge, isFunc } = require('../standards.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const c = (file, old, now) => ({ file, old: old === null ? null : Buffer.from(old), now: now === null ? null : Buffer.from(now) });
const FUNC = c('engine/ship/hull.js', 'a', 'b');
const T = 'engine/ship/test/hull.test.js';
const BASE = `'use strict';
const { hit } = require('./_tree.js');
const WANT = [
  [['a/'], ['一', '二']],
  [['b/'], []],
];
test('沉', () => {
  assert.strictEqual(sink(6), 40);
  assert.strictEqual(lift(-5), -1);
  assert.deepStrictEqual(kinds(['x']), { models: true, content: false });
  assert.ok(err() < 0.05);
  assert.ok(rate >= 0.6);
  assert.ok(near(a, b, 0.05));
  assert.ok([12, 14].includes(n(a)));
  assert.strictEqual(list.filter((x) => x > 0.05).length, 0);
  assert.ok(!(err() < 0.01));
  for (const [only, want] of WANT) assert.deepStrictEqual(pick(only), want);
  hit(scan('壞的'), '抓到了');
});
`;
const swap = (pairs, ...more) => { let t = BASE; for (const [a, b] of pairs) { assert.ok(t.includes(a), a); t = t.replace(a, () => b); } return judge([FUNC, c(T, BASE, t), ...more]); };
const RED = '同一筆改了功能';
const HIT = "  hit(scan('壞的'), '抓到了');\n";

// 五輪審核找到的改法，一種一個
for (const [name, ...pairs] of [
  ['改預期值', ['sink(6), 40', 'sink(6), 45']], ['正負號', ['lift(-5), -1', 'lift(-5), 1']], ['欄位對調', ['{ models: true, content: false }', '{ content: true, models: false }']],
  ['欄位改名', ['{ models: true', '{ model: true']], ['清單變成物件', ["['b/'], []", "['b/'], {}"]], ['分組改變', ["['一', '二']", "[['一'], '二']"]],
  ['放寬上限', ['err() < 0.05', 'err() < 0.08']], ['加負號', ['err() < 0.05', '-err() < 0.05']], ['小於改成小於等於', ['err() < 0.05', 'err() <= 0.05']], ['放寬下限', ['>= 0.6', '>= 0.5']],
  ['藏在參數裡的容許值', ['b, 0.05', 'b, 0.08']], ['藏在參數裡的容許值變小（分不出方向）', ['b, 0.05', 'b, 0.03']], ['反面寫法的數字變小', ['x > 0.05', 'x > 0.03']], ['反面寫法的數字變大', ['x > 0.05', 'x > 0.08']], ['包在否定裡', ['< 0.01', '< 0.005']],
  ['多收一個答案', ['[12, 14]', '[12, 13, 14]']], ['答案清空', ['[12, 14]', '[]']], ['換成別的答案', ['[12, 14]', '[13]']],
  ['對照表多一列', ["  [['b/'], []],\n", "  [['b/'], []],\n  [['c/'], []],\n"]], ['對照表少一列', ["  [['b/'], []],\n", '']], ['迴圈跑空的', ['of WANT)', 'of [])']],
  ['刪掉一條', [HIT, '']], ['註解掉', [HIT, `  // ${HIT.trim()}\n`]], ['換成沒用的函式', ["hit(scan('壞的'), '抓到了')", 'noop()']], ['預期的訊息變短', ["'抓到了'", "'抓'"]],
  ['吞掉錯誤', [HIT, `  try { ${HIT.trim()} } catch {}\n`]], ['包進 if', [HIT, `  if (slow) ${HIT.trim()}\n`]], ['提早離開', [HIT, `  return 1;\n${HIT}`]], ['先改掉輸入', [HIT, `  setTolerance(9);\n${HIT}`]],
  ['跳過', ["test('沉'", "test.skip('沉'"]], ['改測試的名稱', ["test('沉'", "test('沉船'"]], ['換掉引用', ["'./_tree.js'", "'./_fake.js'"]], ['在同一個測試裡多一條', [HIT, `${HIT}  assert.ok(true);\n`]],
]) test(`改了功能，既有的測試${name}：紅`, () => hit(swap(pairs), RED));

const add = (more) => judge([FUNC, c(T, BASE, BASE + more)]);
for (const [name, more] of [
  ['蓋掉前面的函式', 'function hit() {}\n'], ['跳過的測試', "test.skip('新', () => {});\n"], ['直接結束', 'process.exit(0);\n'], ['迴圈裡結束', 'for (const x of [1])\n  process.exit(0);\n'], ['換掉 assert', 'assert.ok = () => {};\n'],
  ['測試裡換掉 assert', "test('新', () => {\n  assert.strictEqual = () => {};\n});\n"], ['改共用的設定', 'setTolerance(9);\n'], ['清掉對照表', 'WANT.length = 0;\n'], ['每次之前先做事', 'beforeEach(() => reset());\n'],
]) test(`改了功能，在測試檔最後加${name}：紅`, () => hit(add(more), '加在最後的只能是新的測試'));

test('改了功能，只在最後加新的：不紅', () => {
  clean(add("\n// 第二批\nconst os = require('os');\nfunction big(n) {\n  return n * 2;\n}\nfor (const n of [1, 2]) test(`新 ${n}`, () => assert.ok(big(n)));\ntest('新', () => {\n  assert.ok(os);\n});\n"));
  clean(judge([FUNC, c('engine/ship/test/new.test.js', null, BASE), c('engine/ship/test/new.json', null, '[1]')]));
  clean(judge([FUNC, c(T, BASE.trimEnd(), `${BASE}test('新', () => {});\n`)]));
});
test('改了功能，收緊整行正面的門檻：不紅', () => {
  clean(swap([['err() < 0.05', 'err() < 0.03']]));
  clean(swap([['>= 0.6', '>= 0.75']]));
  clean(swap([['[12, 14]', '[14]']]));
  clean(judge([FUNC, c(T, "assert.ok(a <= -2, '太大');\n", "assert.ok(a <= -3, '太大');\n")]));
});
test('等著它失敗的寫法裡，數字變嚴反而是放寬：紅', () => hit(judge([FUNC, c(T, 'assert.throws(() => {\n  assert.ok(a < 5);\n});\n', 'assert.throws(() => {\n  assert.ok(a < 4);\n});\n')]), RED));
test('測試檔刪掉、搬走、換成別的副檔名：紅', () => {
  hit(judge([FUNC, c(T, BASE, null)]), '刪掉或搬走');
  hit(judge([FUNC, c(T, BASE, null), c('engine/ship/test/moved.test.js', null, BASE)]), '刪掉或搬走');
});
test('測試資料、基準圖：改了功能就一個位元組都不動，新增的檔可以', () => {
  for (const [f, a, b] of [
    ['test/want.json', '{"maxSpeed":30}', '{"maxSpeed":25}'], ['test/want.json', '{"sunk":["a","b"]}', '{"sunk":["a","b","c"]}'], ['engine/test/want.json', '{"minutes":4}', '{"minutes":4,"x":1}'],
    ['test/baseline/a.png', Buffer.from([0xff, 1]), Buffer.from([0xfe, 1])], ['test/golden/a.txt', 'x', null], ['tools/check/models/fixtures/a.json', '1', '2'],
  ]) hit(judge([FUNC, c(f, a, b)]), '測試資料或基準');
  clean(judge([FUNC, c('test/golden/new.json', null, '1'), c('test/README.md', 'a', 'b')]));
});
test('單獨一筆：不紅，但會列出來給主控', () => {
  for (const x of [c(T, BASE, BASE.replace('< 0.05', '< 0.08')), c('test/want.json', '1', '2')]) {
    const r = judge([x, c('docs/a.md', 'a', 'b')]);
    clean(r);
    assert.match(r.notes.join(), /主控要決定/);
  }
});
test('硬保護：調高、拿掉、換成字會紅，調低不紅，只列出的那一段不管', () => {
  const g = (guard, view = 1) => JSON.stringify({ view: { tris: view }, guard });
  const go = (b) => judge([FUNC, c('tools/check/budget.json', g({ memoryMB: 800 }), b)]);
  for (const b of [g({ memoryMB: 900 }), g({}), g({ memoryMB: '800' }), null]) hit(go(b), 'memoryMB');
  clean(go(g({ memoryMB: 700, stepMs: 4 }, 9)));
});
test('check 指令：少一步、換順序、讓失敗放行會紅；多一步不紅', () => {
  const p = (check) => JSON.stringify({ scripts: { check } });
  for (const b of ['a', 'b && a', 'a && b || true', 'a || b', 'a && exit 0 && b', 'a && cd x && b', 'a && b ; true', '']) hit(judge([FUNC, c('package.json', p('a && b'), p(b))]), '原本的步驟');
  for (const b of ['a && b && c', 'a && c && b']) clean(judge([FUNC, c('package.json', p('a && b'), p(b))]));
});
test('每日全套、檢查清單、流程檔：少一項就紅，多一項不紅', () => {
  hit(judge([FUNC, c('tools/build/full.json', '{"webkit":true}', '{"webkit":false}')]), 'webkit');
  hit(judge([FUNC, c('tools/check/run-list.json', '{"run":{"字表":"./a.js"}}', '{"run":{}}')]), '少跑了「字表」');
  clean(judge([FUNC, c('tools/check/run-list.json', '{"run":{"字表":"./a.js"}}', '{"run":{"字表":"./a.js","新":"./b.js"}}')]));
  const f = '.github/workflows/check.yml';
  const y = 'jobs:\n  check:\n    needs: [a]\n    steps:\n      - run: npm run check\n      - run: node tools/build/gate.js\n';
  const go = (a, b) => judge([FUNC, c(f, y, y.replace(a, b))]);
  hit(go('      - run: npm run check\n', ''), '少了「npm run check」');
  hit(go('needs: [a]', 'needs: []'), '少了「needs: [a]」');
  hit(go('npm run check\n', 'npm run check || true\n'), '失敗也放行');
  hit(go('      - run: npm run check\n', '      - run: npm run check\n        continue-on-error: true\n'), '失敗也放行');
  clean(go('      - run: npm run check\n', '      - run: npm run check\n      - run: npm run more\n'));
});
test('只准加的：鎖住名單、人名、紅線壞樣本、守它們的檢查，單獨一筆拿掉也紅；加了不紅', () => {
  const L = (o) => JSON.stringify({ salt: 's', campaigns: Object.fromEntries(Object.entries(o).map(([k, t]) => [k, { titles: t.map((h) => ({ n: 4, r: 1, h })) }])) });
  const f = 'tools/check/locked.json';
  const r = judge([c(f, L({ 'z.a': ['x'], 'z.b': ['y'] }), L({ 'z.b': ['y'] }))]);
  hit(r, '拿掉了第 1 場');
  assert.ok(!r.bad.join().includes('z.a'), '訊息不寫出代號');
  hit(judge([c(f, L({ 'z.a': ['x', 'y'] }), L({ 'z.a': ['x'] }))]), '第 1 場的標題');
  hit(judge([c(f, L({ 'z.a': ['x'] }), null)]), '只准加');
  hit(judge([c('tools/check/names.json', '{"names":["甲","乙"]}', '{"names":["甲"]}')]), '1 個人名');
  hit(judge([c('tools/check/names.json', '{"names":["甲"]}', '{"names":[{"n":"甲","ship":true}]}')]), '1 個人名');
  hit(judge([c('tools/check/test/_repo.js', 'const BAD = {\n  甲: 1,\n  乙: 2,\n};', 'const BAD = {\n  甲: 1,\n};')]), '「乙」');
  hit(judge([c('tools/check/run-list.json', '{"run":{"鎖住與公開名單":"./locked.js"}}', '{"run":{}}')]), '鎖住與公開名單');
  const now = fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8');
  for (const s of ['redline', 'run', 'standards']) { assert.ok(now.includes(`node tools/check/${s}.js && `), s); hit(judge([c('package.json', now, now.replace(`node tools/check/${s}.js && `, ''))]), `${s}.js」。這一類只准加`); }
  clean(judge([c(f, L({ 'z.a': ['x'] }), L({ 'z.a': ['x', 'y'], 'z.b': ['y'] })), c('tools/check/names.json', '{"names":[{"n":"甲","ship":true}]}', '{"names":["甲","乙"]}')]));
});
test('哪些算功能：程式與資料算；測試、名單、說明、出處檔、快檢查的流程檔不算', () => {
  for (const f of ['engine/a.js', 'packs/x/campaigns/a.json', 'tools/check/publish.js', '.github/workflows/preview.yml']) assert.ok(isFunc(f), f);
  for (const f of [T, 'test/lib.js', 'docs/a.md', 'packs/x/models/sea/y/refs.json', 'tools/check/names.json', '.github/workflows/check.yml', 'package.json']) assert.ok(!isFunc(f), f);
});
test('真的 repo 裡跑：只改功能過、同一筆改預期值紅、單獨改預期值過', () => {
  tree({ 'tools/a.js': '1', 'tools/a.test.js': BASE }, (d) => {
    const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@users.noreply.github.com', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@users.noreply.github.com' };
    delete env.GITHUB_EVENT_PATH;
    const g = (...a) => execFileSync('git', a, { cwd: d, env, stdio: 'pipe' });
    g('init', '-q', '-b', 'x'); g('add', '-A'); g('commit', '-qm', 'a'); g('update-ref', 'refs/remotes/origin/main', 'HEAD');
    const run = () => spawnSync(process.execPath, [path.join(ROOT, 'tools/check/standards.js')], { cwd: d, env, encoding: 'utf8' });
    const put = (f, t) => fs.writeFileSync(path.join(d, f), t);
    put('tools/a.js', '2');
    assert.strictEqual(run().status, 0);
    put('tools/a.test.js', BASE.replace('sink(6), 40', 'sink(6), 45'));
    const r = run();
    assert.strictEqual(r.status, 1);
    assert.match(r.stderr, /tools\/a\.test\.js 第 8 行和原本不同/);
    put('tools/a.js', '1');
    assert.strictEqual(run().status, 0);
  });
});
