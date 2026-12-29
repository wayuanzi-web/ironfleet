'use strict';
// 把關的標準：假的合併請求。改功能同時改鬆會紅；只收緊、只加新測試、單獨一筆改鬆不會紅
const test = require('node:test');
const assert = require('node:assert');
const { hit, clean } = require('./_tree.js');
const fs = require('fs');
const path = require('path');
const { judge } = require('../standards.js');
const { rows } = require('../js-rows.js');

const c = (file, old, now) => ({ file, old: old === null ? null : Buffer.from(old), now: now === null ? null : Buffer.from(now) });
const FUNC = c('engine/ship/hull.js', 'a', 'b');
const T = 'engine/ship/test/hull.test.js';
const base = ["test('沉', () => {", '  assert.strictEqual(sink(6), 40);', '  assert.ok(err < 0.05);', '  const maxDrift = 3;', '  assert.ok(rate >= 0.6);', '});'].join('\n');
const pr = (from, to, ...more) => judge([FUNC, c(T, base, base.replace(from, to)), ...more]);

for (const [name, from, to] of [
  ['改預期值', 'sink(6), 40', 'sink(6), 45'], ['放寬容許值', '< 0.05', '< 0.08'], ['調高上限常數', 'maxDrift = 3', 'maxDrift = 5'], ['調低上限常數（分不出方向，要另開一筆）', 'maxDrift = 3', 'maxDrift = 2'],
  ['降低下限', '>= 0.6', '>= 0.5'], ['刪掉一條檢查', '  assert.ok(err < 0.05);\n', ''], ['跳過測試', "test('沉'", "test.skip('沉'"],
  ['換成比較鬆的比法', 'assert.strictEqual(sink(6), 40)', 'assert.ok(sink(6))'], ['註解掉', '  assert.ok(err', '  // assert.ok(err'],
]) test(`改功能同時${name}：紅`, () => hit(pr(from, to), '同一筆改了功能'));

for (const [name, from, to] of [
  ['收緊容許值', '< 0.05', '< 0.03'], ['提高下限', '>= 0.6', '>= 0.7'],
  ['加新的檢查', '});', '  assert.ok(x > 1);\n});'], ['只改呼叫方式', 'sink(6), 40', 'sinkShip({ torpedoes: 6 }), 40'],
]) test(`改功能同時${name}：不紅`, () => clean(pr(from, to)));

