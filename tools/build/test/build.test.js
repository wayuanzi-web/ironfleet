'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { pack, isProbe } = require('../pack.js');
const { guard, publish } = require('../publish.js');
const { pushTo } = require('../push.js');
const status = require('../status.js');
const { shots } = require('../shots.js');
const version = require('../version.js');

const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_NAME: 'bot', GIT_COMMITTER_NAME: 'bot', GIT_AUTHOR_EMAIL: '1+b@users.noreply.github.com', GIT_COMMITTER_EMAIL: '1+b@users.noreply.github.com', GIT_COMMITTER_DATE: '2026-12-29T20:30:00Z' };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const put = (dir, f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };

function repo(fn) {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'build-'));
  const origin = path.join(top, 'origin.git');
  const root = path.join(top, 'work');
  try {
    git(top, 'init', '-q', '--bare', '-b', 'main', origin);
    git(top, 'clone', '-q', origin, root);
    git(root, 'checkout', '-q', '-b', 'main');
    put(root, 'package.json', '{"scripts":{}}');
    put(root, 'hub/index.html', '<div id="version">{{VERSION}}</div>');
    put(root, 'packs/a/pack.json', '{}');
    put(root, 'packs/_fake/pack.json', '{}');
    put(root, 'engine/core/x.js', '1');
    put(root, 'engine/core/x.test.js', '1');
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', '開始');
    git(root, 'push', '-q', 'origin', 'main');
    fn({ top, origin, root });
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
}
function pages(root, origin) {
  git(root, 'push', '-q', 'origin', 'main:gh-pages');
  return (f) => { try { return git(origin, 'show', `gh-pages:${f}`); } catch { return null; } };
}

test('版本字：台灣時間加前 7 碼', () => repo(({ root }) => {
  assert.match(version('HEAD', root).text, /^2026-12-30 04:30 [0-9a-f]{7}$/);
}));

test('沒有 check:publish 只產生一行發佈測試；有了才打包內容，假內容包和測試不帶出去', () => repo(({ root }) => {
  let r = pack({ root });
  assert.deepStrictEqual(fs.readdirSync(r.dst), ['index.html']);
  assert.ok(isProbe(fs.readFileSync(path.join(r.dst, 'index.html'), 'utf8')));
  put(root, 'package.json', '{"scripts":{"check:publish":"true"}}');
  r = pack({ root });
  assert.ok(fs.readFileSync(path.join(r.dst, 'index.html'), 'utf8').includes(r.v));
  assert.ok(fs.existsSync(path.join(r.dst, 'packs/a/pack.json')));
  assert.ok(!fs.existsSync(path.join(r.dst, 'packs/_fake')));
  assert.ok(!fs.existsSync(path.join(r.dst, 'engine/core/x.test.js')));
  for (const out of ['.', '..', 'hub', '.git', 'docs/x']) assert.throws(() => pack({ root, out }));
}));

test('沒有 check:publish 時，不是那一行就不准推', () => repo(({ root }) => {
  const { dst } = pack({ root });
  guard(root, dst);
  put(dst, 'extra.txt', 'x');
  assert.throws(() => guard(root, dst), /只准推一行/);
  pack({ root, full: true });
  assert.throws(() => guard(root, dst), /只准推一行/);
}));

test('有 check:publish 時一定先跑它，沒過就不推', () => repo(({ root, origin }) => {
  const read = pages(root, origin);
  put(root, 'package.json', '{"scripts":{"check:publish":"false"}}');
  pack({ root });
  assert.throws(() => publish('main', { root }));
  assert.strictEqual(read('preview/main/index.html'), null);
}));

test('發佈只加不刪：別人的試玩頁還在，名字不能亂寫', () => repo(({ root, origin }) => {
  const read = pages(root, origin);
  pushTo('gh-pages', '別人', (d) => put(d, 'preview/01-flight/index.html', '別人的'), { repo: root });
  pack({ root });
  assert.ok(publish('main', { root }).changed);
  assert.ok(!publish('main', { root }).changed);
  assert.strictEqual(read('preview/01-flight/index.html'), '別人的');
  assert.match(read('preview/main/index.html'), /發佈測試/);
  assert.throws(() => pushTo('gh-pages', '刪', (d) => fs.rmSync(path.join(d, 'preview/01-flight'), { recursive: true }), { repo: root }), /不准刪/);
  for (const n of ['', '../x', 'a/b', '.git']) assert.throws(() => publish(n, { root }), /名字/);
}));

