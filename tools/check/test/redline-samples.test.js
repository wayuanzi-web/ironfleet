'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { BAD, repo, red } = require('./_repo.js');

for (const [name, bad] of Object.entries(BAD)) {
  test(`檔案裡有${name}會紅，而且不把內容印出來`, () => repo(({ write, commit, run }) => {
    write('b.txt', `前面\n${bad}\n`);
    commit();
    const r = run();
    red(r, /b\.txt 第 2 行/);
    assert.ok(!r.stderr.includes(bad));
  }));
  test(`前一筆加進${name}、後一筆刪掉，也會紅`, () => repo(({ write, commit, run, dir }) => {
    write('b.txt', `${bad}\n`);
    commit();
    fs.rmSync(path.join(dir, 'b.txt'));
    commit();
    red(run(), /提交 \w{7} 的 b\.txt/);
  }));
}
