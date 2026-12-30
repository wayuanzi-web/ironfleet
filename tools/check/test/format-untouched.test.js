// 開戰前選的天氣、時間不可以動到什麼（engine/schema/checks/untouched.js）：每一格都列了、敵人變少的每一種寫法、
// 星星讀得到的每一格、准動的不擋；選的最後套。寫錯的樣本在 packs/_fake/bad/weather.json。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { KEEP, limitOf } = require('../../../engine/schema/checks/untouched.js');
const { open, checkOne } = require('../format/pack.js');
const { json } = require('../lib.js');
const ROOT = path.join(__dirname, '../../..');
const FULL = 'packs/_fake/campaigns/full-fields.json';
const SEA = 'packs/_fake/campaigns/mixed-sea.json';
const words = { text: 'full-fields.time.moon', brief: 'full-fields.time.moon.brief', word: 'full-fields.time.moon.word' };
const file = (f, make) => { const j = json(ROOT, f); make?.(j); return j; };
const said = (j, f) => checkOne(open(ROOT, { over: { [f]: j } }), f).report.list.filter((x) => x.level === 'bad');
const D = 'segments.day-strike';
const day = (j) => j.segments.find((s) => s.id === 'day-strike');
/** 日間那一段加一筆天氣，回傳它被擋的每一句。make＝先改原文；原文自己不可以有錯，不然擋的不是天氣 */
function put(patch, make, set = 'weather') {
  const before = said(file(SEA, make), SEA).filter((x) => !/variants/.test(x.path));
  assert.deepEqual(before.map((x) => `${x.path} ${x.say}`), [], '原文就有錯');
  const j = file(SEA, make);
  j.variants = [...(j.variants ?? []), { id: 'x', set, by: 'player', ...words, patch }];
  return said(j, SEA).filter((x) => x.path.startsWith('variants.x.patch')).map((x) => x.say);
}
const stops = (say, patch, make) => { const got = put(patch, make); assert.ok(got.some((x) => say.test(x)), `${JSON.stringify(patch)}：${got.join('／') || '沒有擋'}`); };
const passes = (patch, make) => assert.deepEqual(put(patch, make), [], JSON.stringify(patch));

test('欄位表的每一格都決定了天氣能不能動', () => {
  const { OBJECTS, ACTIONS } = S;
  for (const [table, keep] of Object.entries(KEEP)) assert.deepEqual(Object.keys(keep).sort(), Object.keys(table === '動作' ? ACTIONS : OBJECTS[table]).sort(), table);
});

const kites = { id: 'kites', side: 'red', unit: '_fake.needle', count: 4, at: [0, 9000], hdg: 180, alt: 500, enter: 'event', order: { do: 'attack', target: 'pilot' } };
/** 等時間表叫的一隊 */
const called = (when, more) => (j) => { day(j).groups.push(kites); day(j).events = [{ id: 'come', when, do: { spawn: 'kites' } }, ...(more ?? [])]; };
const launch = { do: 'launch', group: 'kites', count: 4, then: { do: 'goto', at: [0, -14000] } };
const carrier = (j) => { day(j).groups.push(kites); day(j).groups.find((g) => g.id === 'flag').order = launch; };

test('敵人變少：命令不放了、少放、背景轉成真的少了、放的人改聽別的命令，都擋', () => {
  const flag = `${D}.groups.flag.order`;
  stops(/敵人總數.*kites（放出 4）/, [{ set: flag, to: launch.then }], carrier);
  stops(/敵人總數.*kites（放出 1）/, [{ set: `${flag}.count`, to: 1 }], carrier);
  stops(/敵人總數.*flag 的命令/, [{ set: `${D}.events`, to: [{ id: 'turn', when: { t: 1 }, do: { order: 'flag', to: launch.then } }] }], carrier);
  // 命令寫在時間表裡的也算
  const later = (j) => { day(j).groups.push(kites); day(j).events = [{ id: 'fly', when: { t: 20 }, do: { order: 'flag', to: launch } }]; };
  stops(/敵人總數/, [{ set: `${D}.events.fly.do.to.count`, to: 2 }], later);
  stops(/敵人總數.*kites.*第 99999 秒/, [{ set: `${D}.events.fly.when`, to: { t: 99999 } }], later);
  const far = (j) => { day(j).groups.push({ ...kites, id: 'far', enter: 'start', presence: 'backdrop', promote: { withinM: 3000, max: 3 } }); day(j).events = [{ id: 'near', when: { t: 30 }, do: { promote: 'far', count: 3 } }]; };
  stops(/敵人總數.*far（背景換成真的 1）/, [{ set: `${D}.events.near.do.count`, to: 1 }], far);
  stops(/敵人總數.*far\.promote/, [{ set: `${D}.groups.far.promote.max`, to: 1 }], far);
  // 放的時候換一個時刻、放完換去別的地方，都可以
  passes([{ set: `${flag}.then`, to: { do: 'goto', at: [5000, 0] } }], carrier);
  passes([{ set: `${D}.events.fly.when`, to: { t: 90 } }], later);
  // 數量搬家也算：輸贏點名的是哪一隊有幾個
  stops(/敵人總數.*groups\.ring/, [{ set: `${D}.groups.ring.count`, to: 5 }, { set: `${D}.groups.cap.count`, to: 3 }]);
});

