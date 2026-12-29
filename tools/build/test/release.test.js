'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { ready, release } = require('../release.js');
const version = require('../version.js');

const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_NAME: 'bot', GIT_COMMITTER_NAME: 'bot', GIT_AUTHOR_EMAIL: '1+b@users.noreply.github.com', GIT_COMMITTER_EMAIL: '1+b@users.noreply.github.com' };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const put = (dir, f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
function repo(fn) {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'release-'));
  try {
    const [origin, root] = [path.join(top, 'o.git'), path.join(top, 'w')];
    git(top, 'init', '-q', '--bare', '-b', 'main', origin);
    git(top, 'clone', '-q', origin, root);
    git(root, 'checkout', '-q', '-b', 'main');
    put(root, 'package.json', '{"scripts":{"check:publish":"true"}}');
    put(root, '.gitignore', 'dist\n');
    put(root, 'hub/index.html', '<div id="version">{{VERSION}}</div>');
    put(root, 'engine/core/x.js', '1');
    put(root, 'engine/VERSION', '0.1.0');
    put(root, 'engine/public.d.ts', '');
    put(root, 'packs/_fake/pack.json', '{}');
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', '開始');
    git(root, 'push', '-q', 'origin', 'main');
    git(root, 'checkout', '-q', '-b', 'pages');
    put(root, 'preview/main/index.html', '試玩頁');
    put(root, 'old.js', '舊的');
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', '網站');
    git(root, 'push', '-q', 'origin', 'pages:gh-pages');
    git(root, 'checkout', '-q', 'main');
    const v = version('HEAD', root).text;
    fn({ root, origin, good: { status: { main: { result: 'success', version: v }, full: { result: 'success', version: v } }, open: ['a.b/c/historic'], scan: () => {} } });
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
}

test('正式版：條件少一樣就不發', () => repo(({ root, good }) => {
  const has = (o, w) => assert.ok(ready(root, { ...good, ...o }).some((s) => s.includes(w)), w);
  assert.deepStrictEqual(ready(root, good), []);
  has({ open: [] }, '是空的');
  has({ status: { ...good.status, full: { ...good.status.full, result: 'failure' } } }, '每日全套檢查不是綠的');
  has({ status: { main: good.status.main } }, '每日全套檢查不是綠的');
  has({ status: { ...good.status, main: { result: 'success', version: '舊的' } } }, '主線檢查看的是別筆');
  put(root, 'x.txt', '1');
  has({}, '還沒提交');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'x');
  has({}, '不是最新主線');
  assert.throws(() => release(root, { ...good, go: true }), /不能發佈/);
}));
test('正式版：預設只看不推；真的發只加不刪、不碰試玩頁；掃描沒過就停', () => repo(({ root, origin, good }) => {
  const before = git(origin, 'rev-parse', 'gh-pages');
  const r = release(root, good);
  assert.strictEqual(r.pushed, null);
  assert.deepStrictEqual(r.files.sort(), ['engine/core/x.js', 'index.html']);
  assert.throws(() => release(root, { ...good, go: true, scan: () => { throw new Error('掃描沒過'); } }), /掃描沒過/);
  assert.strictEqual(git(origin, 'rev-parse', 'gh-pages'), before);
  assert.ok(release(root, { ...good, go: true }).pushed.changed);
  assert.deepStrictEqual(['preview/main/index.html', 'old.js'].map((f) => git(origin, 'show', `gh-pages:${f}`)), ['試玩頁', '舊的']);
  assert.match(git(origin, 'show', 'gh-pages:index.html'), /id="version">\d{4}/);
  put(root, 'hub/preview/x.html', '1');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', '蓋到試玩頁');
  git(root, 'push', '-q', 'origin', 'main');
  const v = version('HEAD', root).text;
  assert.throws(() => release(root, { ...good, status: { main: { result: 'success', version: v }, full: { result: 'success', version: v } }, go: true }), /正式版不可以有/);
}));
test('正式版：沒有任何流程會自動發', () => {
  const dir = path.resolve(__dirname, '../../../.github/workflows');
  for (const f of fs.readdirSync(dir)) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /release/, f);
});
test('大量對局：還沒有模擬，不可以假裝過了', () => {
  assert.notStrictEqual(spawnSync(process.execPath, [path.resolve(__dirname, '../balance.js')]).status, 0);
});
