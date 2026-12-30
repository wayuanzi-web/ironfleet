// 開戰前選的天氣、時間可以改哪些格（engine/schema/checks/untouched.js）：每一格真的改一次、整份不可以換掉、
// 抽籤與選項加的洗不掉、進場與命令不能動、該做的不擋；選的最後套。寫錯的樣本在 packs/_fake/bad/weather.json。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { KEEP, badCells, checkUntouched } = require('../../../engine/schema/checks/untouched.js');
const { applyOne } = require('../../../engine/schema/patch.js');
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

/** 天氣可以改的格子，另外抄一份：上面那張表改了，這裡沒跟著改就紅 */
const MAY = {
  環境: ['time', 'clock', 'moon', 'sea', 'visibilityKm', 'cloud', 'wind'], 世界: ['tideM'], 分隊: ['at', 'hdg', 'alt', 'alert', 'livery', 'name', 'unit'],
  走廊: ['path', 'altM'], 角色: ['livery'], 開始: ['alt'], 動作: ['env', 'area', 'area-off', 'light', 'report', 'fx'], 戰役檔: [], 段: [],
};
const { OBJECTS, ACTIONS } = S;
const cellsOf = (table) => Object.keys(table === '動作' ? ACTIONS : OBJECTS[table]);
test('欄位表的每一格都決定了天氣能不能動', () => {
  assert.deepEqual(Object.keys(KEEP).sort(), Object.keys(MAY).sort());
  for (const [table, keep] of Object.entries(KEEP)) assert.deepEqual(Object.keys(keep).sort(), cellsOf(table).sort(), table);
});
test('一格一格真的改一次：可以改的只有那幾格，其他每一格都擋', () => {
  const lane = { id: 'in', path: '@lane_in', altM: [500], waves: [{ group: 'kites', arriveAt: 110, targets: ['ally'] }] };
  const at = { 戰役檔: '', 段: `${D}.`, 環境: `${D}.env.`, 世界: `${D}.world.`, 分隊: `${D}.groups.ring.`, 走廊: `${D}.lanes.in.`, 角色: `${D}.roles.pilot.`, 開始: `${D}.roles.pilot.start.` };
  const j = file(SEA, (x) => { day(x).lanes = [lane]; });
  for (const [table, base] of Object.entries(at)) for (const cell of cellsOf(table)) for (const x of [{ set: base + cell, to: 'x' }, { remove: base + cell }]) {
    const stopped = badCells(j, { set: 'weather', patch: [x] }).length;
    assert.equal(stopped, MAY[table].includes(cell) ? 0 : 1, JSON.stringify(x));
  }
  // 只看路徑過了，套完再比一次也要看得到：直接改展開後的那一份
  const ch = j.chains.find((c) => c.id === 'air-modern');
  const v = { id: 'x', set: 'weather', patch: [] };
  for (const [table, base] of Object.entries(at)) for (const cell of cellsOf(table)) {
    if (KEEP[table][cell] === '*') continue;
    const [a, b] = [0, 1].map(() => { const c = JSON.parse(JSON.stringify(j)); c.variants = [v]; return c; });
    assert.equal(applyOne(b, { set: base + cell, to: table === '戰役檔' && Array.isArray(b[cell]) ? [...b[cell], { id: 'more' }] : cell === 'path' ? '@lane_x' : cell === 'at' ? [0, 1] : 7 }), null);
    if (table === '段' && cell === 'id' || table === '戰役檔' && cell === 'chains') continue;
    const report = S.makeReport();
    checkUntouched(a, b, ch, { arms: 'breakthrough' }, 'x', {}, () => [], report);
    assert.equal(report.list.length > 0, !MAY[table].includes(cell), `${table}.${cell} ${JSON.stringify(report.list)}`);
  }
  // 時間表：每一種動作，加一件、改原有的一件、把時刻往後推
  for (const act of cellsOf('動作')) {
    const said1 = (more, change) => { const [a, b] = [0, 1].map(() => { const c = JSON.parse(JSON.stringify(j)); c.variants = [v]; day(c).events = [...more]; return c; }); change(day(b)); const report = S.makeReport(); checkUntouched(a, b, ch, { arms: 'breakthrough' }, 'x', {}, () => [], report); return report.list.length > 0; };
    const e = { id: 'e', when: { t: 30 }, do: { [act]: 'x' } };
    const no = !MAY.動作.includes(act);
    assert.equal(said1([], (X) => X.events.push(e)), no, `加 ${act}`);
    assert.equal(said1([e], (X) => { X.events = []; }), no, `拿掉 ${act}`);
    assert.equal(said1([e], (X) => { X.events[0] = { ...e, when: { t: 90 } }; }), no, `推遲 ${act}`);
    assert.equal(said1([e], (X) => { X.events[0] = { ...e, do: { [act]: 'y' } }; }), no, `改 ${act}`);
    assert.equal(said1([{ ...e, do: [{ env: { sea: 3 } }, { [act]: 'x' }] }], (X) => { X.events[0] = { ...e, do: [{ env: { sea: 5 } }, { [act]: 'x' }] }; }), false, `${act} 旁邊的天氣`);
  }
});
test('整隊、整張清單、整份環境都不可以換掉，就算裡面一樣', () => {
  for (const [path, of] of [['groups', (d) => d.groups], ['groups.ring', (d) => d.groups[1]], ['roles.pilot', (d) => d.roles.pilot], ['roles.pilot.start', (d) => d.roles.pilot.start], ['env', (d) => d.env], ['world', (d) => d.world], ['world.anchors', (d) => d.world.anchors], ['events', () => []], ['areas', () => []], ['lanes', () => []]]) stops(/要一格一格改，不可以整個換掉/, [{ set: `${D}.${path}`, to: of(day(file(SEA))) }]);
  stops(/整個換掉/, [{ set: D, to: day(file(SEA)) }]);
  stops(/敵人總數/, [{ add: `${D}.groups`, item: { ...kites, id: 'more' } }]);
  stops(/敵人總數/, [{ remove: `${D}.groups.cap` }]);
});

