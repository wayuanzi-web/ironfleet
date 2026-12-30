'use strict';
// 字表、依賴方向、名單、引擎能力、引用索引、受影響的測試：每一種都有故意寫錯的樣本
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');
const { tree, hit, clean } = require('./_tree.js');
const words = require('../words.js');
const deps = require('../deps.js');
const locked = require('../locked.js');
const caps = require('../caps.js');
const refs = require('../refs.js');
const { pick } = require('../affected.js');
const { overlap } = require('../lib.js');
const hidden = require('../hidden.js');
const content = require('../content.js');
const ROOT = path.join(__dirname, '..', '..', '..');

const W = { hand: ['Japan', '日本', 'B-17', 'midway'], allow: [] };
const wordScan = (files, o = {}) => tree(files, (d) => words.check(d, { ...W, ...o }));

test('字表：引擎裡的國名、年代、機型、內容包代號都抓，註解也算', () => {
  hit(wordScan({ 'engine/a.js': '// for Japan\n' }), '第 1 行出現「Japan」');
  hit(wordScan({ 'modes/x/rules.js': 'const a = "日本";' }), '日本');
  hit(wordScan({ 'seats/x/a.json': '{"a":"b17"}' }), 'b17');
  hit(wordScan({ 'engine/a.js': 'if (y === 1944) z();' }), '1944');
  hit(wordScan({ 'engine/a.js': 'load("foo")', 'packs/zone/units/foo-1945/unit.json': {} }), 'foo');
  hit(wordScan({ 'engine/midway.js': '' }), '檔名');
});
test('字表：完整的字才算，內容包裡可以寫，允許名單要有理由', () => {
  clean(wordScan({ 'engine/a.js': 'const midwayPoint = 19440; const x = 0.1944;', 'packs/zone/lang/a.json': '{"a":"Japan 1944"}' }));
  clean(wordScan({ 'engine/a.js': 'midway' }, { allow: [{ word: 'midway', file: 'engine/a.js', why: '中點' }] }));
  hit(wordScan({ 'engine/b.js': 'midway' }, { allow: [{ word: 'midway', file: 'engine/a.js', why: '中點' }] }), 'midway');
  hit(wordScan({ 'engine/a.js': 'midway' }, { allow: [{ word: 'midway' }] }), '沒寫字或理由', '出現「midway」');
});
test('字表：真的手寫字表不會誤抓常見的程式用字', () => {
  clean(tree({ 'engine/a.js': 'const zero = 0; const range = wave.power * bank; // 歸零、中點、巡邏\nexport function hammerhead() {}' }, (d) => words.check(d)));
});

const depScan = (files) => tree(files, (d) => deps.check(d));
test('依賴方向：每一條禁止的線都抓', () => {
  hit(depScan({ 'packs/zone/units/a/x.js': '' }), '內容包不可以有程式');
  hit(depScan({ 'engine/a/x.js': "import a from '../../packs/zone/a.json';" }), '引擎不可以引用 packs/');
  hit(depScan({ 'engine/a/x.js': "import a from '../../modes/m/rules.js';" }), '引擎不可以引用 modes/');
  hit(depScan({ 'modes/a/rules.js': "import a from '../b/rules.js';" }), 'modes/a 不可以引用 modes/b');
  hit(depScan({ 'modes/a/rules.js': "import a from '../../seats/b/x.js';" }), '不可以引用 seats/b');
  hit(depScan({ 'seats/a/x.js': "const a = await import('../../engine/ship/hull.js');" }), '只能用引擎公開的入口');
  hit(depScan({ 'engine/ship/x.js': "export { a } from '../fx/a.js';" }), '模擬不可以引用畫面');
  hit(depScan({ 'engine/ship/x.js': "import * as T from 'three';" }), '不可以直接引用套件');
  hit(depScan({ 'engine/core/x.js': 'const w = window.innerWidth;' }), '模擬不可以讀網頁');
  hit(depScan({ 'engine/core/x.js': "import a from '../../../x.js';" }), 'repo 外面');
});
test('依賴方向：合規的不誤抓，註解不算，看不出來的列出來', () => {
  const r = depScan({ 'engine/ship/x.js': "// import a from '../fx/a.js'\nimport a from '../core/a.js';\nconst s = 'document';", 'engine/fx/x.js': "import * as T from 'three';\ndocument.body;", 'modes/a/rules.js': "import a from './view.js';", 'engine/base/l.js': 'import(name);' });
  clean(r);
  assert.match(r.notes.join(), /engine\/base\/l\.js 第 1 行/);
});

