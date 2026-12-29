// 讀內容包：變體、規則包、展開、替換表、換成引擎的寫法。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const ROOT = path.join(__dirname, '../../..');
const read = (f) => (fs.existsSync(path.join(ROOT, f)) ? JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')) : undefined);
const NAMES = ['alpha-1944', 'mixed-sea', 'small-island', 'full-fields'];
const lib = (rules = []) => S.makeLibrary(read, { pack: '_fake', others: ['common'], rules });

test('換年份只換規則包，不改戰役檔；自己寫了 @變體 的不受影響；後面的蓋前面的', () => {
  assert.equal(lib().weapon('_fake.eel').speed, 17);
  assert.equal(lib(['_fake.era-1943']).weapon('_fake.eel').speed, 15);
  assert.equal(lib(['_fake.era-1945']).weapon('_fake.eel').speed, 22);
  assert.equal(lib(['_fake.era-1943', '_fake.era-1945']).weapon('_fake.eel').speed, 22);
  assert.equal(lib(['_fake.era-1945']).weapon('_fake.eel@1943').speed, 15);
  // 沒寫在變體裡的格子照本來的
  assert.equal(lib(['_fake.era-1943']).weapon('_fake.eel').armM, 180);
});
test('沒有的變體、沒有的檔，回傳 undefined，不丟例外', () => {
  assert.equal(lib().unit('_fake.needle@1999'), undefined);
  assert.equal(lib().unit('_fake.nothing'), undefined);
});
test('每一種玩法展開兩次逐字相同，原來那份不動；補丁沒有撞在一起', () => {
  let n = 0;
  for (const name of NAMES) {
    const file = lib().get('campaign', `_fake.${name}`);
    const before = JSON.stringify(file);
    for (const { label, pick } of S.picksOf(file)) {
      const [a, b] = [S.expand(file, pick), S.expand(file, pick)];
      assert.equal(JSON.stringify(a.file), JSON.stringify(b.file), label);
      assert.deepEqual(a.bad, [], label);
      n++;
    }
    assert.equal(JSON.stringify(file), before);
  }
  assert.ok(n > 40, `只展開了 ${n} 種`);
});
test('補丁的先後：兵器 → 無雙 → 史實無雙 → 變化 → 選項 → 題目 → 難度 → 挑戰卡，最後一層贏', () => {
  const set = (to) => [{ set: 'segments.ashore.env.sea', to }];
  const own = (to) => [{ set: 'env.sea', to }];
  const file = structuredClone(read('packs/_fake/campaigns/small-island.json'));
  const seg = file.segments[0];
  seg.byArms = { historic: own(1) };
  seg.rampage.patch = own(2);
  seg.rampage.byArms.historic.patch = own(3);
  file.variants = [{ id: 'v', patch: set(4) }];
  file.choices = [{ id: 'q', options: [{ id: 'o', effect: set(5) }] }];
  file.byDifficulty = { hard: { patch: set(6) } };
  file.challenges = [{ id: 'c', patch: set(7) }];
  const more = [{}, { variants: ['v'] }, { choices: [['q', 'o']] }, { difficulty: 'hard' }, { challenges: ['c'] }];
  const sea = (arms, x, k) => S.expand(file, S.pickOf('walk', arms, x, Object.assign({}, ...more.slice(0, k + 1)))).file.segments[0].env.sea;
  assert.equal(sea('historic', 0, 0), 1);
  assert.equal(sea('breakthrough', 2, 0), 2);
  assert.deepEqual([0, 1, 2, 3, 4].map((k) => sea('historic', 2, k)), [3, 4, 5, 6, 7]);
});
test('替換表：關著逐字相同；打開只換寫到的', () => {
  const file = read('packs/_fake/campaigns/alpha-1944.json');
  const table = read('packs/_fake/overrides/alpha-1944.json');
  assert.equal(S.applyOverrides(file, table), file);
  const on = S.applyOverrides(file, { ...table, on: true });
  assert.ok(!JSON.stringify(on).includes('"_fake.needle"'));
  assert.equal(JSON.stringify(on).replaceAll('"_fake.old-swan"', '"X"'), JSON.stringify(file).replaceAll('"_fake.needle"', '"X"').replaceAll('"_fake.old-swan"', '"X"'));
});
test('展開後換成引擎的寫法：航向是弧度，每一場都換得過', () => {
  for (const name of NAMES) {
    const file = lib().get('campaign', `_fake.${name}`);
    for (const { pick } of S.picksOf(file)) assert.ok(S.ready('campaign', S.expand(file, pick).file).segments.length);
  }
  const g = S.ready('campaign', read('packs/_fake/campaigns/small-island.json')).segments[0].groups[0];
  assert.ok(Math.abs(g.hdg - Math.PI) < 1e-9);
});