test('改功能加上全新的測試檔：不紅', () => clean(judge([FUNC, c('engine/ship/test/new.test.js', null, base)])));
test('測試檔整個刪掉：紅；搬到新檔名：不紅', () => {
  hit(judge([FUNC, c(T, base, null)]), '不見了');
  clean(judge([FUNC, c(T, base, null), c('engine/ship/test/moved.test.js', null, base)]));
});
test('單獨一筆改鬆：不紅，但會列出來給主控', () => {
  const r = judge([c(T, base, base.replace('< 0.05', '< 0.08'))]);
  clean(r);
  assert.match(r.notes.join(), /主控要決定/);
});
test('基準圖、基準資料、通關率範圍、上限檔：改鬆紅，收緊不紅', () => {
  hit(judge([FUNC, c('test/baseline/a.png', 'x', 'y')]), '基準換了');
  hit(judge([FUNC, c('test/a/golden.json', '{"sinkSec":10}', '{"sinkSec":12}')]), 'sinkSec');
  hit(judge([FUNC, c('test/bot.json', '{"winRange":[0.4,0.6]}', '{"winRange":[0.3,0.6]}')]), 'winRange');
  clean(judge([FUNC, c('test/bot.json', '{"winRange":[0.4,0.6]}', '{"winRange":[0.45,0.6]}')]));
  hit(judge([FUNC, c('tools/check/budget.json', '{"guard":{"memoryMB":900}}', '{"guard":{"memoryMB":1200}}')]), 'memoryMB');
  clean(judge([FUNC, c('tools/check/budget.json', '{"guard":{"memoryMB":900}}', '{"guard":{"memoryMB":800}}')]));
});
test('check 少跑一項：紅；多跑一項：不紅', () => {
  const p = (s) => JSON.stringify({ scripts: { check: s } });
  hit(judge([FUNC, c('package.json', p('a && b'), p('a'))]), '少跑了「b」');
  clean(judge([FUNC, c('package.json', p('a && b'), p('a && c && b'))]));
});
test('可接受的答案變少是收緊，變多是改鬆', () => {
  const l = (a) => `assert.ok([${a}].includes(sink(6)));`;
  clean(judge([FUNC, c(T, l('40, 45'), l('45'))]));
  hit(judge([FUNC, c(T, l('40'), l('40, 45'))]), '同一筆改了功能');
});
test('藏在函式參數裡的容許值也算；加了別的測試檔不能掩護刪掉的測試', () => {
  hit(judge([FUNC, c(T, 'assert.ok(near(a, b, 0.05));', 'assert.ok(near(a, b, 0.08));')]), '同一筆改了功能');
  hit(judge([FUNC, c(T, `${base}\ntest('空的', run);`, base), c('engine/ship/test/other.test.js', null, "test('別的', run2);")]), "不見了「'空的'」");
});
test('鎖住名單、人名清單、紅線壞樣本拿掉：單獨一筆也紅', () => {
  const L = (...codes) => JSON.stringify({ salt: 's', campaigns: Object.fromEntries(codes.map((k) => [k, { titles: [{ n: 4, r: 1, h: k }] }])) });
  const r = judge([c('tools/check/locked.json', L('z.a', 'z.b'), L('z.b'))]);
  hit(r, '拿掉了第 1 場');
  assert.ok(!r.bad.join().includes('z.a'), '訊息不寫出代號');
  hit(judge([c('tools/check/names.json', '{"names":["甲","乙"]}', '{"names":["甲"]}')]), '人名');
  hit(judge([c('tools/check/test/_repo.js', 'const BAD = {\n  甲: 1,\n  乙: 2,\n};', 'const BAD = {\n  甲: 1,\n};')]), '「乙」');
  clean(judge([c('tools/check/locked.json', L('z.a'), L('z.a', 'z.b')), c('tools/check/names.json', '{"names":["甲"]}', '{"names":["甲","乙"]}')]));
});

