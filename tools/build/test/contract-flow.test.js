'use strict';
// 1-1 加的流程工具：做法簿、合併請求那一行、檢查合併後的樣子、狀態多一列。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { tree, hit, clean } = require('../../check/test/_tree.js');
const practices = require('../practices.js');
const body = require('../pr-body.js');
const { merge } = require('../merged.js');
const status = require('../status.js');
const { pushTo } = require('../push.js');
const { changes } = require('../../check/lib.js');

const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_NAME: 'bot', GIT_COMMITTER_NAME: 'bot', GIT_AUTHOR_EMAIL: '1+b@users.noreply.github.com', GIT_COMMITTER_EMAIL: '1+b@users.noreply.github.com' };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const put = (dir, f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };

const bp = (id, more = {}) => {
  const h = { id, 一句話: '假的做法', 狀態: '生效', 必照: '是', 適用: 'engine/air/**', 生效日期: '2026-12-29', 生效提交: '#1', 做法簿第幾號起: '1', 升級時機: '立刻', 自動檢查: '只能靠人看', 來自: '測試', ...more };
  return `---\n${Object.entries(h).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n怎麼做：照做\n\n為什麼比較好：比較快\n\n不適用的情況：無\n\n怎麼看得出沒照做：看得出來\n\n取代了哪一條：無\n`;
};
const D = 'docs/practices';
function book(files, fn, { no = '1', min = '1', idx = true } = {}) {
  return tree({ [`${D}/VERSION`]: `${no}\n`, [`${D}/MIN`]: `${min}\n`, ...files }, (dir) => {
    if (idx) { try { put(dir, `${D}/INDEX.md`, practices.index(practices.book(dir))); } catch { /* 故意寫壞的 */ } }
    return fn(dir);
  });
}
const one = (more, opt, list = []) => book({ [`${D}/BP-AIR-001.md`]: bp('BP-AIR-001', more) }, (d) => practices.check(d, list), opt);

