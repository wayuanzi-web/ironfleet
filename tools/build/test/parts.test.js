'use strict';
// 分成幾台機器跑：一支都不能少、不能多，壞掉一定要紅
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { tree } = require('../../check/test/_tree.js');
const parts = require('../parts.js');
const { gate } = require('../gate.js');
const { merge } = require('../merged.js');
const ROOT = path.resolve(__dirname, '../../..');
const PARTS = path.join(ROOT, 'tools/build/parts.js');
const { NODE_TEST_CONTEXT: _, GITHUB_STEP_SUMMARY: __, ...env } = process.env;

const T = (ok) => `const test = require('node:test');\ntest('甲', () => { if (!${ok}) throw new Error('故意'); });\n`;
const CHECK = 'node a.js && node --test "tools/**/*.test.js" && node tools/build/index.js --test && node b.js';
const kinds = { browser: { machines: 1, together: 1 }, node: { machines: 2, together: 2 }, models: { machines: 1, together: 1 } };
const repo = (files, fn, scripts = {}) => tree({
  'package.json': { scripts: { check: CHECK, 'check:models': 'node --test "tools/check/models/*.test.mjs" && node c.js', ...scripts } },
  'tools/build/parts.json': { kinds, seconds: {} }, 'tools/x/a.test.js': T(true), 'test/b.test.js': T(true), 'test/c.test.js': T(true), ...files,
}, fn);
const go = (d, ...a) => spawnSync(process.execPath, [PARTS, ...a], { cwd: d, env, encoding: 'utf8' });

