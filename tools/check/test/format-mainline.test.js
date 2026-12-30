// 主線的資料：寫錯的在 packs/_fake/bad/mainline.json。這裡看「寫對的不擋」，和備份碼合起來以後進度對不對。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { openSave } = require('../../../engine/save/index.js');
const { open, checkOne } = require('../format/pack.js');
const ROOT = path.join(__dirname, '../../..');
const FILE = 'packs/_fake/timeline.json';
const plain = () => JSON.parse(JSON.stringify(open(ROOT).read(FILE)));
const blocked = (j) => checkOne(open(ROOT, { over: { [FILE]: j } }), FILE).report.list.filter((x) => x.level === 'bad' || x.level === 'full');

test('寫對的都不擋：沒有主線、沒有支線與尾聲、一場掛兩條支線、兵器與角色不寫', () => {
  const j = plain();
  assert.deepEqual(blocked(j), []);
  const { mainline, ...none } = j;
  assert.deepEqual(blocked(none), []);
  assert.deepEqual(blocked({ ...j, mainline: [] }), []);
  assert.deepEqual(blocked({ ...j, mainline: [j.mainline[0], j.mainline[3]] }), []);
  const [a, b, side, end] = mainline;
  assert.deepEqual(blocked({ ...j, mainline: [a, b, side, { ...side, scene: 'alpha-1944/1乙', card: 'line.card.after' }, end] }), []);
});
test('舊版的時間線在記憶體裡升得上來，只差還沒寫的卡', () => {
  const j = plain();
  const old = { schema: 1, chapters: j.chapters, mainline: [{ scene: 'small-island/98甲', role: 'scout', arms: 'historic' }, { scene: 'small-island/98丙' }] };
  assert.deepEqual(blocked(old).map((x) => x.path), ['mainline.0.card', 'mainline.1.card']);
});
test('假主線走完一遍：存進去、換手機匯入備份碼，自己過的不會變回照史實', async () => {
  const line = plain();
  const shelf = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };
  const saveOf = () => openSave({ preview: false, engine: '0.0.0', schema: 1, shelf: shelf() });
  const [old, now] = [saveOf(), saveOf()];
  let p = S.startLine(line, { arms: 'historic' });
  for (const s of S.lineOf(line).stations) p = S.markLine(p, line, s.id, { passed: true, arms: 'historic', rampage: 0 });
  assert.deepEqual([p.at, p.ended, S.lineStatus(p, line).byHand], ['', true, true]);
  old.setProgress({ line: p });
  // 新手機上同一場只照史實走過
  now.setProgress({ line: S.markLine(S.startLine(line), line, 'small-island/98甲', { passed: false }) });
  assert.equal(await now.importCode(await old.exportCode()), '');
  const both = S.fitLine(now.progress().line, line);
  assert.equal(S.lineStatus(both, line).byHand, true);
  assert.deepEqual(both.done['small-island/98甲'], { history: true, won: ['historic/0'] });
  assert.equal(both.ended, true);
});
test('擋下的訊息只寫檔案裡本來就有的代號，不把那一場的標題印出來', () => {
  const j = plain();
  const at = (f) => `packs/_fake/${f}.json`;
  const w = open(ROOT);
  const copy = (f) => JSON.parse(JSON.stringify(w.read(at(f))));
  const title = '這一句是標題';
  const lang = { ...copy('lang/zh-TW/small-island'), 'small-island.title': title };
  const { fake, ...pack } = copy('pack');
  const said = (more) => {
    const over = { [FILE]: j, [at('lang/zh-TW/small-island')]: lang, ...more };
    return checkOne(open(ROOT, { over }), FILE).report.list.filter((x) => x.path.startsWith('mainline')).map((x) => `${x.path}：${x.say}`);
  };
  const locked = said({ [at('campaigns/small-island')]: { ...copy('campaigns/small-island'), tier: 'locked' } });
  const unlisted = said({ [at('pack')]: pack });
  assert.ok(locked.length >= 3 && locked.every((s) => s.includes('是鎖住的')), locked.join('\n'));
  assert.ok(unlisted.length >= 4 && unlisted.every((s) => s.includes('公開名單')), unlisted.join('\n'));
  for (const s of [...locked, ...unlisted]) assert.ok(!s.includes(title), s);
});
