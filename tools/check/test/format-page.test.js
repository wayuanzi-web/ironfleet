// 戰役頁那三句（你是誰、要做什麼、小心什麼）：缺了只列出，寫了要一行、夠短；產生器會放好。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { open, checkOne } = require('../format/pack.js');
const { json } = require('../lib.js');
const battle = require('../../new-battle.js');
const ROOT = path.join(__dirname, '../../..');
const FILE = 'packs/_fake/campaigns/small-island.json';
const LANG = 'packs/_fake/lang/zh-TW/small-island.json';
const said = (change) => {
  const words = json(ROOT, LANG);
  change?.(words);
  return checkOne(open(ROOT, { over: { [LANG]: words } }), FILE).report.list.filter((x) => /small-island\.(who|goal|care)/.test(x.say)).map((x) => [x.level, x.say]);
};
test('三句都有：不出聲。少一句、還沒填：只列出，不擋', () => {
  assert.deepEqual(said(), []);
  for (const [k, what] of [['who', '你是誰'], ['goal', '要做什麼'], ['care', '小心什麼']]) {
    const [got, ...rest] = said((w) => { delete w[`small-island.${k}`]; });
    assert.equal(rest.length, 0);
    assert.equal(got[0], 'info');
    assert.ok(got[1].includes(`small-island.${k}`) && got[1].includes(what), got[1]);
  }
  assert.deepEqual(said((w) => { w['small-island.who'] = '（待填）'; }).map(([l]) => l), ['info']);
});
test('寫成兩行、超過 24 個字：擋；剛好 24 個字可以', () => {
  assert.deepEqual(said((w) => { w['small-island.goal'] = '第一行\n第二行'; }).map(([l]) => l), ['bad']);
  assert.deepEqual(said((w) => { w['small-island.goal'] = '字'.repeat(25); }).map(([l]) => l), ['bad']);
  assert.deepEqual(said((w) => { w['small-island.goal'] = '字'.repeat(24); }), []);
});
test('新戰役的骨架放好三句待填', () => {
  const files = battle.make({ pack: '_fake', id: 'made', scene: '3甲', date: '1944-10-25', play: 'strike', main: '_fake.big-iron', guards: '_fake.dart', breakthrough: '_fake.fast-jet', classOf: () => 'ship' });
  const words = files['packs/_fake/lang/zh-TW/made.json'];
  for (const k of ['who', 'goal', 'care']) assert.match(words[`made.${k}`], /^（待填）/);
});