const kites = { id: 'kites', side: 'red', unit: '_fake.needle', count: 4, at: [0, 9000], hdg: 180, alt: 500, enter: 'event', order: { do: 'attack', target: 'pilot' } };
const rain = { id: 'rain', when: { t: 30 }, do: { env: { visibilityKm: 5 } } };
/** 等時間表叫的一隊 */
const called = (when, more) => (j) => { day(j).groups.push(kites); day(j).events = [{ id: 'come', when, do: { spawn: 'kites' } }, ...(more ?? [])]; };

test('抽籤、選項加上去的敵人，天氣洗不掉：一格一格改，疊起來還在；別層疊上去的錯也看得到', () => {
  const luck = [{ set: `${D}.groups.ring.count`, to: 6 }, { add: `${D}.groups`, item: kites }, { add: `${D}.events`, item: { id: 'come', when: { t: 60 }, do: { spawn: 'kites' } } }];
  const make = (patch) => file(SEA, (j) => { j.variants = [{ id: 'luck', set: 'mood', patch: luck }, { id: 'x', set: 'weather', by: 'player', ...words, patch }]; });
  const ok = make([{ set: `${D}.groups.ring.alert`, to: 'suspicious' }, { add: `${D}.events`, item: rain }, { add: `${D}.areas`, item: { id: 'r', kind: 'rain', at: [0, 3000], radiusM: 1500 } }]);
  assert.deepEqual(said(ok, SEA).filter((x) => x.path.startsWith('variants.x')), []);
  const got = day(S.expand(ok, S.pickOf('air-modern', 'breakthrough', 0, { variants: ['x', 'luck'] })).file);
  assert.deepEqual([got.groups.find((g) => g.id === 'ring').count, got.groups.some((g) => g.id === 'kites'), got.events.map((e) => e.id)], [6, true, ['come', 'rain']]);
  // 審核找到的那一種寫法
  const ring = { ...day(file(SEA)).groups.find((g) => g.id === 'ring'), alert: 'suspicious' };
  const washed = said(make([{ set: `${D}.groups.ring`, to: ring }, { set: `${D}.events`, to: [] }]), SEA).filter((x) => x.path.startsWith('variants.x.patch'));
  assert.equal(washed.length, 2);
  // 抽籤給敵機換了飛不高的機型：天氣單獨看可以，疊起來超過它飛得到的
  const low = file(SEA, (j) => { j.variants = [{ id: 'luck', set: 'mood', patch: [{ set: `${D}.groups.cap.unit`, to: '_fake.old-swan' }] }, { id: 'x', set: 'weather', by: 'player', ...words, patch: [{ set: `${D}.groups.cap.alt`, to: 9000 }] }]; });
  assert.match(said(low, SEA).filter((x) => x.path.startsWith('variants.x')).map((x) => x.say).join(), /_fake\.old-swan 飛得到的 7000/);
});