test('做法簿：現在這一本是對的', () => { clean(practices.check(path.resolve(__dirname, '../../..'), [])); });
test('做法簿：寫對的過，寫錯的每一格都抓得到', () => {
  clean(one());
  for (const [k, v] of Object.entries({ id: 'BP-AIR-002', 一句話: '', 狀態: '大概生效', 必照: '看情況', 適用: '', 生效日期: '昨天', 生效提交: 'abc', 做法簿第幾號起: '', 升級時機: '有空再換', 自動檢查: '', 來自: '' })) hit(one({ [k]: v }), k);
  hit(one({ 狀態: '已被取代：BP-AIR-009' }), '找不到那一條');
  hit(one({ 做法簿第幾號起: '3' }), '才第 1 號');
  hit(one({}, { no: '一' }), 'VERSION');
  hit(one({}, { min: '2' }), 'MIN');
  hit(book({ [`${D}/BP-MOON-001.md`]: bp('BP-MOON-001') }, (d) => practices.check(d, [])), '類別只有');
  hit(book({ [`${D}/BP-AIR-001.md`]: bp('BP-AIR-001'), [`${D}/notes.md`]: 'x' }, (d) => practices.check(d, [])), '不該在這裡');
  hit(book({ [`${D}/BP-AIR-001.md`]: bp('BP-AIR-001').replace('不適用的情況：無', '') }, (d) => practices.check(d, [])), '不適用的情況');
  hit(tree({ 'a.txt': '' }, (d) => practices.check(d, [])), '找不到');
});
test('做法簿：目錄沒重新產生、改了沒加號、號碼倒退、刪檔都會紅', () => {
  hit(one({}, { idx: false }), 'INDEX.md');
  const f = `${D}/BP-AIR-001.md`;
  const b = Buffer.from('x');
  hit(one({}, {}, [{ file: f, old: b, now: b }]), 'VERSION 加 1');
  hit(one({}, { no: '2' }, [{ file: f, old: b, now: b }, { file: `${D}/VERSION`, old: Buffer.from('2\n'), now: b }]), 'VERSION 加 1');
  clean(one({}, { no: '2' }, [{ file: f, old: b, now: b }, { file: `${D}/VERSION`, old: Buffer.from('1\n'), now: b }]));
  hit(one({}, { no: '2' }, [{ file: `${D}/VERSION`, old: Buffer.from('3\n'), now: b }]), '往前走');
  hit(one({}, { no: '3', min: '1' }, [{ file: `${D}/MIN`, old: Buffer.from('2\n'), now: b }]), 'MIN 只准');
  hit(one({}, { no: '2' }, [{ file: `${D}/BP-AIR-002.md`, old: b, now: null }, { file: `${D}/VERSION`, old: Buffer.from('1\n'), now: b }]), '刪掉了');
});
test('做法簿：「自動檢查」真的會跑', () => {
  const run = (src) => book({ [`${D}/BP-AIR-001.md`]: bp('BP-AIR-001', { 自動檢查: 'tools/check/x.js' }), ...(src && { 'tools/check/x.js': src }) }, (d) => practices.check(d, []));
  hit(run(''), '找不到自動檢查');
  hit(run('module.exports = {};'), '沒有匯出');
  hit(run('module.exports = { check: () => ({ bad: ["沒照做"], notes: [] }) };'), 'BP-AIR-001：沒照做');
  clean(run('module.exports = { check: () => ({ bad: [], notes: [] }) };'));
});
test('合併請求那一行：號碼與必照的條號會核對', () => book({
  [`${D}/BP-AIR-001.md`]: bp('BP-AIR-001'),
  [`${D}/BP-AIR-002.md`]: bp('BP-AIR-002', { 必照: '否' }),
  [`${D}/BP-AIR-003.md`]: bp('BP-AIR-003', { 狀態: '已撤回' }),
  [`${D}/BP-AIR-004.md`]: bp('BP-AIR-004', { 做法簿第幾號起: '3' }),
}, (d) => {
  const b = practices.book(d);
  const say = (s, files = ['engine/air/core.js']) => ({ bad: body.check(`做法簿：${s}\n引擎能力：不適用`, true, b, files) });
  clean(say('第 2 號；照了：BP-AIR-001；沒照：無'));
  clean(say('第 2 號；照了：無；沒照：BP-AIR-001，因為這次只改註解'));
  clean(say('第 3 號由本件建立；照了：BP-AIR-001、BP-AIR-004；沒照：無'));
  clean(say('第 2 號；照了：無；沒照：無', ['engine/ship/hull.js']));
  hit(say('第 2 號；照了：無；沒照：無'), 'BP-AIR-001（必照）');
  hit(say('第 3 號；照了：BP-AIR-001；沒照：無'), 'BP-AIR-004');
  hit(say('第 2 號；照了：無；沒照：BP-AIR-001'), '因為');
  hit(say('第 1 號；照了：BP-AIR-001；沒照：無'), '太舊');
  hit(say('第 9 號；照了：BP-AIR-001、BP-AIR-004；沒照：無'), '只到第 3 號');
  hit(say('第 2 號；照了：BP-AIR-001、BP-AIR-777；沒照：無'), '沒有 BP-AIR-777');
  hit(say('第 2 號；照了：BP-AIR-001；沒照：BP-AIR-001，因為忘了'), '同時寫在');
  hit(say('不適用'), '不能只寫不適用');
}, { no: '3', min: '2' }));

