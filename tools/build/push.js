// 往一條共用分支加東西：抓最新 → 改 → 提交 → 推；被別人搶先就重抓再試，最多 5 次。不強制推送，不准刪檔。
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const BOT = ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com'];

function pushTo(branch, message, change, { repo = process.cwd(), tries = 5, create = false } = {}) {
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const exists = git(repo, 'ls-remote', '--heads', 'origin', `refs/heads/${branch}`) !== '';
  if (!exists && !create) throw new Error(`遠端沒有 ${branch} 分支`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'push-'));
  const dir = path.join(tmp, 'w');
  try {
    if (!exists) {
      git(repo, 'worktree', 'add', '-q', '--orphan', '-b', `tmp-${path.basename(tmp)}`, dir);
    } else {
      git(repo, 'fetch', '-q', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`);
      git(repo, 'worktree', 'add', '-q', '--detach', dir, `origin/${branch}`);
    }
    for (let n = 1; ; n++) {
      change(dir);
      git(dir, 'add', '-A');
      if (exists && git(dir, 'diff', '--cached', '--name-only') === '') return { sha: git(dir, 'rev-parse', 'HEAD'), changed: false, tries: n };
      if (exists && git(dir, 'diff', '--cached', '--no-renames', '--diff-filter=D', '--name-only')) throw new Error(`不准刪 ${branch} 上的檔`);
      git(dir, ...BOT, 'commit', '-q', '-m', message);
      try {
        git(dir, 'push', '-q', 'origin', `HEAD:refs/heads/${branch}`);
        return { sha: git(dir, 'rev-parse', 'HEAD'), changed: true, tries: n };
      } catch (e) {
        if (n >= tries || !exists) throw new Error(`推 ${branch} 試了 ${n} 次都不行：${String(e.stderr || e.message).slice(0, 400)}`);
        git(repo, 'fetch', '-q', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`);
        git(dir, 'reset', '-q', '--hard', `origin/${branch}`);
      }
    }
  } finally {
    try { git(repo, 'worktree', 'remove', '--force', dir); } catch { /* 沒建起來 */ }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
module.exports = { pushTo, BOT };
