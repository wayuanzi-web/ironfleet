// 相對某一隊的位置、往前走、變化限定兵器與無雙倍數。寫錯的樣本在 packs/_fake/bad/formation.json。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { spotIn, stand, standing } = require('../../../engine/schema/formation.js');
const { drawVariants } = require('../../../engine/schema/variants.js');
const { open, checkOne } = require('../format/pack.js');
const { json } = require('../lib.js');
const ROOT = path.join(__dirname, '../../..');
const ALPHA = 'packs/_fake/campaigns/alpha-1944.json';
const seg = (j, id = 'single-run') => j.segments.find((s) => s.id === id);
const group = (j, id) => seg(j).groups.find((g) => g.id === id);
const file = (make) => { const j = json(ROOT, ALPHA); make?.(j); return j; };
const said = (make) => checkOne(open(ROOT, { over: { [ALPHA]: file(make) } }), ALPHA).report.list;
const bad = (make) => said(make).filter((x) => x.level === 'bad').map((x) => `${x.path} ${x.say}`);
const core = {
  chainState: (run) => ({ restarts: { [run.path.at(-1).seg]: 0 }, livesLeft: null, chose: {}, counts: {} }),
  howMany: (c) => c.table[0][1], carryIn: () => ({ groups: {}, world: {}, numbers: {} }), applyCarry: (g) => g,
};
const SLOTS = { factor: 1, ship: 12, air: 24, vehicle: 12, fixed: 24, squad: 12, attackers: { air: 6, ship: 4, fixed: 8, vehicle: 4 }, inflight: { missile: 16, bomb: 24, torpedo: 8 } };
const has = (f) => (fs.existsSync(path.join(ROOT, f)) ? json(ROOT, f) : undefined);
const campaign = (make) => S.openCampaign((f) => (f === ALPHA ? file(make) : has(f.replace(/^modes\//, 'packs/_fake/modes/'))), '_fake.alpha-1944', ['common']);
const runOf = (more = {}) => ({
  schema: 1, campaign: '_fake.alpha-1944', scene: '1甲', chain: 'air-modern', arms: 'breakthrough', rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, ...more,
  path: [{ kind: 'seg', step: 'single-run', seg: 'single-run', role: 'pilot', loadout: null, assists: [], seed: 7, slots: SLOTS, restarts: 0, result: null }],
});
const setup = (make, more) => S.buildSetup(runOf(more), campaign(make), core);
const near = (a, b, why) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 0.011, `${why}：${a}，要 ${b}`));
const spot = spotIn({ dock: { at: [100, 200], hdg: 90 }, row: { points: [[0, 0]] } });
const H = Math.SQRT1_2 * 1000;

test('八個航向：前方 1000、右邊 500 換成東、北（手算）；目的地跟著平移，航向、速度照旗艦', () => {
  const f = [[0, 1000], [H, H], [1000, 0], [H, -H], [0, -1000], [-H, -H], [-1000, 0], [-H, H]];
  f.forEach(([e, n], i) => {
    const hdg = i * 45;
    const right = f[(i + 2) % 8].map((x) => x / 2);
    const S1 = { groups: [
      { id: 'a', unit: 'u', at: [300, -200], hdg, order: { do: 'goto', aheadM: 6000 } },
      { id: 'b', unit: 'v', offset: { of: 'a', fwdM: 1000, rightM: 500 } },
      { id: 'c', unit: 'v', offset: { of: 'a', fwdM: -1000, rightM: 0 }, hdg: 10, speed: 5, order: { do: 'hold' } },
    ] };
    const before = JSON.stringify(S1);
    const [a, b, c] = stand(S1, spot, () => 14).groups;
    near(a.order.at, [300 + e * 6, -200 + n * 6], `${hdg} 旗艦目的地`);
    near(b.at, [300 + e + right[0], -200 + n + right[1]], `${hdg} 位置`);
    near(b.order.at, [b.at[0] + e * 6, b.at[1] + n * 6], `${hdg} 目的地`);
    assert.deepEqual([b.hdg, b.speed, b.order.do, 'offset' in b, 'aheadM' in b.order], [hdg, 14, 'goto', false, false]);
    near(c.at, [300 - e, -200 - n], `${hdg} 正後方`);
    assert.deepEqual([c.hdg, c.speed, c.order], [10, 5, { do: 'hold' }]);
    assert.equal(JSON.stringify(S1), before, '原來那一份不動');
  });
});
test('旗艦寫接點：位置與航向照接點；旗艦停著，跟的也停著；自己往前走，從換算後的位置起算；有高度的照留', () => {
  const [a, b] = stand({ groups: [{ id: 'a', unit: 'u', at: '@dock', order: { do: 'hold' } }, { id: 'b', unit: 'u', offset: { of: 'a', fwdM: 50, rightM: 10 } }] }, spot).groups;
  assert.equal(a.at, '@dock');
  assert.deepEqual([b.at, b.hdg, b.order], [[150, 190], 90, undefined]);
  const own = stand({ groups: [{ id: 'a', unit: 'u', at: [0, 0], hdg: 90 }, { id: 'b', unit: 'u', offset: { of: 'a', fwdM: 50, rightM: 0 }, hdg: 0, order: { do: 'goto', aheadM: 400 } }] }, spot).groups[1];
  assert.deepEqual(own.order, { do: 'goto', at: [50, 400] });
  assert.deepEqual(stand({ groups: [{ id: 'a', unit: 'u', at: [0, 0, 300], hdg: 0 }, { id: 'b', unit: 'u', offset: { of: 'a', fwdM: 5, rightM: 0 } }] }, spot).groups[1].at, [0, 5, 300]);
  // 換不出來的原樣留著，由檢查去講
  const odd = { id: 'b', unit: 'u', offset: { of: 'none', fwdM: 5, rightM: 0 } };
  assert.equal(stand({ groups: [odd] }, spot).groups[0], odd);
  assert.deepEqual([spot('@row'), spot('@none'), spot([[0, 0]])], [null, null, null]);
});
test('沒有用到的段，每一隊都是原來那一個', () => {
  const s = seg(json(ROOT, ALPHA));
  stand(s, spot).groups.forEach((g, i) => assert.equal(g, s.groups[i]));
  assert.deepEqual(stand(s, spot), s);
});
test('站不站得開：重疊、超出範圍、提早到；沒用到這種寫法的不管', () => {
  const ship = (id, at, more) => ({ id, at, to: null, lengthM: 200, speed: 10, moved: true, ...more });
  const say = (l, o) => standing(l, { edgeM: 5000, ...o }).map((x) => `${x.id}${x.soft ? '?' : ''} ${x.say}`);
  assert.match(say([ship('a', [0, 0]), ship('b', [0, 199])])[0], /^a .*只差 199 公尺.*至少 200/);
  assert.deepEqual(say([ship('a', [0, 0]), ship('b', [0, 200])]), []);
  assert.deepEqual(say([ship('a', [0, 0], { moved: false }), ship('b', [0, 0], { moved: false })]), []);
  assert.match(say([ship('a', [0, 0], { moved: false }), ship('b', [0, 9])])[0], /^b /);
  assert.match(say([ship('a', [0, 5001])])[0], /開場離中心/);
  assert.deepEqual(say([ship('a', [0, 5001])], { center: [0, 100] }), []);
  assert.match(say([ship('a', [0, 0], { to: [0, 6000] })])[0], /目的地離中心/);
  assert.match(say([ship('a', [0, 0], { to: [0, 4000] })], { lastSec: 401 })[0], /^a\? .*第 400 秒就到/);
  assert.deepEqual(say([ship('a', [0, 0], { to: [0, 4000] })], { lastSec: 400 }), []);
});

const tail = { of: 'bb1', fwdM: -1500, rightM: 1000 };
/** dd3 改成跟著旗艦，旗艦改成往前走 */
const follow = (j) => { const g = group(j, 'dd3'); delete g.at; delete g.hdg; delete g.order; delete g.formation; g.count = 1; g.offset = tail; group(j, 'bb1').order = { do: 'goto', aheadM: 18000 }; };
const placed = (s, id) => { const g = s.groups.find((x) => x.id === id); return { at: g.at, hdg: g.hdg, order: g.standing }; };
test('組開場：寫相對的和手寫座標、手寫旗艦速度的一模一樣；一個變化只改旗艦的航向，整個隊形跟著轉', () => {
  const hand = (j) => { const g = group(j, 'dd3'); delete g.order; delete g.formation; Object.assign(g, { count: 1, at: [-1000, 10500], hdg: 180, speed: 10.4, order: { do: 'goto', at: [-1000, -7500] } }); };
  assert.deepEqual(setup(follow).groups, setup(hand).groups);
  const turn = (j) => { follow(j); j.variants = [{ id: 'east', patch: [{ set: 'segments.single-run.groups.bb1.hdg', to: 90 }] }]; };
  const s = setup(turn, { variants: ['east'] });
  assert.deepEqual(placed(s, 'dd3').at, [-1500, 0, -8000]);
  assert.deepEqual(placed(s, 'dd3').order.at, [16500, 0, -8000]);
  assert.equal(placed(s, 'dd3').hdg, placed(s, 'bb1').hdg);
  assert.deepEqual(bad(follow), []);
});
test('進場那一刻才定位置的：照核心 SpawnPoint 的五格交出去，沒寫的補好；寫死的照舊', () => {
  const offset = { of: 'bb1', fwdM: -2000, rightM: 500 };
  const from = [{ offset }, { offset, turnDeg: -90, alt: 900, speed: 7 }, { at: [9000, 6000], hdg: 90 }];
  const s = setup((j) => { seg(j).rampage.scale[0].from = from; seg(j).rampage.scale[1].from = from; }, { rampage: 2 });
  assert.deepEqual(s.scale[0].from.slice(0, 2), [{ offset, turnRad: 0, alt: 0, speed: s.groups[1].speed }, { offset, turnRad: -Math.PI / 2, alt: 900, speed: 7 }]);
  assert.deepEqual(s.scale[0].from[2], { at: [9000, 0, -6000], hdg: Math.PI / 2, speed: s.groups[1].speed });
  assert.deepEqual([s.scale[1].from[0].alt, s.scale[1].from[0].speed], [3000, 125]); // 飛機照那一群的高度、速度
  // 分隊：開場就在的只有位置；途中才進場的多一格 from，at 是照開場那一刻先擺的
  const late = (more) => (j) => { follow(j); Object.assign(group(j, 'dd3'), { enter: 'event', offset, ...more }); };
  const dd3 = (make) => setup(make).groups.find((g) => g.id === 'dd3');
  assert.equal('from' in dd3(follow), false);
  assert.deepEqual(dd3(late()).from, { offset, turnRad: 0, alt: 0, speed: 10.4 });
  assert.deepEqual(dd3(late()).at, [-500, 0, -11000]);
  assert.deepEqual(dd3(late({ hdg: 270, speed: 9 })).from, { offset, turnRad: Math.PI / 2, alt: 0, speed: 9 });
});
test('兩個變化各自沒事、疊起來才撞的，也會被擋', () => {
  const v = (id, to) => ({ id: id.toLowerCase(), patch: [{ set: `segments.single-run.groups.dd3.offset.${id}`, to }] });
  const near1 = (l) => (j) => { follow(j); j.variants = l; };
  assert.deepEqual(bad(near1([v('fwdM', 0)])), []);
  assert.deepEqual(bad(near1([v('rightM', 0)])), []);
  const both = bad(near1([v('fwdM', 0), v('rightM', 0)]));
  assert.ok(both.some((x) => /會疊在一起/.test(x)), both.join('\n'));
});
test('指定打法可以改旗艦的目的地；換命令、改速度、改幾艘都不能改', () => {
  const order = (patch) => (j) => { seg(j).roles.pilot.goal.breakthrough.orders.find((o) => o.id === 'defang').patch = patch; };
  assert.deepEqual(bad(order([{ set: 'groups.bb1.order.at', to: [4000, -8000] }])), []);
  for (const [p, to] of [['order.do', 'hold'], ['order.speed', 5], ['speed', 5], ['count', 2]]) assert.match(bad(order([{ set: `groups.bb1.${p}`, to }])).join(), /只准改環境、位置與目的地/, p);
});

const zeros = [{ id: 'all' }, { id: 'old', arms: ['historic'] }, { id: 'plain', rampage: [0] }, { id: 'both', arms: ['historic'], rampage: [2, 3] }].map((v) => ({ ...v, set: 'when' }));
test('變化限定兵器與無雙倍數：不合的抽不到、選不到；整組都不合就一個也不用；沒說哪一種玩法，有限定的都不用', () => {
  const seen = (o, all = zeros) => [...new Set(Array.from({ length: 100 }, (_, i) => drawVariants({ variants: all }, { ...o, roll: () => i / 100 }).variants.join()))].sort();
  assert.deepEqual(seen({ arms: 'historic', rampage: 0 }), ['all', 'old', 'plain']);
  assert.deepEqual(seen({ arms: 'historic', rampage: 2 }), ['all', 'both', 'old']);
  assert.deepEqual(seen({ arms: 'breakthrough', rampage: 0 }), ['all', 'plain']);
  assert.deepEqual(seen({ arms: 'breakthrough', rampage: 3 }), ['all']);
  assert.deepEqual(seen({}), ['all']);
  assert.deepEqual(seen({ arms: 'breakthrough', rampage: 2 }, [zeros[2]]), ['']);
  const mine = { variants: [{ id: 'fog', set: 'weather', by: 'player', arms: ['historic'] }] };
  assert.deepEqual(drawVariants(mine, { chosen: ['fog'], arms: 'historic', rampage: 0, roll: () => 0 }).variants, ['fog']);
  assert.match(drawVariants(mine, { chosen: ['fog'], arms: 'breakthrough', rampage: 0, roll: () => 0 }).dropped[0], /fog/);
});
test('讀存檔：不合這種玩法的變化、挑戰卡拿掉並講原因，合的留著', () => {
  const file1 = campaign((j) => { j.variants = zeros.map((v) => ({ ...v, set: v.id, patch: [] })); });
  const fit = (arms, rampage) => { const r = S.fitRun(runOf({ arms, rampage, variants: ['all', 'old', 'plain', 'both'], challenges: ['low-cloud'] }), file1); return [r.run.variants, r.run.challenges, r.dropped]; };
  const [v1, c1, d1] = fit('breakthrough', 0);
  assert.deepEqual([v1, c1], [['all', 'plain'], ['low-cloud']]);
  assert.equal(d1.length, 2);
  const [v2, c2, d2] = fit('historic', 2);
  assert.deepEqual([v2, c2], [['all', 'old', 'both'], []]);
  assert.ok(d2.some((x) => x.includes('low-cloud')) && d2.some((x) => x.includes('plain')), d2.join());
});
test('一種玩法都用不到的變化要擋；某一種玩法整組都抽不到只列出來', () => {
  const use = (v) => (j) => { j.variants = [{ id: 'x', patch: [], ...v }]; };
  assert.deepEqual(bad(use({ rampage: [0] })), []);
  assert.ok(said(use({ rampage: [0] })).some((x) => x.level === 'info' && /variants/.test(x.path)));
});
