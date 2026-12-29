// 接點前後是和「分支分出去的那一點」比：落後主線不誤報；解凍、搬動凍結的接點照樣擋，併進主線後的樣子也擋得到
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const B = require('../lib/build.js');
const { audit } = require('../lib/audit.js');
const { make } = require('../../../new-scene.js');
const { need } = require('./_island.js');

const ID = 'example-1944';
const ANCHORS = `packs/pacific/terrain/${ID}/anchors.json`;
function repo(t, { frozen }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-base-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@users.noreply.github.com', '-c', 'commit.gpgsign=false', ...a], { cwd: root, stdio: 'pipe' });
  for (const [f, v] of Object.entries(make(root, { id: ID, pack: 'pacific', need: need(), target: 5 }).files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), Buffer.isBuffer(v) || typeof v === 'string' ? v : B.text(v)); }
  // 改接點，再照 cli.js build 重做產物
  const edit = (f) => {
    const j = JSON.parse(fs.readFileSync(path.join(root, ANCHORS), 'utf8')); f(j); fs.writeFileSync(path.join(root, ANCHORS), JSON.stringify(j));
    const src = B.load(root, 'pacific', ID); const b = B.build(src); const { out, src: dir } = B.dirs(root, 'pacific', ID);
    for (const [name, v] of Object.entries(b.files)) fs.writeFileSync(path.join(out, name), v);
    fs.writeFileSync(path.join(dir, 'licenses.json'), JSON.stringify(B.rights(src, b.files)));
  };
  const commit = (m) => { git('add', '-A'); git('commit', '-qm', m); };
  git('init', '-q', '-b', 'main');
  edit((j) => { j.frozen = frozen; }); commit('場景');
  git('checkout', '-qb', 'work');
  const problems = () => audit(root, { ids: [ID], ref: 'main' }).bad.filter((x) => /接點前後/.test(x));
  return { root, git, edit, commit, problems };
}
const move = (j) => { j.anchors.spawn_ship.at = [900, 140]; };

test('落後主線的分支：主線後來凍結，不算分支解凍', (t) => {
  const r = repo(t, { frozen: false });
  r.git('checkout', '-q', 'main'); r.edit((j) => { j.frozen = true; }); r.commit('主線凍結');
  r.git('checkout', '-q', 'work');
  assert.deepStrictEqual(r.problems(), []);
});
test('分出去時就凍結的：解凍、搬動都擋', (t) => {
  const r = repo(t, { frozen: true });
  r.edit((j) => { j.frozen = false; }); r.commit('解凍');
  assert.match(r.problems().join(), /不能解凍/);
  r.edit((j) => { j.frozen = true; move(j); }); r.commit('搬動');
  assert.match(r.problems().join(), /spawn_ship 被改了/);
});
test('併進主線後的樣子：主線凍結以後，分支搬動的接點照樣擋', (t) => {
  const r = repo(t, { frozen: false });
  r.git('checkout', '-q', 'main'); r.edit((j) => { j.frozen = true; }); r.commit('主線凍結');
  r.git('checkout', '-q', 'work'); r.edit(move); r.commit('分支搬動');
  r.git('merge', '-q', '--no-commit', '-s', 'ours', 'main'); // 衝突時照分支的接點解，但凍結旗標留著
  r.edit((j) => { j.frozen = true; }); r.commit('併主線');
  assert.match(r.problems().join(), /spawn_ship 被改了/);
});