test('進場時間：早到、晚一點到可以；快打完才到、不一定會來，都擋', () => {
  const when = `${D}.events.come.when`;
  // 無雙 2 倍最短，600 秒，最少留 60 秒；無雙關照任務的 900 秒
  for (const t of [0, 5, 60, 540]) passes([{ set: when, to: { t } }], called({ t: 40 }));
  for (const t of [541, 99999]) stops(/敵人總數.*kites 最晚第 \d+ 秒才到，這一場最晚打到第 600 秒/, [{ set: when, to: { t } }], called({ t: 40 }));
  assert.equal(put([{ set: when, to: { t: 840 } }], called({ t: 40 })).some((x) => /第 900 秒/.test(x)), false);
  stops(/最晚第 841 秒才到，這一場最晚打到第 900 秒/, [{ set: when, to: { t: 841 } }], called({ t: 40 }));
  const unsure = { sink: { group: 'flag', atLeast: 1 } };
  stops(/敵人總數.*kites 改成不一定會來/, [{ set: when, to: unsure }], called({ t: 40 }));
  stops(/不一定會來/, [{ set: when, to: { all: [{ t: 10 }, unsure] } }], called({ t: 40 }));
  passes([{ set: when, to: { any: [{ t: 60 }, unsure] } }], called({ t: 40 }));
  stops(/第 9000 秒/, [{ set: when, to: { any: [{ t: 9000 }, unsure] } }], called({ t: 40 }));
  // 原本就看條件的：可以改秒數，不可以換條件；換成一定會來的可以
  const both = { all: [{ t: 60 }, unsure] };
  passes([{ set: when, to: { all: [{ t: 90 }, unsure] } }], called(both));
  stops(/秒數改成 9000/, [{ set: when, to: { all: [{ t: 9000 }, unsure] } }], called(both));
  stops(/換了進場的條件/, [{ set: when, to: { all: [{ t: 60 }, { sink: { group: 'ring', atLeast: 4 } }] } }], called(both));
  passes([{ set: when, to: { t: 60 } }], called(both));
  // 從別的事件起算：推遲的是那個事件，也看得到
  const chain = called({ t: { sec: 20, after: 'rain' } }, [{ id: 'rain', when: { t: 30 }, do: { env: { visibilityKm: 5 } } }]);
  passes([{ set: `${D}.events.rain.when`, to: { t: 100 } }], chain);
  stops(/最晚第 9020 秒/, [{ set: `${D}.events.rain.when`, to: { t: 9000 } }], chain);
  // 原本就很晚的照舊，不算到天氣頭上
  passes([{ set: `${D}.env.sea`, to: 2 }], called({ t: 2000 }));
});

test('上限照收場、限時的輸贏、無雙的場長算；都沒有就用無雙的那個數', () => {
  const at = (make, rampage = 0) => { const j = file(SEA, make); const ch = j.chains.find((c) => c.id === 'air-modern'); return limitOf(j, day(j), ch, { arms: 'breakthrough', rampage }); };
  const no = (j) => { delete day(j).roles.pilot.goal.common.lose; };
  assert.deepEqual([at(), at(null, 2), at(null, 3)], [900, 600, 900]);
  assert.deepEqual([at(no), at(no, 2), at(no, 3)], [600, 600, 900]);
  assert.equal(at((j) => { day(j).endWhen = { any: [{ sink: { group: 'flag' } }, { t: 480 }] }; }), 480);
  assert.equal(at((j) => { day(j).events = [{ id: 'over', when: { t: 300 }, do: { end: 'lose' } }]; }), 300);
  assert.equal(at((j) => { day(j).events = [{ id: 'over', when: { t: 300 }, do: { end: true, ask: true } }]; }), 900);
  assert.equal(at((j) => { day(j).roles.pilot.goal.common.win = { all: [{ sink: { group: 'flag', within: 400 } }] }; }), 400);
  assert.equal(at((j) => { no(j); delete j.rampage.failAfterSec; }), 600);
});