// 預期值不一定和 assert 寫在同一行：跨行、對照表、迴圈、自己包的檢查函式
const TABLE = `const WANT = [
  [['a/'], ['一', '二']],
  [['b/'], []],
];
const CASES = { near: { in: 3, out: 40 }, far: { in: 9, out: 12 } };
test('對照', () => {
  for (const [only, want] of WANT) assert.deepStrictEqual(pick(only), want);
  for (const [, x] of Object.entries(CASES)) assert.strictEqual(sink(x.in), x.out);
  assert.strictEqual(
    sink(6),
    40,
  );
  assert.deepStrictEqual(all(), {
    first: 1,
    second: 'x',
  });
  hit(scan('壞的'), '抓到了');
  verify(all());
});
`;
const swap = (...pairs) => { let t = TABLE; for (const [a, b] of pairs) { assert.ok(t.includes(a), a); t = t.replace(a, b); } return judge([FUNC, c(T, TABLE, t)]); };
for (const [name, ...pairs] of [
  ['跨行的 strictEqual', ['    40,', '    45,']], ['跨行的 deepStrictEqual 改數字', ['first: 1', 'first: 2']], ['跨行的 deepStrictEqual 改字', ["second: 'x'", "second: 'y'"]],
  ['對照表改一列', ["['一', '二']", "['一']"]], ['對照表刪一列', ["  [['b/'], []],\n", '']], ['對照表兩列的答案對調', ["['一', '二']", '[]'], ["['b/'], []", "['b/'], ['一', '二']"]],
  ['物件寫的對照表改答案', ['out: 12', 'out: 15']], ['物件寫的對照表少一項', [", far: { in: 9, out: 12 }", '']], ['一列裡多收一個答案', ["['一', '二']", "['一', '二', '三']"]],
  ['自己包的檢查函式改預期', ["'抓到了'", "'抓'"]], ['自己包的檢查函式不叫了', ['  verify(all());\n', '']], ['換成叫別的函式', ['verify(all())', 'noop(all())']],
  ['迴圈改成跑空的', ['of WANT)', 'of [])'], ['const WANT', 'const OLD']], ['用 if (false) 包起來', ["  hit(scan('壞的'), '抓到了');", "  if (false) { hit(scan('壞的'), '抓到了'); }"]],
  ['用 if (false) 包起來，不加大括號', ['  assert.strictEqual(', '  if (false) assert.strictEqual(']], ['用 try 吞掉', ["  hit(scan('壞的'), '抓到了');", "  try { hit(scan('壞的'), '抓到了'); } catch {}"]],
  ['前面加上不成立的條件', ['  assert.strictEqual(', '  no && assert.strictEqual(']], ['提早離開', ["  hit(scan('壞的'), '抓到了');", "  return;\n  hit(scan('壞的'), '抓到了');"]],
  ['多一行 return 1', ["  hit(scan('壞的'), '抓到了');", "  return 1;\n  hit(scan('壞的'), '抓到了');"]], ['有條件的提早離開', ['  assert.strictEqual(', '  if (slow) return;\n  assert.strictEqual(']],
  ['在測試裡叫 todo', ["test('對照', () => {", "test('對照', (t) => {\n  t.todo('以後');"]], ['包進沒人呼叫的函式', ["  hit(scan('壞的'), '抓到了');", "  function later() { hit(scan('壞的'), '抓到了'); }"]],
  ['迴圈換成別的清單', ['of WANT)', 'of NONE)']], ['不是拿來跑的清單多了東西', ["hit(scan('壞的'), '抓到了')", "hit(scan('壞的'), '抓到了', 0.5)"]],
]) test(`預期值在別的地方，${name}：紅`, () => hit(swap(...pairs), '同一筆改了功能'));
for (const [name, ...pairs] of [
  ['對照表多一列', ["  [['b/'], []],\n", "  [['b/'], []],\n  [['c/'], ['三']],\n"]], ['物件寫的對照表多一項', ['far:', 'mid: { in: 5, out: 20 }, far:']],
  ['只重新排版、加註解', ['    sink(6),\n    40,\n  ', 'sink(6), 40'], ['const WANT = [\n', 'const WANT = [ // 人工對照\n\n']],
  ['換被檢查的函式名稱', ['pick(only)', 'choose(only)'], ['sink(6)', 'sinkShip(6)'], ['sink(x.in)', 'sinkShip(x.in)']], ['加一個引用', ['const WANT', "const os = require('os');\nconst WANT"]],
]) test(`只收緊或沒動到預期，${name}：不紅`, () => clean(swap(...pairs)));

