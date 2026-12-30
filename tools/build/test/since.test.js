'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { since } = require('../since.js');
const { BOT } = require('../push.js');

test('從上一次跑綠的比起：不和自己比、不認別條線的、最近的優先、都沒有就留空', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'since-'));
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  const commit = (m) => { git(...BOT, 'commit', '-q', '--allow-empty', '-m', m); return git('rev-parse', 'HEAD'); };
  try {
    git('init', '-q', '-b', 'main');
    const [a, b, c] = ['a', 'b', 'c'].map(commit);
    git('checkout', '-q', '-b', 'side', a);
    const other = commit('other');
    assert.strictEqual(since(root, c, [b, a]), b);
    assert.strictEqual(since(root, c, [a]), a, '中間略過的 b 也要一起查');
    assert.strictEqual(since(root, c, [c, b, a]), b, '重跑同一筆');
    assert.strictEqual(since(root, b, [c, a]), a, '比這一筆新的不算');
    assert.strictEqual(since(root, c, [other, '0'.repeat(40), a]), a);
    assert.strictEqual(since(root, c, [other]), '');
    assert.strictEqual(since(root, c, []), '');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