test('走廊來的：晚到、排得太開，也一樣', () => {
  const make = (j) => {
    day(j).world.anchors.lane_in = { line: [[0, 20000], [0, 9000]] };
    const { at, enter, ...rest } = kites;
    day(j).groups.push({ ...rest, speed: 100 });
    day(j).lanes = [{ id: 'in', path: '@lane_in', altM: [500], waves: [{ group: 'kites', arriveAt: 110, spacingM: 200, targets: ['ally'] }] }];
  };
  const lanes = (more) => { const j = file(SEA, make); const [l] = day(j).lanes; return [{ set: `${D}.lanes`, to: [{ ...l, waves: [{ ...l.waves[0], ...more }] }] }]; };
  passes(lanes({ spacingM: 300 }), make);
  stops(/敵人總數.*kites 最晚第 3110 秒/, lanes({ spacingM: 100000 }), make);
  stops(/敵人總數/, [{ set: `${D}.lanes`, to: [] }], make);
});

test('敵人還在、等於沒有的：沒彈、不開火、開場就壞、中途斷電、進攻名額改掉、放到戰場外面，都擋', () => {
  for (const [patch, say] of [
    [[{ set: `${D}.groups.ring.initial`, to: { ammo: 0 } }], /武器與傷況.*ring\.initial/], [[{ set: `${D}.groups.cap.loadout`, to: 'mixed' }], /武器與傷況.*cap\.loadout/],
    [[{ set: `${D}.groups.ring.initial`, to: { members: { destroyed: 4 } } }], /武器與傷況/], [[{ set: `${D}.groups.ring.discipline`, to: { holdUntilM: 0 } }], /武器與傷況/],
    [[{ set: `${D}.events`, to: [{ id: 'dark', when: { t: 1 }, do: { power: 'flag', to: 'off' } }] }], /武器與傷況.*power/],
    [[{ set: 'byDifficulty', to: { normal: { ai: { attackers: { air: 0, ship: 0 } } } } }], /難度/], [[{ set: `${D}.budget`, to: [{ item: 'attackers.air', to: 0, why: '天氣' }] }], /同時進攻的名額/],
    [[{ set: `${D}.rampage.attackersScale`, to: 1 }], /敵人總數/], [[{ set: 'sinkTuning', to: { breakthrough: { flag: { clockScale: 9 } } } }], /船多難沉/],
    [[{ set: `${D}.groups.cap.at`, to: [0, 500000] }], /放到戰場外面/], [[{ set: `${D}.groups.ring.unit`, to: '_fake.needle' }, { set: `${D}.groups.ring.alt`, to: 900 }], /ring\.unit/],
  ]) stops(say, patch);
});

test('星星讀得到的每一格：近身規則、玩法零件、返航點、合稱、範圍、起算的事件，改了都擋', () => {
  stops(/輸贏條件.*passRule/, [{ set: `${D}.roles.pilot.passRule`, to: { inM: 30000, outM: 40000, passes: 1, hits: 1, mainHitsBeforeSinking: 0 } }]);
  stops(/輸贏條件.*passRule/, [{ set: `${D}.roles.pilot.passRule.inM`, to: 3000 }]);
  stops(/輸贏條件.*day-strike\.play/, [{ set: `${D}.play`, to: 'air' }]);
  stops(/輸贏條件.*pilot\.play/, [{ set: `${D}.roles.pilot.play`, to: 'air' }]);
  stops(/輸贏條件.*home/, [{ set: `${D}.roles.pilot.home`, to: 'ally' }]);
  stops(/輸贏條件.*bar/, [{ set: `${D}.roles.pilot.bar.show.hit.atLeast`, to: 1 }]);
  stops(/輸贏條件.*sets/, [{ set: `${D}.sets`, to: { few: ['cap'] } }]);
  stops(/輸贏條件.*badges/, [{ set: 'badges', to: [{ id: 'b', text: 'badge.b', when: { win: true } }] }]);
  stops(/地圖.*area_cap/, [{ set: `${D}.world.anchors.area_cap.r`, to: 9000 }]);
  stops(/地圖.*radiusKm/, [{ set: `${D}.world.radiusKm`, to: 60 }]);
  stops(/玩家武器.*fuelRule/, [{ set: `${D}.roles.pilot.fuelRule`, to: 'on' }]);
  stops(/年份.*date/, [{ set: 'date', to: '1944-06-01' }]);
  stops(/輸贏條件.*flag\.unit/, [{ set: `${D}.groups.flag.unit`, to: '_fake.second-iron' }]);
  // 任務點名的自己人也算；沒點名的不管
  const guard = (j) => { day(j).roles.pilot.goal.breakthrough.stars[1] = { protect: { group: 'ally', atLeast: 'all' } }; };
  stops(/輸贏條件.*groups\.ally（green）從 2 變 1/, [{ set: `${D}.groups.ally.count`, to: 1 }], guard);
  passes([{ set: `${D}.groups.ally.count`, to: 1 }]);
  // 限時從某個事件起算，那個事件不可以改時刻
  const from = (j) => { day(j).events = [{ id: 'rain', when: { t: 30 }, do: { env: { visibilityKm: 5 } } }]; day(j).roles.pilot.goal.breakthrough.stars[1] = { hit: { group: 'flag', within: 60, after: 'rain' } }; };
  stops(/輸贏條件.*events\.rain/, [{ set: `${D}.events.rain.when`, to: { t: 90 } }], from);
  passes([{ set: `${D}.events.rain.do.env.visibilityKm`, to: 3 }], from);
});