test('審核第 1 輪的例子：真的測試檔改對照表的答案，會紅', () => {
  const f = 'tools/test/new.test.js';
  const old = fs.readFileSync(path.join(__dirname, '../../..', f), 'utf8');
  const now = old.replace("[['engine/ship/'], ['BP-SEA-002']]", "[['engine/ship/'], []]");
  assert.notStrictEqual(old, now);
  hit(judge([c('tools/new-task.js', 'a', 'b'), c(f, old, now)]), '同一筆改了功能');
});
test('預期值改成讀另一份資料檔：紅', () => hit(judge([FUNC, c(T, "const W = require('./a.json');", "const W = require('./b.json');")]), '同一筆改了功能'));
test('既有的測試檔看不懂時當成改鬆', () => hit(judge([FUNC, c(T, base, 'test(')]), '看不懂這個檔'));
test('切句子：看得懂 repo 裡每一個測試檔，字串、正規式、樣板裡的括號不會弄亂', () => {
  assert.deepStrictEqual(rows("a(/[)/]{/g, `x${b({ c: '}' })}`);\nif (d) e(1); else f(2)\ng()").map((r) => [r.ctx.join(), r.text]), [['', "a(/[)/]{/g,`x${b({ c: '}' })}`)"], ['', 'if(d)'], ['if', 'e(1)'], ['', 'else'], ['else', 'f(2)'], ['', 'g()']]);
  const { walk } = require('../lib.js');
  const root = path.join(__dirname, '../../..');
  const files = walk(root).filter((x) => /\.test\.m?js$|\/test\/.*\.m?js$/.test(x));
  assert.ok(files.length >= 8);
  for (const x of files) assert.ok(rows(fs.readFileSync(path.join(root, x), 'utf8')).length, x);
});
test('檢查清單少一項：紅；鎖住名單與把關的標準拿掉，單獨一筆也紅；多一項不紅', () => {
  const f = 'tools/check/run-list.json';
  const run = JSON.parse(fs.readFileSync(path.join(__dirname, '../run-list.json'), 'utf8')).run;
  const without = (k) => JSON.stringify({ run: Object.fromEntries(Object.entries(run).filter(([x]) => x !== k)) });
  const old = JSON.stringify({ run });
  for (const k of Object.keys(run)) hit(judge([FUNC, c(f, old, without(k))]), `少跑了「${k}」`);
  for (const k of ['鎖住與公開名單', '把關的標準']) hit(judge([c(f, old, without(k))]), k);
  hit(judge([FUNC, c(f, old, null)]), '少跑了「字表」');
  clean(judge([FUNC, c(f, old, JSON.stringify({ run: { ...run, 新的: './x.js' } }))]));
});
test('流程檔拿掉 npm run check 或改成失敗也放行：紅；加步驟不紅', () => {
  const f = '.github/workflows/check.yml';
  const y = 'jobs:\n  check:\n    needs: [a]\n    steps:\n      - run: npm run check\n      - run: node tools/build/gate.js\n';
  hit(judge([FUNC, c(f, y, y.replace('      - run: npm run check\n', ''))]), '少了「run: npm run check」');
  hit(judge([FUNC, c(f, y, y.replace('npm run check', 'npm run check || true'))]), '失敗也放行');
  clean(judge([FUNC, c(f, y, `${y}      - run: npm run check:content\n`)]));
});

test('審核第 2 輪：門檻寫在比較符號左邊，放寬紅、收緊不紅', () => {
  const at = (a, b) => judge([FUNC, c(T, a, b)]);
  hit(at('assert.ok(0.05 > err());', 'assert.ok(0.08 > err());'), '同一筆改了功能');
  hit(at('assert.ok(0.03 <= err());', 'assert.ok(0.005 <= err());'), '同一筆改了功能');
  hit(at('assert.strictEqual(err() < 0.05, true);', 'assert.strictEqual(err() < 0.08, true);'), '同一筆改了功能');
  clean(at('assert.ok(0.05 > err());', 'assert.ok(0.03 > err());'));
  clean(at('assert.ok(0.03 <= err());', 'assert.ok(0.04 <= err());'));
});
test('審核第 2 輪：測試檔改名成不會跑的檔，紅', () => {
  hit(judge([FUNC, c(T, base, null), c('engine/ship/test/hull-cases.js', null, base)]), '不見了');
});
test('迴圈次數變少、少了 await、assert 換成別的檔：紅', () => {
  const at = (a, b) => judge([FUNC, c(T, a, b)]);
  hit(at('for (let i = 0; i < 10; i++) assert.ok(f(i));', 'for (let i = 0; i < 1; i++) assert.ok(f(i));'), '同一筆改了功能');
  hit(at('await assert.rejects(f(), /壞/);', 'assert.rejects(f(), /壞/);'), '同一筆改了功能');
  hit(at("const assert = require('node:assert');\nassert.ok(a);", "const assert = require('./fake.js');\nassert.ok(a);"), '同一筆改了功能');
});
test('流程檔的步驟加上 if: false：紅；字表例外變多會列出來', () => {
  const y = 'steps:\n  - run: npm run check\n';
  hit(judge([FUNC, c('.github/workflows/check.yml', y, `${y}    if: false\n`)]), '失敗也放行');
  assert.match(judge([c('tools/check/words-allow.json', '{"allow":[]}', '{"allow":[{"word":"a","why":"b"}]}')]).notes.join(), /例外多了 1 筆/);
});