test('進場的時刻、條件、放什麼，一格都不可以動；從天氣起算的，那場天氣的時刻也不可以動', () => {
  const when = `${D}.events.come.when`;
  for (const to of [{ t: 0 }, { t: 41 }, { t: 99999 }, { sink: { group: 'flag', atLeast: 1 } }]) stops(/敵人什麼時候來.*events\.come/, [{ set: when, to }], called({ t: 40 }));
  stops(/敵人什麼時候來/, [{ remove: `${D}.events.come` }], called({ t: 40 }));
  stops(/敵人什麼時候來/, [{ add: `${D}.events`, item: { id: 'near', when: { t: 5 }, do: { promote: 'ally' } } }]);
  stops(/命令/, [{ add: `${D}.events`, item: { id: 'turn', when: { t: 1 }, do: { order: 'flag', to: { do: 'withdraw' } } } }]);
  stops(/命令/, [{ set: `${D}.groups.ring.order`, to: { do: 'withdraw' } }]);
  stops(/命令/, [{ set: `${D}.groups.ring.speed`, to: 0 }]);
  // 隔著一件天氣也算
  const chain = called({ t: { sec: 20, after: 'fog' } }, [{ id: 'fog', when: { t: { sec: 10, after: 'rain' } }, do: { env: { visibilityKm: 4 } } }, rain]);
  for (const id of ['fog', 'rain']) stops(/起算/, [{ set: `${D}.events.${id}.when`, to: { t: 100 } }], chain);
  passes([{ set: `${D}.events.rain.do.env.visibilityKm`, to: 3 }], chain);
  passes([{ set: `${D}.events.rain.when`, to: { t: 100 } }], called({ t: 40 }, [rain]));
  passes([{ remove: `${D}.events.rain` }], called({ t: 40 }, [rain]));
});

test('位置放到戰場外面、比飛得到的還高，都擋：分隊、走廊同一條規則；原本就這樣的照舊', () => {
  const lane = (line) => (j) => {
    Object.assign(day(j).world.anchors, { lane_in: { line }, lane_far: { line: [[0, 90000], [0, 9000]] } });
    const { at, enter, ...rest } = kites;
    day(j).groups.push({ ...rest, speed: 100 });
    day(j).lanes = [{ id: 'in', path: '@lane_in', altM: [500], waves: [{ group: 'kites', arriveAt: (line[0][1] - 9000) / 100, spacingM: 200, targets: ['ally'] }] }];
  };
  const path = `${D}.lanes.in.path`;
  const near = lane([[0, 20000], [0, 9000]]);
  stops(/lanes\.in\.path 放到戰場外面/, [{ set: path, to: '@lane_far' }], near);
  stops(/lanes\.in\.path 放到戰場外面/, [{ set: path, to: [[0, 90000], [0, 9000]] }], near);
  passes([{ set: path, to: [[2000, 20000], [0, 9000]] }], near);
  passes([{ set: path, to: '@lane_far' }], lane([[0, 95000], [0, 9000]]));
  stops(/altM.*10000 公尺/, [{ set: `${D}.lanes.in.altM`, to: [90000] }], near);
  passes([{ set: `${D}.lanes.in.altM`, to: [2500] }], near);
  stops(/敵人什麼時候來/, [{ set: `${D}.lanes.in.waves.0.arriveAt`, to: 1200 }], near);
  stops(/groups\.cap\.at 放到戰場外面/, [{ set: `${D}.groups.cap.at`, to: [0, 500000] }]);
  stops(/cap\.alt.*飛得到/, [{ set: `${D}.groups.cap.alt`, to: 90000 }]);
  stops(/start\.alt.*飛得到/, [{ set: `${D}.roles.pilot.start.alt`, to: 90000 }]);
  stops(/玩家從哪裡開始/, [{ set: `${D}.roles.pilot.start.at`, to: [0, 200000] }]);
});