const TITLE = '某某基地：夜間大演習';
const real = hidden.load();
const list = { salt: real.salt, campaigns: { ...real.campaigns, 'zone.dark-1900': { titles: [hidden.seal(TITLE, real.salt)] } } };
const listScan = (files, open = []) => tree(files, (d) => locked.check(d, { list, open }));
const C = (id, x) => ({ [`packs/zone/campaigns/${id}.json`]: { id, ...x } });
const darkLang = (t) => ({ 'packs/zone/lang/zh-Hant/dark-1900.json': { 'dark.title': t } });
test('名單：鎖住的場改成公開、標題沒進名單、公開沒做完的，都抓', () => {
  hit(listScan(C('dark-1900', { tier: 'public' })), 'tier 不是 locked');
  hit(listScan({ ...C('dark-1900', { tier: 'locked' }), ...darkLang('換過的新標題在這裡') }), '還沒進 locked.json');
  hit(listScan({ ...C('dark-1900', { tier: 'locked' }), 'packs/zone/lang/zh-Hant/dark-1900.json': { a: 'x' } }), '找不到標題');
  hit(listScan(C('day-1900', { tier: 'locked' })), 'locked.json 沒有它');
  hit(listScan(C('day-1900', { tier: 'open' })), 'public、preview、locked');
  hit(listScan(C('day-1900', { tier: 'public' })), 'public.json 沒有它');
  hit(listScan(C('dark-1900', { tier: 'locked' }), ['zone.dark-1900/a/historic']), '列了鎖住的場');
  hit(listScan(C('day-1900', { tier: 'public', status: { a: { historic: 'trial' } } }), ['zone.day-1900/a/historic']), '還沒做完');
  hit(listScan({}, ['zone.none/a/historic', 'zone.x']), '找不到戰役檔', '要寫成');
});
test('名單：寫對的會過', () => {
  clean(listScan({ ...C('dark-1900', { tier: 'locked' }), ...darkLang(TITLE), ...C('day-1900', { tier: 'public', status: { a: { historic: 'done' } } }) }, ['zone.day-1900/a/historic']));
});

const CAPS = { 'CAP-01': { name: '已好', by: '1-1', when: '必做', state: 'done' }, 'CAP-02': { name: '沒好', by: '9-9', when: '留欄位', state: 'todo', fields: [['campaign', 'weather.now', 'clear']] }, 'CAP-03': { name: '半好', by: '2-2', first: '2-1', when: '必做', state: 'part' } };
test('引擎能力：內文說用到還沒做的就紅，做完與新增的不算', () => {
  hit(caps.checkBody('引擎能力：用到 CAP-01、CAP-02，都已做好', CAPS), 'CAP-02');
  hit(caps.checkBody('**引擎能力**：用到 CAP-77', CAPS), 'CAP-77');
  clean(caps.checkBody('引擎能力：不適用', CAPS));
  clean(caps.checkBody('引擎能力：用到 CAP-01；做完 CAP-02', CAPS));
  assert.match(caps.checkBody('引擎能力：用到 CAP-03', CAPS).notes.join(), /一部分/);
});
test('引擎能力：戰役填了還沒做的欄位，設計中只列出，做好就擋', () => {
  const at = (tier, status, now) => tree(C('day-1900', { tier, status, weather: { now } }), (d) => caps.checkFiles(d, CAPS));
  hit(at('preview', { a: { historic: 'trial' } }, 'storm'), 'weather.now');
  const draft = at('preview', { a: { historic: 'draft' } }, 'storm');
  clean(draft);
  assert.match(draft.notes.join(), /CAP-02/);
  assert.deepStrictEqual(at('public', {}, 'clear'), { bad: [], notes: [] });
});
test('引擎能力：總表寫壞會抓，真的總表至少 98 項、編號一個接一個，而且格式對', () => {
  hit({ bad: caps.table({ 'CAP-1': { name: 'x', by: 'y', when: '必做', state: 'todo' }, 'CAP-02': { name: 'x', by: 'y', when: '留欄位', state: '好' } }) }, 'CAP-1', 'state 要是', '沒寫是哪幾個欄位');
  const table = require(path.join(ROOT, 'docs/caps.json')).caps;
  assert.deepStrictEqual(caps.table(table), []);
  const ids = Object.keys(table);
  assert.ok(ids.length >= 98);
  assert.deepStrictEqual(ids, ids.map((_, i) => `CAP-${String(i + 1).padStart(2, '0')}`));
});