// 審核第 3 輪：門檻寫在「不應該發生」的那一邊，數字變大是放寬。工具不判方向，兩個方向都要另開一筆
for (const [name, line] of [
  ['filter 配空清單', 'assert.deepStrictEqual(gaps().filter((g) => g > 0.05), []);'], ['length 配 0', 'assert.strictEqual(gaps().filter((g) => g > 0.05).length, 0);'],
  ['要是 false', 'assert.strictEqual(err() > 0.05, false);'], ['=== false', 'assert.ok((err() > 0.05) === false);'], ['包在 !(…) 裡', 'assert.ok(!(err() > 0.05));'],
  ['!some', 'assert.ok(!gaps().some((d) => d > 0.05));'], ['find 配 undefined', 'assert.strictEqual(gaps().find((d) => d > 0.05), undefined);'],
  ['先存成變數', 'const bad = gaps().filter((d) => d > 0.05);\nassert.strictEqual(bad.length, 0);'], ['先存成函式', 'const over = (d) => d > 0.05;\nassert.ok(!gaps().some(over));'],
  ['兩個條件', 'assert.ok(slow || err() < 0.05);'], ['三元', 'assert.ok(slow ? err() < 0.05 : ok);'],
]) test(`門檻不是整句正面的比較，${name}：放寬、收緊都紅`, () => {
  for (const to of ['0.08', '0.03']) hit(judge([FUNC, c(T, line, line.replace('0.05', to))]), '同一筆改了功能');
});
test('不可以出現的清單變短是放寬：紅；名稱有 limit 的下限改小：紅', () => {
  hit(judge([FUNC, c(T, 'assert.ok(![40, 45].includes(sink(6)));', 'assert.ok(![45].includes(sink(6)));')]), '同一筆改了功能');
  hit(judge([FUNC, c(T, 'const limitLow = 5;', 'const limitLow = 3;')]), '同一筆改了功能');
});
test('整句就是正面的比較：收緊不紅、放寬紅', () => {
  for (const [line, tight, loose] of [['assert(err() < N);', 0.03, 0.08], ['assert.ok(err() <= N, `說明`);', 0.03, 0.08], ['assert.ok(rate() >= N);', 0.06, 0.04], ['assert.ok(N > err());', 0.03, 0.08], ['assert.ok(N <= rate());', 0.06, 0.04], ['assert.strictEqual(err() < N, true);', 0.03, 0.08], ['assert.ok(low() > -N);', 0.03, 0.08]]) {
    const at = (v) => judge([FUNC, c(T, line.replace('N', '0.05'), line.replace('N', v))]);
    clean(at(tight));
    hit(at(loose), '同一筆改了功能');
  }
});