test('換同一類的另一型：只算有幾個的可以；點名某型、算噸數、看分區、載什麼、要放飛機的擋', () => {
  const cap = [{ set: `${D}.groups.cap.unit`, to: '_fake.dash' }];
  // 樣本的無雙要清掉 ring 和 cap 的八成：只算有幾個
  passes(cap);
  const star = (c) => (j) => { day(j).roles.pilot.goal.breakthrough.stars[1] = c; };
  passes(cap, star({ 'shoot-down': { group: 'cap', atLeast: 2 } }));
  passes(cap, star({ hit: { group: 'cap', by: 'player', atLeast: 2 } }));
  stops(/cap\.unit.*hit 要看它是哪一型/, cap, star({ hit: { group: 'cap', part: 'wingL', atLeast: 1 } }));
  stops(/cap\.unit.*disabled/, cap, star({ disabled: { group: 'cap', what: 'guns', atLeast: 1 } }));
  stops(/cap\.unit.*tonnage/, cap, star({ tonnage: { atLeast: 1000 } }));
  stops(/cap\.unit.*點了它的名/, cap, (j) => { day(j).ceaseFire = { group: 'cap', table: [[0, 0], [100, 1]] }; });
  stops(/輸贏條件.*flag\.unit/, [{ set: `${D}.groups.flag.unit`, to: '_fake.second-iron' }]);
  stops(/敵人總數.*從 ship 換成 air/, [{ set: `${D}.groups.ring.unit`, to: '_fake.needle' }, { set: `${D}.groups.ring.alt`, to: 900 }]);
  const carrier = (j) => { day(j).groups.push(kites); day(j).groups.find((g) => g.id === 'ring').order = { do: 'launch', group: 'kites', count: 4, then: { do: 'escort', target: 'flag' } }; };
  stops(/ring\.unit.*要放飛機/, [{ set: `${D}.groups.ring.unit`, to: '_fake.second-iron' }], carrier);
});

test('天氣該做的都不擋：雲、浪、風、時刻、月光、雨區、雲洞、潮位、途中變天、探照燈、敵人的位置與警覺', () => {
  passes([
    { set: `${D}.env.sea`, to: 5 }, { set: `${D}.env.visibilityKm`, to: 6 }, { set: `${D}.env.wind`, to: [[0, 90, 14]] }, { set: `${D}.env.time`, to: '21:00' }, { set: `${D}.env.moon`, to: 0.1 }, { set: `${D}.env.cloud`, to: { cover: 0.5, baseM: 900, topM: 1700 } },
    { set: `${D}.world.tideM`, to: 1 }, { set: `${D}.world.anchors.area_squall`, to: { at: [0, 3000], r: 1500 } },
    { add: `${D}.areas`, item: { id: 'r', kind: 'rain', at: '@area_squall', radiusM: 1500 } }, { add: `${D}.areas`, item: { id: 'gap', kind: 'cloud-hole', at: [0, 9000], radiusM: 900 } },
    { add: `${D}.events`, item: { id: 'worse', when: { t: 120 }, do: { env: { visibilityKm: 3 } } } }, { add: `${D}.events`, item: { id: 'lamps', when: { t: 5 }, do: { light: 'flag', to: 'on', what: 'searchlight' } } },
    { set: `${D}.groups.ring.at`, to: [500, 9500] }, { set: `${D}.groups.ring.hdg`, to: 200 }, { set: `${D}.groups.cap.alt`, to: 1500 }, { set: `${D}.groups.cap.alert`, to: 'suspicious' }, { set: `${D}.roles.pilot.start.alt`, to: 1200 },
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
