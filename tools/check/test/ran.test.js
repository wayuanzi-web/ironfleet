'use strict';
// 改動前後實際跑過的測試：在暫存 repo 真的各跑一遍
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { hit, clean } = require('./_tree.js');
const ran = require('../ran.js');

const PKG = (glob) => JSON.stringify({ scripts: { check: `node a.js && node --test ${glob} && node b.js` } });
const HEAD = "const test = require('node:test');\n";
const TWO = `${HEAD}test('甲', () => {});\ntest('外層', async (t) => { await t.test('乙', () => {}); });\n`;
// 主線有 tools/a.test.js（甲、外層、乙），照 edit 改完再比
async function go(edit) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ran-test-'));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  for (const w of ['AUTHOR', 'COMMITTER']) { env[`GIT_${w}_NAME`] = 'bot'; env[`GIT_${w}_EMAIL`] = 'noreply@github.com'; }
  const git = (...a) => execFileSync('git', a, { cwd: dir, env });
  const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  try {
    git('init', '-q', '-b', 'main');
    write('package.json', PKG('"tools/**/*.test.js"')); write('tools/x.js', '1'); write('tools/a.test.js', TWO);
    git('add', '-A'); git('commit', '-qm', '底'); git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    edit(write, (f) => fs.rmSync(path.join(dir, f)));
    git('add', '-A'); git('commit', '-qm', '改');
    const r = await ran.check(dir, null);
    assert.strictEqual(git('worktree', 'list').toString().trim().split('\n').length, 1, '暫存的那一份要收掉');
    return r;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const cases = {
  '測試檔改名成不會跑的檔': [(w, rm) => { w('tools/x.js', '2'); w('tools/a-cases.js', TWO); rm('tools/a.test.js'); }, '少了「甲」', '少了「外層 > 乙」'],
  '裡面那一層改成 todo': [(w) => { w('tools/x.js', '2'); w('tools/a.test.js', TWO.replace("t.test('乙'", "t.todo('乙'")); }, '少了「外層 > 乙」'],
  '執行時才決定跳過': [(w) => { w('tools/x.js', '2'); w('tools/a.test.js', TWO.replace("test('甲', () => {", "test('甲', (t) => { t['sk' + 'ip']();")); }, '少了「甲」'],
  '包進沒人呼叫的函式': [(w) => { w('tools/x.js', '2'); w('tools/a.test.js', TWO.replace("test('甲', () => {});", "function no() { test('甲', () => {}); }")); }, '少了「甲」'],
  '縮小要跑的檔案範圍': [(w) => { w('tools/x.js', '2'); w('tools/b.test.js', `${HEAD}test('丙', () => {});`); w('package.json', PKG('"tools/b.test.js"')); }, '少了「甲」', '少了「外層」'],
  '一個都沒跑': [(w) => w('package.json', PKG('"tools/none/*.test.js"')), '一個測試都沒有跑到'],
};
for (const [name, [edit, ...words]] of Object.entries(cases)) test(`改功能同時${name}：紅`, async () => hit(await go(edit), ...words));
test('改功能同時加測試、把測試搬到別的測試檔：不紅', async () => {
  const r = await go((w, rm) => { w('tools/x.js', '2'); w('tools/sub/moved.test.js', `${TWO}test('丙', () => {});`); rm('tools/a.test.js'); });
  assert.deepStrictEqual(r, { bad: [], notes: [], say: '改動前 3 個，現在 4 個' });
});
test('單獨一筆拿掉測試：不紅，但列出來給主控', async () => {
  const r = await go((w) => w('tools/a.test.js', `${HEAD}test('甲', () => {});`));
  clean(r);
  assert.match(r.notes.join(), /外層 > 乙/);
});
test('同名的測試少一個也算；npm run check 真的有跑這一步', () => {
  hit(ran.judge(['甲', '甲'], ['甲', '乙'], ['engine/a.js']), '少了「甲」');
  const { scripts } = require('../../../package.json');
  for (const s of ['node tools/check/redline.js', 'node tools/check/run.js', 'node --test "tools/**/*.test.js"', 'node tools/check/ran.js']) assert.ok(scripts.check.split(' && ').includes(s), s);
});
