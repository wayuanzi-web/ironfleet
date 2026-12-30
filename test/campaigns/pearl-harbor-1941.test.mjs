// 珍珠港戰役檔：史實與穿越 × 無雙關、2 倍、3 倍都展開得出來，數量照提案（docs/plans/06-air.md 2.1、3、4.1）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expand, pickOf } from '../../engine/schema/expand.js';

const file = JSON.parse(readFileSync(new URL('../../packs/pacific/campaigns/pearl-harbor-1941.json', import.meta.url), 'utf8'));
const chainOf = (arms, rampage) => (arms === 'historic' && !rampage ? 'air' : 'air-modern');
const open = (arms, rampage, more) => expand(file, pickOf(chainOf(arms, rampage), arms, rampage, more));
const seg = (d, id) => d.segments.find((s) => s.id === id);
const count = (S, ids) => ids.reduce((n, id) => n + (S.groups.find((g) => g.id === id).count ?? 1), 0);
const ids = (S, name) => S.sets[name] ?? [name];

for (const arms of ['historic', 'breakthrough']) for (const rampage of [0, 2, 3]) {
  test(`${arms}、無雙 ${rampage || '關'} 展開得出來`, () => {
    const { file: d, bad } = open(arms, rampage);
    assert.deepEqual(bad, []);
    const chain = d.chains.find((c) => c.id === chainOf(arms, rampage));
    for (const step of chain.steps) if (step.seg) assert.ok(seg(d, step.seg), step.seg);
  });
}

test('穿越：影響輸贏的 36 架、打別處的 27 架', () => {
  const S = seg(file, 'four-waves');
  const main = ['torpedo', 'dive', 'level-arizona', 'zeros'].flatMap((n) => ids(S, n));
  assert.equal(count(S, main), 36);
  assert.equal(count(S, S.sets.others), 27);
});

test('無雙只倍增四群，兩種兵器同一張進場表', () => {
  for (const arms of ['historic', 'breakthrough']) {
    const S = seg(open(arms, 2).file, 'four-waves');
    assert.deepEqual(S.rampage.scale.map((x) => x.group), ['torpedo', 'dive', 'level-arizona', 'zeros']);
    assert.deepEqual(S.rampage.scale.map((x) => [x.batch, x.liveMax]), [[8, 8], [3, 9], [5, 5], [1, 2]]);
  }
});

test('08:30 才起飛：換成只守內華達，兩種難度改到同一格', () => {
  const late = [['takeoff-time', 'late']];
  for (const [difficulty, kills] of [['normal', 4], ['easy', 2]]) {
    const { file: d, bad } = open('historic', 0, { choices: late, difficulty });
    assert.deepEqual(bad, []);
    const win = d.chains.find((c) => c.id === 'air').goal.historic.win.all;
    assert.deepEqual(win[0].protect, { group: 'nevada', atLeast: 1 });
    assert.equal(win[1]['shoot-down'].atLeast, kills);
  }
});

test('每一組變化第一次固定用原版', () => {
  const sets = new Map();
  for (const v of file.variants) sets.set(v.set, [...(sets.get(v.set) ?? []), v]);
  for (const [set, list] of sets) assert.equal(list.filter((v) => v.first === 1).length, 1, set);
});
