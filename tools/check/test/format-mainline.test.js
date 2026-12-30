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
test('重新開始：先存 null 再存新的，舊紀錄才清得掉', () => {
  const line = plain();
  const m = new Map();
  const shelf = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
  const saveOf = () => openSave({ preview: false, engine: '0.0.0', schema: 1, shelf });
  const save = saveOf();
  save.setProgress({ line: S.markLine(S.startLine(line), line, 'small-island/98甲', { passed: true, arms: 'historic', rampage: 0 }) });
  const won = () => S.lineStatus(S.fitLine(save.progress().line, line), line).won;
  assert.equal(won(), 1);
  save.setProgress({ line: S.startLine(line) });
  assert.equal(won(), 1, '疊上去的清不掉');
  save.setProgress({ line: null });
  assert.equal(S.fitLine(save.progress().line, line), null);
  save.setProgress({ line: S.startLine(line) });
  assert.equal(won(), 0);
  assert.equal(S.lineStatus(S.fitLine(saveOf().progress().line, line), line).won, 0, '重開網頁又回來了');
});
test('時間線的訊息只寫第幾格：鎖住的場放在哪一格、怎麼寫錯，都不印代號', () => {
  const w = open(ROOT);
  const f = 'packs/_fake/campaigns/small-island.json';
  const hidden = 'small-island';
  const over = { [f]: { ...JSON.parse(JSON.stringify(w.read(f))), tier: 'locked' } };
  const said = (make) => { const j = plain(); make(j); return checkOne(open(ROOT, { over: { ...over, [FILE]: j } }), FILE).report.list; };
  const bad = (make) => { const l = said(make); assert.ok(l.some((x) => x.level === 'bad'), String(make)); for (const x of l) assert.ok(!`${x.path} ${x.say}`.includes(hidden), `${make}：${x.path} ${x.say}`); return l; };
  assert.deepEqual(bad(() => {}).filter((x) => x.path.startsWith('mainline')).map((x) => x.say), [1, 2, 5].map((n) => `第 ${n} 格是鎖住的，不可以出現`));
  const S1 = `${hidden}/98甲`;
  for (const make of [
    (j) => { j.mainline[1].scene = S1; }, (j) => { j.mainline[2].side = S1; }, (j) => { j.mainline[2].side = `${hidden}/98辛`; }, (j) => { j.mainline[3].scene = S1; }, (j) => { j.mainline[4].side = S1; },
    (j) => { j.mainline[0].scene = hidden; }, (j) => { j.mainline[0].scene = `${hidden}/98辛`; }, (j) => { j.mainline[0].scene = [S1]; }, (j) => { j.mainline[0].scene = { [S1]: 1 }; }, (j) => { j.mainline[0].role = 'nobody'; }, (j) => { j.mainline[0].arms = S1; },
    (j) => { j.mainline[0].role = S1; }, (j) => { j.mainline[0].card = S1; }, (j) => { j.mainline[0].card = `line.card.${hidden}`; }, (j) => { j.mainline[0].end = S1; }, (j) => { j.mainline[0].epilogue = S1; }, (j) => { j.mainline[0][hidden] = 1; }, (j) => { j.mainline.push(S1); },
    (j) => { j.chapters[0].scenes = [S1, S1]; }, (j) => { j.chapters[0].scenes = [hidden]; }, (j) => { j.chapters[0].first = `${hidden}/98辛`; }, (j) => { j.chapters[0].id = hidden; j.chapters[0].scenes = [S1]; }, (j) => { j.chapters[0].text = `${hidden}.title`; },
  ]) bad(make);
});
test('過場卡提到鎖住的場：語言檔就擋，只說名單第幾場', () => {
  const f = 'packs/_fake/lang/zh-TW/pack.json';
  const code = Object.keys(require('../hidden.js').load().campaigns)[0].split('.')[1];
  const said = (more) => checkOne(open(ROOT, { over: { [f]: { ...open(ROOT).read(f), ...more } } }), f).report.list.filter((x) => x.level === 'bad');
  assert.deepEqual(said({}), []);
  const got = said({ 'line.card.second': `下一站是 ${code}` });
  assert.deepEqual(got.map((x) => [x.path, x.say]), [['line.card.second', '這一句露出鎖住的場（名單第 1 場）']]);
});