const PACK = {
  'packs/zone/campaigns/day-1900.json': { fleet: [{ unit: 'boat-1900' }], terrain: 'zone.bay' },
  'packs/zone/campaigns/night-1900.json': { fleet: [{ unit: 'raft' }] },
  'packs/zone/units/boat-1900/unit.json': { guns: ['gun-a'] }, 'packs/zone/units/raft/unit.json': {}, 'packs/zone/units/gun-a/unit.json': {},
  'packs/zone/models/sea/boat-1900/spec.json': {}, 'packs/zone/models/parts/gun-a.json': {}, 'packs/zone/terrain/bay/terrain.json': {},
  'packs/zone/models/sea/raft/refs.json': { see: 'gun-a' },
};
test('引用索引：改一個零件，列得出直接和間接用到它的，不相干的不列', () => tree(PACK, (d) => {
  const n = refs.index(d);
  assert.deepStrictEqual([...refs.byFiles(n, ['packs/zone/units/gun-a/unit.json'])].sort(), ['兵器 zone.boat-1900', '兵器 zone.gun-a', '戰役 zone.day-1900']);
  assert.ok(refs.byFiles(n, ['packs/zone/models/sea/boat-1900/spec.json']).has('戰役 zone.day-1900'));
  assert.ok(refs.byFiles(n, ['packs/zone/terrain/bay/terrain.json']).has('戰役 zone.day-1900'));
  assert.ok(!refs.byFiles(n, ['packs/zone/terrain/bay/terrain.json']).has('戰役 zone.night-1900'));
  assert.ok(![...n.get('模型 zone.raft').uses].length, 'refs.json 是出處，不算引用');
}));

const REPO = {
  'engine/a/one.js': "import './two.js';", 'engine/a/two.js': "import './one.js';", 'engine/b/three.js': '', 'engine/z/none.js': '',
  'engine/a/test/a.test.js': "import '../one.js';", 'engine/b/test/b.test.js': "import '../three.js'; import '../../a/two.js';", 'engine/c/test/c.test.js': "import './_x.js';", 'engine/c/test/_x.js': '',
};
test('受影響的測試：間接用到的也跑，互相引用不會漏', () => tree(REPO, (d) => {
  const got = (...f) => pick(d, f).tests;
  assert.deepStrictEqual(got('engine/a/one.js'), ['engine/a/test/a.test.js', 'engine/b/test/b.test.js']);
  assert.deepStrictEqual(got('engine/b/three.js'), ['engine/b/test/b.test.js']);
  assert.deepStrictEqual(got('docs/x.md'), []);
}));
test('受影響的測試：看不出來的、共用的、內容包的，全部跑', () => tree(REPO, (d) => {
  for (const f of ['engine/z/none.js', 'package.json', 'packs/zone/units/a/unit.json', 'engine/c/test/_x.js']) assert.strictEqual(pick(d, [f]).tests.length, 3, f);
}));

test('資料夾重疊：萬用字元、省略內容包、不相干', () => {
  assert.ok(overlap('models/sea/**', 'packs/zone/models/sea/a/'));
  assert.ok(overlap('packs/*/models/**', 'packs/zone/models/sea/a/'));
  assert.ok(overlap('engine/ship/**', 'engine/'));
  assert.ok(!overlap('models/sea/**', 'packs/zone/models/air/a/'));
  assert.ok(!overlap('engine/ship/**', 'engine/shipyard/'));
});