test('檢查合併後的樣子：自己是綠的、合起來才壞的看得到；這次改了什麼只算自己的；合不起來講得清楚', () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'merged-'));
  try {
    const [origin, root] = [path.join(top, 'o.git'), path.join(top, 'w')];
    git(top, 'init', '-q', '--bare', '-b', 'main', origin);
    git(top, 'clone', '-q', origin, root);
    const save = (f, s) => { put(root, f, s); git(root, 'add', '-A'); git(root, 'commit', '-q', '-m', f); return git(root, 'rev-parse', 'HEAD'); };
    git(root, 'checkout', '-q', '-b', 'main');
    const base = save('a.txt', '1\n');
    git(root, 'push', '-q', 'origin', 'main');
    git(root, 'checkout', '-q', '-b', 'mine');
    const head = save('mine.txt', '1\n');
    git(root, 'checkout', '-q', 'main');
    save('other.txt', '1\n');
    save('a.txt', '2\n');
    git(root, 'push', '-q', 'origin', 'main');
    git(root, 'checkout', '-q', '-B', 'main', base); // 本機的主線是舊的，要自己去抓最新的
    git(root, 'update-ref', 'refs/remotes/origin/main', base);
    const main = merge(root, head);
    assert.deepStrictEqual(['a.txt', 'mine.txt', 'other.txt'].map((f) => fs.readFileSync(path.join(root, f), 'utf8')), ['2\n', '1\n', '1\n']);
    const ev = { pull_request: { base: { sha: base }, head: { sha: head } } };
    assert.deepStrictEqual(changes(root, ev).map((c) => c.file), ['mine.txt']);
    assert.strictEqual(git(root, 'log', '-1', '--format=%P'), `${main} ${head}`);
    git(root, 'checkout', '-q', '-B', 'mine2', base);
    assert.throws(() => merge(root, save('a.txt', '3\n')), /合不起來[^]*a\.txt/);
    assert.throws(() => merge(root, '0'.repeat(40)), (e) => !/合不起來/.test(e.message));
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});
test('流程檔：每個工作都檢查合併後的樣子，合併請求門的名字固定叫 check、等前置工作', () => {
  const y = fs.readFileSync(path.resolve(__dirname, '../../../.github/workflows/check.yml'), 'utf8');
  const job = (n) => new RegExp(`\\n  ${n}:\\n([^]*?)(?=\\n  \\w+:\\n|$)`).exec(y)[1];
  for (const n of ['tests', 'models_tests', 'models', 'content', 'check']) {
    assert.match(job(n), /fetch-depth: 0/);
    assert.match(job(n), /node tools\/build\/merged\.js/);
    assert.doesNotMatch(job(n), /ref:/, `${n} 不可以只抓分支自己那一筆`);
  }
  assert.match(job('changes'), /fetch-depth: 0\n {10}ref: \$\{\{ env\.HEAD_SHA \}\}[^]*run: node tools\/build\/changes\.js "\$BASE_SHA" "\$HEAD_SHA"/);
  assert.match(y, /\n {2}HEAD_SHA: \$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}/);
  assert.match(job('check'), /^ {4}name: check\n {4}needs: \[changes, tests, models, models_tests, content\]\n {4}if: always\(\)/);
  assert.match(job('check'), /if: always\(\)\n {8}env:\n {10}NEEDS: \$\{\{ toJSON\(needs\) \}\}\n {8}run: node tools\/build\/gate\.js/);
});
test('推共用分支：每次都被別人搶先就放棄，不強制推、別人的提交都還在', () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'race-'));
  try {
    const [origin, a, b] = ['o.git', 'a', 'b'].map((x) => path.join(top, x));
    git(top, 'init', '-q', '--bare', '-b', 'main', origin);
    git(top, 'clone', '-q', origin, a);
    git(a, 'checkout', '-q', '-b', 'share');
    const add = (dir, f) => { put(dir, f, '1\n'); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', f); git(dir, 'push', '-q', 'origin', 'HEAD:share'); };
    add(a, 'first');
    git(top, 'clone', '-q', '-b', 'share', origin, b);
    let n = 0;
    assert.throws(() => pushTo('share', 'x', (dir) => { add(b, `other${++n}`); put(dir, 'mine', '1\n'); }, { repo: a, tries: 2 }), /試了 2 次都不行/);
    assert.deepStrictEqual(git(origin, 'ls-tree', '--name-only', 'share').split('\n'), ['first', 'other1', 'other2']);
  } finally { fs.rmSync(top, { recursive: true, force: true }); }
});
test('流程檔：模型公開失敗不讓主線變紅，但一定寫進狀態', () => {
  const y = fs.readFileSync(path.resolve(__dirname, '../../../.github/workflows/check.yml'), 'utf8');
  assert.match(y, /id: publish\n {8}if: github\.event_name == 'push'\n {8}continue-on-error: true\n {8}run: npm run models -- publish\n {6}- name: .*\n {8}if: always\(\) && github\.event_name == 'push'\n {8}env:\n {10}RESULT: \$\{\{ steps\.publish\.outcome \}\}\n {8}run: node tools\/build\/status\.js models "\$RESULT"/);
});
test('狀態：模型沒放上公開網站，表上看得到', () => {
  assert.match(status.render({ models: { result: 'failure', version: 'x', at: 'y', note: '沒推成' } }), /模型放上公開網站 \| 🔴 紅 .*沒推成/);
});