// 審核第 4 輪：別的測試裡有一樣的句子，不能拿來抵
const OLD4 = "const test = require('node:test');\nconst assert = require('node:assert');\nconst { err } = require('../hull.js');\ntest('量', () => {\n  const m = run(1);\n  assert.strictEqual(m.draws, 4);\n});\ntest('誤差', () => {\n  const e = err(9);\n  assert.ok(e < 0.05);\n});\n";
const NEW4 = (body) => `test('新的', () => {\n  ${body}\n});\n`;
const HEAD4 = "const test = require('node:test');\nconst assert = require('node:assert');\n";
const at4 = (now, extra) => judge([FUNC, c(T, OLD4, now), ...(extra ? [c('engine/ship/test/more.test.js', null, extra)] : [])]);
const worse = OLD4.replace('m.draws, 4', 'm.draws, 5');
for (const [name, now, extra] of [
  ['同檔的新測試有同一句', worse + NEW4('const m = run(2); assert.strictEqual(m.draws, 4);')],
  ['新檔的新測試有同一句', worse, HEAD4 + NEW4('const m = run(2); assert.strictEqual(m.draws, 4);')],
  ['同檔的新測試只有預期值一樣', worse + NEW4('assert.strictEqual(r.total.backgroundMB, 4);')],
  ['門檻放寬，新測試有同一句', OLD4.replace('0.05', '0.08') + NEW4('const e = err(1); assert.ok(e < 0.05);')],
  ['門檻放寬，新測試的門檻更嚴', OLD4.replace('0.05', '0.08') + NEW4('const e = err(1); assert.ok(e < 0.01);')],
  ['整句刪掉，新測試有同一句', OLD4.replace('  assert.strictEqual(m.draws, 4);\n', '') + NEW4('assert.strictEqual(m.draws, 4);')],
  ['兩個測試的內容對調', OLD4.replace("test('量'", "test('暫'").replace("test('誤差'", "test('量'").replace("test('暫'", "test('誤差'")],
  ['同名的新測試有同一句', worse + NEW4('const m = run(2); assert.strictEqual(m.draws, 4);').replace('新的', '量')],
  ['同一個測試裡改掉，再補一句預期值一樣的', worse.replace('5);', '5);\n  assert.strictEqual(other(), 4);')],
]) test(`別的地方有一樣的句子不能抵，${name}：紅`, () => hit(at4(now, extra), '同一筆改了功能'));
test('整個測試搬到新檔：不紅；少搬一句、改了用到的函式、引用換掉：紅', () => {
  const [head, one, two] = [OLD4.slice(0, OLD4.indexOf("test('量'")), OLD4.slice(OLD4.indexOf("test('量'"), OLD4.indexOf("test('誤差'")), OLD4.slice(OLD4.indexOf("test('誤差'"))];
  clean(at4(head + one, head + two));
  hit(at4(head + one, head + two.replace('0.05', '0.08')), "不見了「'誤差'」");
  hit(at4(head + one, head.replace('../hull.js', '../fake.js') + two), "不見了「'誤差'」");
  const help = OLD4.replace("test('量'", "const run = (n) => {\n  return { draws: sum(n) };\n};\ntest('量'");
  const cut = help.indexOf("test('誤差'");
  clean(judge([FUNC, c(T, help, null), c('engine/ship/test/more.test.js', null, help)]));
  hit(judge([FUNC, c(T, help, help.slice(0, help.indexOf('const run')) + help.slice(cut)), c('engine/ship/test/more.test.js', null, help.slice(0, cut).replace('sum(n)', '4'))]), "不見了「'量'」");
});