test('內容檢查：接點名稱寫錯會紅，還沒有的檢查會說，外掛檔放進去就會跑', () => {
  const caps98 = { 'docs/caps.json': { caps: CAPS } };
  tree({ ...caps98, 'packs/zone/terrain/bay/anchors.json': { anchors: { spawn_1: [0, 0, 0], smoke_row: [0, 0, 0], tree_1: [0, 0, 0] } } }, (d) => {
    const r = content.check(d, path.join(d, 'empty'));
    hit(r, 'tree_1');
    assert.strictEqual(r.bad.length, 1);
    assert.match(r.notes.join(), /還沒有這項檢查：場景/);
  });
  tree({ ...caps98, 'plug/scene/a.check.js': "module.exports = { check: () => ({ bad: ['場景壞了'], notes: [] }) };" }, (d) => hit(content.check(d, path.join(d, 'plug')), '場景壞了'));
  tree({ ...caps98, 'packs/zone/terrain/bay/anchors.json': { anchors: ['a'] } }, (d) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/check/content.js')], { cwd: d, encoding: 'utf8' });
    assert.strictEqual(r.status, 1);
    assert.match(r.stderr, /anchors 要是/);
  });
});
test('npm run check 那一段：四項都在，而且真的都有跑', () => {
  const { run } = require('../run-list.json');
  assert.deepStrictEqual(Object.keys(run), ['字表', '依賴方向', '鎖住與公開名單', '引擎能力']);
  const steps = require('../../../package.json').scripts.check.split(' && ');
  for (const s of ['node tools/check/redline.js', 'node tools/check/run.js', 'node --test "tools/**/*.test.js"']) assert.ok(steps.includes(s), s);
  const files = { 'docs/caps.json': { caps: { 'CAP-1': { name: 'x', by: 'y', when: '必做', state: 'todo' } } }, 'engine/a.js': "import a from '../packs/a.json';\nconst y = 1944;", ...C('day-1900', { tier: 'open' }) };
  const r = tree(files, (d) => require('../run.js').all(d));
  hit(r, '引擎不認識內容', '依賴方向', '名單：', '引擎能力');
});
test('npm run check 那一段：有違規結束碼是 1，檢查自己壞掉也算沒過', () => {
  const env = { ...process.env };
  delete env.GITHUB_EVENT_PATH;
  tree({ 'docs/caps.json': '壞掉', 'engine/a.js': "import a from '../packs/a.json';" }, (d) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/check/run.js')], { cwd: d, env, encoding: 'utf8' });
    assert.strictEqual(r.status, 1);
    assert.match(r.stderr, /引擎不可以引用 packs/);
    assert.match(r.stderr, /引擎能力檢查自己壞了/);
  });
});
test('依賴方向：世界分兩半，問的那一半算模擬，draw/ 算畫面', () => {
  hit(depScan({ 'engine/world/index.js': "import a from './draw/index.js';" }), '模擬不可以引用畫面那一邊（engine/world/draw）');
  hit(depScan({ 'engine/core/x.js': "import a from '../world/draw/sky.js';" }), '模擬不可以引用畫面那一邊（engine/world/draw）');
  hit(depScan({ 'engine/world/x.js': "import a from '../base/x.js';" }), '模擬不可以引用畫面那一邊（engine/base）');
  hit(depScan({ 'engine/world/x.js': 'const w = window.innerWidth;' }), '模擬不可以讀網頁');
  hit(depScan({ 'engine/world/x.js': 'const t = Date.now();' }), '模擬不可以用');
  hit(depScan({ 'engine/world/x.js': "import * as T from 'three';" }), '不可以直接引用套件');
  hit(depScan({ 'engine/world/test/x.js': "import a from '../../base/x.js';" }), '模擬不可以引用畫面那一邊（engine/base）');
  hit(depScan({ 'engine/core/test/x.js': "import a from '../../world/draw/sky.js';" }), '模擬不可以引用畫面那一邊（engine/world/draw）');
  clean(depScan({
    'engine/world/test/view.js': "import a from '../draw/index.js';", // 測試要拿查到的和畫出來的比
    'engine/world/index.js': 'export const a = 1;', 'engine/core/x.js': "import { a } from '../world/index.js';",
    'engine/world/draw/index.js': "import * as T from 'three';\nimport { a } from '../index.js';\nconst w = window.innerWidth;",
  }));
});