test('分機器：真的 repo 裡，每個測試檔剛好在一份裡，和用檔名另外數的一樣多', () => {
  const all = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter((f) => /\.test\.m?js$/.test(f) && fs.existsSync(path.join(ROOT, f)));
  const got = Object.values(parts.plan(ROOT)).flatMap((p) => p.files);
  assert.ok(all.length > 100);
  assert.deepStrictEqual([...got].sort(), all.sort());
});
test('分機器：同樣的檔，哪一台算都一樣；沒登記秒數的新檔也分得到', () => {
  const list = Array.from({ length: 40 }, (_x, i) => `t${i}`);
  const s = { t3: 90, t7: 60, t9: 50 };
  const a = parts.split(list, 3, s);
  assert.deepStrictEqual(parts.split([...list].reverse(), 3, s), a);
  assert.deepStrictEqual(a.flatMap((p) => p.files).sort(), [...list].sort());
  assert.ok(Math.max(...a.map((p) => p.sum)) - Math.min(...a.map((p) => p.sum)) <= 5);
});
test('分機器：要開瀏覽器的分到瀏覽器那幾份，隔一個檔引用的也算', () => repo({
  'test/b.test.js': `require('./lib.js');\n${T(true)}`, 'test/lib.js': "require('./deep');\n", 'test/deep.js': "const { chromium } = require('playwright');\n",
}, (d) => {
  const p = parts.plan(d);
  assert.deepStrictEqual(p['browser-1'].files, ['test/b.test.js']);
  assert.deepStrictEqual([...p['node-1'].files, ...p['node-2'].files].sort(), ['test/c.test.js', 'tools/x/a.test.js']);
}));
test('分機器：看不懂的測試步驟就停，不會默默少跑', () => {
  for (const s of ['node --test tools/x', 'node --test "a/*.test.js" --test-name-pattern=甲', 'node --test']) repo({}, (d) => assert.throws(() => parts.plan(d), /不知道它會跑哪些檔/, s), { check: `${CHECK} && ${s}` });
  repo({}, (d) => assert.throws(() => parts.steps(d, 'check:nope'), /沒有 check:nope/));
});
test('分機器：不是測試的步驟照順序都跑；前面的失敗就停、結束碼不是 0', () => {
  const js = (n, code = 0) => `console.log('做了${n}'); process.exit(${code});\n`;
  repo({ 'a.js': js('a'), 'b.js': js('b') }, (d) => {
    const r = go(d, 'steps', 'check');
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /做了a[^]*做了b/);
  });
  repo({ 'a.js': js('a', 3), 'b.js': js('b') }, (d) => {
    const r = go(d, 'steps', 'check');
    assert.strictEqual(r.status, 3);
    assert.doesNotMatch(r.stdout, /做了b/);
  });
});
test('分機器：有一支沒過、整個檔壞掉、份名打錯都是紅；都過才綠', () => {
  const of = (files, name = 'node-1') => repo(files, (d) => go(d, 'run', name).status);
  const one = { 'tools/build/parts.json': { kinds: { ...kinds, node: { machines: 1, together: 2 } }, seconds: {} } };
  assert.strictEqual(of(one), 0);
  assert.strictEqual(of({ ...one, 'test/c.test.js': T(false) }), 1);
  assert.strictEqual(of({ ...one, 'test/c.test.js': `${T(true)}throw new Error('壞掉');\n` }), 1);
  assert.strictEqual(of(one, 'node-9'), 1);
});
test('分機器：分到了卻一條都沒跑到的要說；寫在共用檔裡的測試算有跑', () => repo({ 'test/b.test.js': "require('./lib.js');\n", 'test/lib.js': T(true) }, (d) => {
  const e = (file, name = '甲', ms = 1000) => ({ file: path.join(d, file), name, ms, skip: false });
  const s = parts.sum(d, ['test/b.test.js', 'test/c.test.js'], [e('test/lib.js'), e('test/c.test.js', path.join(d, 'test/c.test.js'))]);
  assert.deepStrictEqual(s.none, ['test/c.test.js']);
  assert.deepStrictEqual(parts.sum(d, ['test/c.test.js'], [e('test/c.test.js'), { ...e('test/c.test.js', '乙', 2000), skip: '沒有裝' }]), { time: [['test/c.test.js', 3]], n: 2, skip: ['乙（沒有裝）'], none: [], other: [], names: ['乙', '甲'] });
}));
test('分機器：用流程紀錄更新秒數，刪掉的檔拿掉，同一個檔取最大的', () => repo({ 'tools/build/parts.json': { kinds, seconds: { 'test/gone.test.js': 9, 'test/b.test.js': 7 } } }, (d) => {
  assert.deepStrictEqual(parts.learn(d, 'x 秒數 30 test/c.test.js\nx 秒數 20 test/c.test.js\nx 秒數 8 test/nope.test.js\n').seconds, { 'test/b.test.js': 7, 'test/c.test.js': 30 });
}));
test('門：一定要跑的那幾台略過、取消、失敗、不見了都紅', () => {
  const must = ['changes', 'tests'];
  const n = (tests, outputs = { models: 'false' }, more = {}) => gate({ changes: { result: 'success', outputs }, models: { result: 'skipped' }, ...(tests && { tests: { result: tests } }), ...more }, must);
  assert.deepStrictEqual(n('success'), []);
  for (const r of ['failure', 'cancelled', 'skipped']) assert.deepStrictEqual(n(r), [`tests：${r}`]);
  assert.deepStrictEqual(n(null), ['tests：不見了']);
  // 明明有動到模型，模型那兩個工作卻被略過
  assert.deepStrictEqual(n('success', { models: 'true' }, { models_tests: { result: 'skipped' } }), ['models：skipped', 'models_tests：skipped']);
  const run = (needs, ...a) => spawnSync(process.execPath, [path.join(ROOT, 'tools/build/gate.js'), ...a], { env: { ...env, NEEDS: JSON.stringify(needs) } }).status;
  assert.deepStrictEqual([run({ changes: { result: 'success' }, tests: { result: 'success' } }, 'tests'), run({ changes: { result: 'success' } }, 'tests'), run({ changes: { result: 'success' }, tests: { result: 'cancelled' } }, 'tests')], [0, 1, 1]);
});
test('幾台機器併的是同一筆主線：中途主線往前走，後面那台也不會拿到新的', () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'pin-'));
  const e = { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_NAME: 'bot', GIT_COMMITTER_NAME: 'bot', GIT_AUTHOR_EMAIL: '1+b@users.noreply.github.com', GIT_COMMITTER_EMAIL: '1+b@users.noreply.github.com' };
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, env: e, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    const [origin, root] = [path.join(top, 'o.git'), path.join(top, 'w')];
    git(top, 'init', '-q', '--bare', '-b', 'main', origin);
    git(top, 'clone', '-q', origin, root);
    const save = (f) => { fs.writeFileSync(path.join(root, f), '1\n'); git(root, 'add', '-A'); git(root, 'commit', '-q', '-m', f); return git(root, 'rev-parse', 'HEAD'); };
    git(root, 'checkout', '-q', '-b', 'main');
    const pin = save('a.txt');
    git(root, 'checkout', '-q', '-b', 'mine');
    const head = save('mine.txt');
    git(root, 'checkout', '-q', 'main');
    save('later.txt');
    git(root, 'push', '-q', 'origin', 'main');
    assert.strictEqual(merge(root, head, pin), pin);
    assert.deepStrictEqual(['mine.txt', 'later.txt'].map((f) => fs.existsSync(path.join(root, f))), [true, false]);
    assert.strictEqual(git(root, 'rev-parse', 'origin/main'), pin);
    assert.throws(() => merge(root, head, 'f'.repeat(40)));
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});
test('對帳：repo 裡有測試檔沒有任何一份跑到、跑了兩次、少收一份，都紅', () => {
  const one = { 'tools/build/parts.json': { kinds: { ...kinds, node: { machines: 1, together: 2 } }, seconds: {} }, 'tools/check/models/m.test.mjs': '' };
  repo(one, (d) => {
    assert.strictEqual(go(d, 'run', 'node-1').status, 0);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(d, 'out/ran/node-1.json'), 'utf8')), { files: ['test/b.test.js', 'test/c.test.js', 'tools/x/a.test.js'], tests: ['甲', '甲', '甲'] });
    const ran = (...a) => go(d, 'ran', 'out/ran', ...a);
    assert.strictEqual(ran('false').status, 0);
    // 這次要驗模型，卻沒有模型那幾份；沒說要不要，當作要
    for (const a of [['true'], []]) assert.match(ran(...a).stderr, /models\/m\.test\.mjs 沒有任何一台跑到/);
    // 放在沒有人會跑的地方
    fs.mkdirSync(path.join(d, 'packs/x'), { recursive: true });
    fs.writeFileSync(path.join(d, 'packs/x/new.test.js'), T(true));
    const r = ran('false');
    assert.strictEqual(r.status, 1);
    assert.match(r.stderr, /packs\/x\/new\.test\.js 沒有任何一台跑到/);
    fs.rmSync(path.join(d, 'packs'), { recursive: true });
    fs.copyFileSync(path.join(d, 'out/ran/node-1.json'), path.join(d, 'out/ran/again.json'));
    assert.match(ran('false').stderr, /跑了 2 次/);
    fs.rmSync(path.join(d, 'out/ran'), { recursive: true });
    fs.mkdirSync(path.join(d, 'out/ran'));
    assert.strictEqual(ran('false').status, 1);
  });
});
test('分機器：要開瀏覽器的測試跳過就紅，只有「每日全套才跑」可以；其他測試照舊只列出', () => {
  const S = (why) => `const test = require('node:test');\ntest('甲', () => {});\ntest('乙', { skip: '${why}' }, () => {});\n`;
  const run = (why, lib, name) => repo({ 'test/b.test.js': `${lib}${S(why)}`, 'node_modules/playwright/index.js': '' }, (d) => go(d, 'run', name));
  const B = "require('playwright');\n";
  const r = run('這裡開不了瀏覽器', B, 'browser-1');
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /要開瀏覽器的測試不可以跳過：\n乙（這裡開不了瀏覽器）/);
  assert.strictEqual(run('每日全套才跑', B, 'browser-1').status, 0);
  assert.strictEqual(run('這裡開不了瀏覽器', '', 'node-1').status, 0);
});