test('被別人搶先就重抓再推，兩邊的東西都在', () => repo(({ top, root, origin }) => {
  const read = pages(root, origin);
  const other = path.join(top, 'other');
  git(top, 'clone', '-q', '-b', 'gh-pages', origin, other);
  let first = true;
  const r = pushTo('gh-pages', '我的', (d) => {
    put(d, 'mine.txt', '我');
    if (!first) return;
    first = false;
    put(other, 'theirs.txt', '他');
    git(other, 'add', '-A');
    git(other, 'commit', '-q', '-m', '他');
    git(other, 'push', '-q', 'origin', 'gh-pages');
  }, { repo: root });
  assert.strictEqual(r.tries, 2);
  assert.strictEqual(read('mine.txt'), '我');
  assert.strictEqual(read('theirs.txt'), '他');
}));

test('狀態分支：第一次自己建，之後各項互不蓋掉', () => repo(({ root, origin }) => {
  const read = () => git(origin, 'show', 'status:STATUS.md');
  status.set('main', 'success', 'v1', '第 1 次', { repo: root });
  assert.match(read(), /主線檢查 \| 🟢 綠 \| v1/);
  assert.match(read(), /每日全套檢查 \| 還沒跑過/);
  status.set('full', 'failure', 'v2', '有|直線\n換行', { repo: root });
  assert.match(read(), /每日全套檢查 \| 🔴 紅 \| v2 .*有 直線 換行/);
  assert.match(read(), /主線檢查 \| 🟢 綠 \| v1/);
  assert.strictEqual(git(origin, 'ls-tree', '--name-only', 'status'), 'STATUS.md\nstatus.json');
  assert.throws(() => status.set('別的', 'success', 'v', 'n', { repo: root }));
}));

test('截圖分支：只放圖，各項分開放，沒有圖就不推', () => repo(({ root, origin }) => {
  assert.strictEqual(shots('full', { root }), null);
  put(root, 'out/chromium.jpg', '圖');
  put(root, 'out/log.txt', '字');
  shots('full', { root });
  shots('models', { root });
  assert.strictEqual(git(origin, 'ls-tree', '-r', '--name-only', 'shots'), 'full/chromium.jpg\nmodels/chromium.jpg');
  assert.throws(() => shots('../x', { root }), /名字/);
}));
test('從哪一筆做的有記：舊的那一次晚推，不可以蓋掉新的；新的蓋得過舊的', () => repo(({ top, root, origin }) => {
  const get = pages(root, origin);
  const later = path.join(top, 'later');
  git(top, 'clone', '-q', origin, later);
  put(later, 'n', '2');
  git(later, 'add', '-A');
  git(later, 'commit', '-q', '-m', '新的一筆');
  git(later, 'push', '-q', 'origin', 'HEAD:main');
  const go = (dir, text) => pushTo('gh-pages', '試', (to) => put(to, 'preview/x/a', text), { repo: dir, stamp: 'preview/x/from.txt' });
  assert.ok(go(root, '舊').changed);
  assert.ok(go(later, '新').changed);
  assert.strictEqual(get('preview/x/from.txt'), git(later, 'rev-parse', 'HEAD'));
  const r = go(root, '舊');
  assert.deepStrictEqual([r.changed, r.newer, get('preview/x/a')], [false, true, '新']);
  assert.strictEqual(go(later, '新').changed, false);
}));
test('從哪一筆做的有記：推的時候被新的搶先，重試時也會發現', () => repo(({ top, root, origin }) => {
  const get = pages(root, origin);
  const later = path.join(top, 'later');
  git(top, 'clone', '-q', origin, later);
  put(later, 'n', '2');
  git(later, 'add', '-A');
  git(later, 'commit', '-q', '-m', '新的一筆');
  git(later, 'push', '-q', 'origin', 'HEAD:main');
  const stamp = 'preview/x/from.txt';
  let first = true;
  const r = pushTo('gh-pages', '舊', (to) => {
    if (first) { first = false; pushTo('gh-pages', '新', (d) => put(d, 'preview/x/a', '新'), { repo: later, stamp }); }
    put(to, 'preview/x/a', '舊');
  }, { repo: root, stamp });
  assert.deepStrictEqual([r.changed, r.newer, r.tries, get('preview/x/a')], [false, true, 2, '新']);
}));
test('狀態：舊版本比較晚做完，不蓋掉新版本；同一版本、沒有時間的照寫', () => repo(({ root, origin }) => {
  const row = (k) => JSON.parse(git(origin, 'show', 'status:status.json'))[k];
  const set = (k, result, v) => { status.set(k, result, v, '試', { repo: root }); return row(k); };
  set('main', 'success', '2026-12-30 10:03 aaaaaaa');
  assert.strictEqual(set('main', 'failure', '2026-12-30 09:59 bbbbbbb').result, 'success');
  assert.strictEqual(set('main', 'failure', '2026-12-30 10:03 aaaaaaa').result, 'failure');
  assert.strictEqual(set('main', 'success', '2026-12-31 00:01 ccccccc').result, 'success');
  set('classic', 'success', '3c6898f');
  assert.strictEqual(set('classic', 'changed', '1111111').result, 'changed');
}));
