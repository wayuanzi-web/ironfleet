// 兩個測試檔共用：紅線掃描的壞樣本與暫存 repo。樣本在執行時才拼起來，這個檔本身不含會被掃到的字；全部在暫存資料夾做，不會推上去。
'use strict';
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const TOOL = path.join(__dirname, '..', 'redline.js');
const MAIL = '1+bot@users.noreply.github.com';
const url = ['https://claude', '.ai/code/', 'abcdef123456'].join('');
const BAD = {
  對話網址: url,
  對話代號: ['session', 'A1b2C3d4E5f6G7h8I9'].join('_'),
  對話連結註記: ['Claude', 'Session: x'].join('-'),
  token: ['ghp', 'a'.repeat(30)].join('_'),
  含斜線的家目錄: ['', 'home', 'claude', 'x'].join('/'),
  沒有斜線結尾的家目錄: ['', 'home', 'claude'].join('/'),
  別的使用者的家目錄: ['', 'home', 'somebody'].join('/'),
  蘋果電腦的家目錄: ['', 'Users', 'somebody'].join('/'),
  視窗電腦的家目錄: ['C:', 'Users', 'somebody'].join('\\'),
  管理者家目錄底下: ['', 'root', 'work'].join('/'),
  個人信箱: ['someone', 'example.org'].join('@'),
  手機號碼: ['0912', '345', '678'].join('-'),
  手機號碼沒有橫線: ['0912', '345', '678'].join(''),
  手機號碼國碼: ['+886', '912', '345', '678'].join(' '),
};
const GOOD = [
  '/mnt/project-files/手冊1', 'packs/home/x', 'a/root/b', 'https://claude.ai/code', 'v0.9123456789',
  '長 0912 公尺', '1234567890123', 'noreply@anthropic.com', MAIL, 'three@0.160.0',
].join('\n');

function repo(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-'));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  delete env.GITHUB_EVENT_PATH;
  for (const w of ['AUTHOR', 'COMMITTER']) { env[`GIT_${w}_NAME`] = 'bot'; env[`GIT_${w}_EMAIL`] = MAIL; }
  const git = (...a) => execFileSync('git', a, { cwd: dir, env, encoding: 'utf8' }).trim();
  const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  const commit = (msg = '一般提交', extra = {}) => {
    git('add', '-A');
    execFileSync('git', ['commit', '-q', '--allow-empty', '-m', msg], { cwd: dir, env: { ...env, ...extra } });
    return git('rev-parse', 'HEAD');
  };
  const run = (event, ...args) => {
    const e = { ...env };
    if (event) {
      e.GITHUB_EVENT_PATH = path.join(dir, '.git', 'event.json');
      fs.writeFileSync(e.GITHUB_EVENT_PATH, JSON.stringify(event));
    }
    return spawnSync(process.execPath, [TOOL, ...args], { cwd: dir, env: e, encoding: 'utf8' });
  };
  try {
    git('init', '-q', '-b', 'main');
    write('a.txt', '開始\n');
    const base = commit();
    git('update-ref', 'refs/remotes/origin/main', base);
    fn({ git, write, commit, run, base, dir });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const red = (r, word) => {
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  if (word) assert.match(r.stderr, word);
};
const green = (r) => assert.strictEqual(r.status, 0, r.stdout + r.stderr);

module.exports = { BAD, GOOD, url, repo, red, green };
