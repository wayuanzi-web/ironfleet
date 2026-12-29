'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { BAD, GOOD, url, repo, red, green } = require('./_repo.js');

test('乾淨的分支會過', () => repo(({ write, commit, run }) => {
  write('ok.txt', GOOD);
  commit();
  green(run());
}));

test('提交訊息、作者信箱、檔名', () => {
  repo(({ commit, run }) => { commit(`標題\n\n${url}`); red(run(), /的訊息/); });
  repo(({ commit, run }) => { commit('x', { GIT_AUTHOR_EMAIL: BAD.個人信箱 }); red(run(), /作者信箱/); });
  repo(({ write, commit, run }) => {
    write(`${BAD.對話代號}.txt`, 'x');
    commit();
    const r = run();
    red(r, /檔名/);
    assert.ok(!r.stderr.includes(BAD.對話代號));
  });
});

test('二進位檔裡的對話網址，一般寫法和 UTF-16 都會紅', () => {
  repo(({ write, commit, run }) => {
    write('m.bin', Buffer.concat([Buffer.from([0, 1, 2, 255]), Buffer.from(url), Buffer.from([0])]));
    commit();
    red(run(), /m\.bin（二進位）/);
  });
  repo(({ write, commit, run }) => { write('u.bin', Buffer.from(url, 'utf16le')); commit(); red(run(), /u\.bin/); });
});

test('二進位檔的亂碼不會誤判成信箱或號碼', () => repo(({ write, commit, run }) => {
  write('m.bin', Buffer.concat([Buffer.from([0, 200]), Buffer.from(`${BAD.個人信箱} ${BAD.手機號碼沒有橫線}`)]));
  commit();
  green(run());
}));

test('合併進來的旁支，中間那一筆也看得到', () => repo(({ git, write, commit, run, dir }) => {
  git('checkout', '-q', '-b', 'side');
  write('s.txt', url);
  commit();
  fs.rmSync(path.join(dir, 's.txt'));
  commit();
  git('checkout', '-q', 'main');
  write('c.txt', 'c');
  commit();
  git('merge', '-q', '--no-ff', '-m', '合併', 'side');
  red(run(), /s\.txt/);
}));

test('合併請求的標題與內文', () => repo(({ commit, run, base }) => {
  const head = commit();
  const pr = (title, body) => ({ pull_request: { title, body, base: { sha: base }, head: { sha: head } } });
  green(run(pr('0-7：標題', '內文')));
  red(run(pr(url, '內文')), /標題/);
  red(run(pr('標題', url)), /內文/);
}));

test('推到主線時看那一段；沒有前一筆可比就看整段歷史', () => repo(({ git, write, commit, run, base, dir }) => {
  write('b.txt', url);
  commit();
  fs.rmSync(path.join(dir, 'b.txt'));
  const after = commit();
  const clean = commit();
  git('update-ref', 'refs/remotes/origin/main', clean);
  red(run({ before: base, after }), /b\.txt/);
  green(run({ before: after, after: clean }));
  red(run({ before: '0'.repeat(40), after: clean }), /b\.txt/);
  red(run({ schedule: 'x' }), /b\.txt/);
  green(run());
  red(run(null, '--history'), /b\.txt/);
}));