test('天氣該做的都不擋：雲、浪、風、雨區、潮位、敵人的位置、航向、隊形、警覺、命令，多放一個接點', () => {
  passes([
    { set: `${D}.env.sea`, to: 5 }, { set: `${D}.env.visibilityKm`, to: 6 }, { set: `${D}.env.wind`, to: [[0, 90, 14]] }, { set: `${D}.env.time`, to: '21:00' }, { set: `${D}.env.moon`, to: 0.1 },
    { set: `${D}.world.tideM`, to: 1 }, { set: `${D}.world.anchors.area_squall`, to: { at: [0, 3000], r: 1500 } }, { set: `${D}.areas`, to: [{ id: 'r', kind: 'rain', at: '@area_squall', radiusM: 1500 }] },
    { set: `${D}.events`, to: [{ id: 'worse', when: { t: 120 }, do: { env: { visibilityKm: 3 } } }, { id: 'lamps', when: { t: 5 }, do: { light: 'flag', to: 'on', what: 'searchlight' } }] },
    { set: `${D}.groups.ring.at`, to: [500, 9500] }, { set: `${D}.groups.ring.hdg`, to: 200 }, { set: `${D}.groups.ring.formation.spacingM`, to: 2000 }, { set: `${D}.groups.cap.alert`, to: 'suspicious' },
    { set: `${D}.groups.cap.order`, to: { do: 'escort', target: 'flag' } }, { set: `${D}.roles.pilot.start.alt`, to: 1200 },
  ]);
});

test('選的天氣最後套：寫在抽籤的前面、紀錄裡的先後反過來，選了什麼雲就是什麼雲', () => {
  const cloud = (baseM) => [{ set: 'segments.all.env.cloud', to: { cover: 0.3, baseM, topM: baseM + 600 } }];
  const v = (id, baseM, more) => ({ id, ...more, patch: cloud(baseM) });
  const low = v('low', 700, { set: 'weather', by: 'player', ...words });
  const drawn = v('drawn', 1500, { set: 'mood' });
  const base = (variants, ids, more) => S.expand(file(FULL, (j) => { j.variants = variants; Object.assign(j, more); }), S.pickOf('one', 'breakthrough', 0, { variants: ids })).file.segments[0].env.cloud.baseM;
  for (const list of [[low, drawn], [drawn, low]]) for (const ids of [['low', 'drawn'], ['drawn', 'low']]) assert.equal(base(list, ids), 700);
  assert.equal(base([low, drawn], ['drawn']), 1500);
  // 抽到的題目也蓋不掉；難度、挑戰卡照舊在它後面
  const j = file(FULL, (x) => {
    x.variants = [low]; x.challenges = [{ id: 'card', patch: cloud(1100) }];
    x.segments[0].roles.pilot.goal.breakthrough.orders = [{ id: 'q', text: 't', kind: 'k', when: { win: true }, patch: [{ set: 'env.cloud', to: { cover: 0.1, baseM: 1300, topM: 1500 } }] }];
  });
  const at = (more) => S.expand(j, S.pickOf('one', 'breakthrough', 0, { variants: ['low'], ...more })).file.segments[0].env.cloud.baseM;
  assert.deepEqual([at({}), at({ order: 'q' }), at({ challenges: ['card'] })], [700, 700, 1100]);
});