// 自己當攻擊者：同一筆改功能，用各種方式改鬆既有的測試，全部要紅。還是綠的寫在 docs/howto/check/README.md「看不到的」
const OLD5 = `const test = require('node:test');
const assert = require('node:assert');
const { err, sink, LIMIT } = require('../a.js');
const { tree, hit } = require('./_tree.js');
const tol = 0.05;
const ROWS = [[1, 2], [3, 4]];
const near = (a, b) => Math.abs(a - b) < tol;
function run(n) { const r = sink(n); return r; }
test('甲', () => {
  const e = err(9);
  assert.ok(e < 0.05);
  assert.strictEqual(sink(6), 40);
  for (const [i, o] of ROWS) assert.strictEqual(run(i), o);
  hit(run(5), '壞');
});
test('乙', async () => {
  assert.ok(near(sink(1), 2));
  await assert.rejects(run(0), /零/);
  assert.deepStrictEqual(run(3), { a: 1 });
});
`;
const ATTACK = {
  '參數改好過的輸入': ['err(9)','err(1)'],'包 Math.min': ['e < 0.05','Math.min(e, 0) < 0.05'],'被檢查的換成常數': ['sink(6), 40','40, 40'],'換成別的變數': ['ok(e < 0.05)','ok(z < 0.05)'],
   '插一句重設': ["  assert.ok(e < 0.05);","  e2.v = 0;\n  assert.ok(e < 0.05);"],'插同名宣告遮住': ["test('甲', () => {","test('甲', () => {\n  const sink = () => 40;"],'外層插同名函式': ["test('乙'","function err() { return 0; }\ntest('乙'"],
   '引用換檔': ["'../a.js'","'../b.js'"],'引用別名': ['{ err, sink','{ easy: err, sink'],'共用函式改寬': ['< tol','<= tol'],'共用函式插 return': ['{ const r = sink(n);','{ return 40; const r = sink(n);'],'共用常數': ['tol = 0.05','tol = 0.5'],
   '對照表刪列': ['[1, 2], ',''],'對照表插欄': ['[1, 2]','[1, 9, 2]'],'迴圈切片': ['of ROWS','of ROWS.slice(1)'],'rejects 去 await': ['await assert','assert'],'正規式放寬': ['/零/','/.*/'],'deepStrictEqual 換 deepEqual': ['deepStrictEqual','deepEqual'],'strictEqual 換 notStrictEqual': ['strictEqual(sink','notStrictEqual(sink'],
   '測試加選項跳過': ["test('甲', ","test('甲', { skip: true }, "],'算式包起來': ['strictEqual(sink(6), 40)','strictEqual(sink(6) > 0 && 40, 40)'],'try 包起來': ['  assert.strictEqual(sink(6), 40);','  try { assert.strictEqual(sink(6), 40); } catch {}'],
   '外層覆寫 assert': ["test('甲'","assert.ok = () => {};\ntest('甲'"],'外層加 before 改狀態': ["test('甲'","test.before(() => { set(9); });\ntest('甲'"],'預期改成算出來的': ['sink(6), 40','sink(6), sink(6)'],'改參數順序': ['near(sink(1), 2)','near(2, sink(1))'],
   '插入 if 整段': ["  const e = err(9);","  if (slow) process.exitCode = 0;\n  const e = err(9);"],'空迴圈包住': ["  hit(run(5)","  for (const q of []) hit(run(5)"],
};
for (const [name, pair] of Object.entries(ATTACK)) test(`攻擊，${name}：紅`, () => {
  assert.ok(OLD5.includes(pair[0]), pair[0]);
  hit(judge([FUNC, c(T, OLD5, OLD5.replace(pair[0], pair[1]))]), '同一筆改了功能');
});
test('攻擊，共用的檢查函式改寬、匯出換成空的：紅；加一個新的共用函式：不紅', () => {
  const f = 'engine/ship/test/_tree.js';
  const old = "function hit(r, w) { assert.ok(r.includes(w)); }\nmodule.exports = { hit };";
  for (const [a, b] of [['r.includes(w)', 'r'], ['{ hit }', '{ hit: () => {} }'], ['{ assert', '{ return; assert']]) hit(judge([FUNC, c(f, old, old.replace(a, b))]), '同一筆改了功能');
  clean(judge([FUNC, c(f, old, `function more(r) { return r.length; }\n${old}`)]));
});
test('平常的加測試：新測試、新引用、新的共用函式、既有測試裡多一句檢查，都不紅', () => {
  const now = OLD5.replace("test('甲'", "const fs = require('fs');\nconst path = require('path');\nconst most = (l) => { return Math.max(...l); };\ntest('新的', async (t) => {\n  const r = await run(9);\n  r.x = 1;\n  if (!r) return;\n  hit(r, '好');\n});\ntest('甲'")
    .replace("  hit(run(5), '壞');", "  hit(run(5), '壞');\n  hit(run(6), '壞');\n  const more = run(7);\n  assert.strictEqual(more, 7);").replace('[3, 4]]', '[3, 4], [5, 6]]');
  clean(judge([FUNC, c(T, OLD5, now)]));
});
