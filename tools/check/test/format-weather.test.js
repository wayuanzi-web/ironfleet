// 天氣與時間（docs/plans/06-weather.md 第 13 節）：一組只有一個、玩家選了就不抽、什麼不可以動、雲的規矩、三位數的能力編號。
// 寫錯的樣本在 packs/_fake/bad/weather.json。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const caps = require('../caps.js');
const { open, checkOne } = require('../format/pack.js');
const { json } = require('../lib.js');
const ROOT = path.join(__dirname, '../../..');
const FULL = 'packs/_fake/campaigns/full-fields.json';
const SEA = 'packs/_fake/campaigns/mixed-sea.json';
const file = (f, make) => { const j = json(ROOT, f); make?.(j); return j; };
const said = (f, make) => checkOne(open(ROOT, { over: { [f]: file(f, make) } }), f).report.list;
const about = (list, id) => list.filter((x) => x.path.startsWith(`variants.${id}`) && x.level !== 'info').map((x) => `${x.path} ${x.say}`);
const words = { text: 'full-fields.time.moon', brief: 'full-fields.time.moon.brief', word: 'full-fields.time.moon.word' };
const pick = (id, set, patch, more) => ({ id, set, by: 'player', ...words, ...more, patch });
const rolls = (...l) => () => l.shift();

test('挑變化：一組只有一個；玩家選了那一組就不抽，別組抽到的不會跟著變', () => {
  const file1 = { variants: [
    { id: 'east', set: 'weather', weight: 3 }, { id: 'west', set: 'weather', weight: 1 }, { id: 'clear', set: 'weather', by: 'player' }, { id: 'storm', set: 'weather', by: 'player' },
    { id: 'day', set: 'time' }, { id: 'night', set: 'time', by: 'player' },
    { id: 'a', set: 'mood' }, { id: 'b', set: 'mood' }, { id: 'alone' }, { id: 'era', by: 'player' },
  ] };
  const draw = (o) => S.drawVariants(file1, o).variants;
  assert.deepEqual(draw({ roll: rolls(0, 0, 0, 0, 0) }), ['east', 'day', 'a', 'alone']);
  assert.deepEqual(draw({ roll: rolls(0.75, 0.99, 0.5, 0.99, 0) }), ['west', 'day', 'b', 'alone']);
  assert.deepEqual(draw({ roll: rolls(0.7499, 0, 0.4999, 0, 0) }), ['east', 'day', 'a', 'alone']);
  // 選了天氣：天氣那一組就是它，後面幾組用的還是同一個亂數
  for (const chosen of [['storm'], ['storm', 'night'], ['storm', 'clear']]) {
    const got = draw({ chosen, roll: rolls(0.75, 0.99, 0.5, 0.99, 0) });
    assert.deepEqual(got, ['storm', chosen[1] === 'night' ? 'night' : 'day', 'b', 'alone']);
  }
  assert.deepEqual(draw({ chosen: ['era'], roll: rolls(0, 0, 0, 0, 0) }).at(-1), 'era');
  // 不認得的、不是給玩家選的，當成沒選
  const odd = (chosen) => S.drawVariants(file1, { chosen, roll: rolls(0, 0, 0, 0, 0) });
  assert.deepEqual(odd(['none', 'west']), { variants: ['east', 'day', 'a', 'alone'], dropped: ['變化 none，這一場沒有', '變化 west，不是給玩家選的'] });
  assert.deepEqual(odd(['storm', 'clear', 'storm']), { variants: ['storm', 'day', 'a', 'alone'], dropped: ['變化 clear，和 storm 同一組'] });
  assert.deepEqual(S.drawVariants({}, { chosen: ['x'], roll: () => 0 }), { variants: [], dropped: ['變化 x，這一場沒有'] });
});
test('挑變化：同一個種子每次都一樣，不碰系統亂數；不同的種子每一種都抽得到，比例照權重', async () => {
  const { stream, next } = await import('../../../engine/core/rng.js');
  const j = { variants: [{ id: 'a', set: 'weather', weight: 3 }, { id: 'b', set: 'weather' }, { id: 'c', set: 'time' }, { id: 'd', set: 'time' }] };
  const of = (seed, chosen) => { const r = stream(seed, 'variants'); return S.drawVariants(j, { chosen, roll: () => next(r) }).variants.join(); };
  const old = Math.random;
  Math.random = () => { throw new Error('用了系統亂數'); };
  try {
    const n = {};
    for (let seed = 1; seed <= 2000; seed++) { const x = of(seed); assert.equal(of(seed), x); n[x] = (n[x] ?? 0) + 1; }
    assert.deepEqual(Object.keys(n).sort(), ['a,c', 'a,d', 'b,c', 'b,d']);
    const a = (n['a,c'] + n['a,d']) / 2000;
    assert.ok(a > 0.7 && a < 0.8, `a 抽到 ${a}`);
  } finally { Math.random = old; }
});
test('挑變化：第幾次玩固定用哪一個；權重 0 的抽不到；玩家選的比固定的優先', () => {
  const j = { variants: [{ id: 'east', set: 'weather' }, { id: 'west', set: 'weather', first: 1 }, { id: 'north', set: 'weather', first: 2, weight: 0 }, { id: 'clear', set: 'weather', by: 'player', first: 3 }] };
  const at = (times, r, chosen) => S.drawVariants(j, { times, chosen, roll: () => r }).variants[0];
  assert.deepEqual([at(undefined, 0), at(1, 0), at(2, 0), at(3, 0), at(3, 0.999)], ['west', 'west', 'north', 'east', 'west']);
  assert.equal(at(1, 0, ['clear']), 'clear');
  assert.deepEqual(S.drawVariants({ variants: [{ id: 'x', weight: 0 }] }, { roll: () => 0 }).variants, []);
});
test('讀存檔：紀錄裡同一組有兩個，只留前面那一個，並且說出來', () => {
  const B = S.openCampaign((f) => open(ROOT).read(f.replace(/^modes\//, 'packs/_fake/modes/')), '_fake.full-fields', ['common']);
  const slots = { factor: 1, ship: 12, air: 24, vehicle: 12, fixed: 24, squad: 12, attackers: { air: 6, ship: 4, fixed: 8, vehicle: 4 }, inflight: { missile: 16, bomb: 24, torpedo: 8 } };
  const saved = { schema: 1, campaign: B.id, scene: '97甲', chain: 'one', arms: 'breakthrough', rampage: 0, difficulty: 'normal', challenges: [], variants: ['storm', 'plain', 'moon'], pickedOrder: null, path: [{ kind: 'seg', step: 'all', seg: 'all', role: 'pilot', loadout: null, assists: [], seed: 1, slots, restarts: 0, result: null }] };
  const { run, dropped } = S.fitRun(saved, B);
  assert.deepEqual(run.variants, ['storm', 'moon']);
  assert.ok(dropped.includes('變化 plain，和 storm 同一組'), dropped.join());
  // 選的真的進到開場：海況、雲牆、時刻；船搖幾度換成弧度
  const s = S.buildSetup(run, B, { chainState: () => ({ restarts: {}, livesLeft: null, chose: {}, counts: {} }) });
  assert.equal(s.env.sea, 7);
  const wall = s.world.areas.find((a) => a.kind === 'ring');
  assert.deepEqual([wall.radiusM, wall.innerM, wall.topM], [9000, 5000, 6000]);
  const ship = s.tables.units['_fake.odd-iron'];
  assert.deepEqual([ship.sway.maxRad.length, ship.sway.maxDeg, ship.sway.periodSec, ship.seaAim.at(-1)], [7, undefined, 15, 1.3]);
  assert.ok(Math.abs(ship.sway.maxRad[6] - 5 * Math.PI / 180) < 1e-12);
});
test('天氣、時間可以動的：環境、遮蔽區、敵人的位置與警覺都不擋；敵人換一方、多幾個、改成背景都擋', () => {
  const put = (patch) => about(said(FULL, (j) => j.variants.push(pick('x', 'weather', patch))), 'x');
  const G = 'segments.all.groups';
  assert.deepEqual(put([{ set: 'segments.all.env.visibilityKm', to: 4 }, { set: `${G}.eyes.hdg`, to: 90 }, { set: `${G}.eyes.alert`, to: 'suspicious' }, { add: 'segments.all.areas', item: { id: 'r', kind: 'rain', at: '@area_top', radiusM: 2000 } }]), []);
  for (const [patch, say] of [
    [[{ set: `${G}.far.count`, to: 7 }], /敵人總數.*far\.count/], [[{ set: `${G}.dummy.presence`, to: 'backdrop' }], /敵人總數/], [[{ set: `${G}.eyes.side`, to: 'red' }], /敵人總數/],
    [[{ set: 'segments.all.rampage.attackersScale', to: 3 }], /敵人總數：segments\.all\.rampage/],
    [[{ add: 'segments.all.events', item: { id: 'near', when: { t: 5 }, do: { promote: 'far' } } }], /敵人什麼時候來.*near/], [[{ remove: 'segments.all.roles.pilot' }], /玩家可以選的角色/], [[{ set: 'chains.one.steps', to: [{ seg: 'all', roles: ['pilot'], id: 'again' }] }], /路線與輸贏條件/],
    [[{ set: `${G}.eyes.enter`, to: 'event' }], /敵人什麼時候來.*enter/], [[{ set: `${G}.eyes.decoy`, to: true }], /敵人總數.*decoy/], [[{ set: 'segments.all.sets', to: { all: ['main', 'eyes'] } }], /輸贏條件/],
    [[{ set: 'segments.all.roles.pilot.initial', to: { ammo: 0.5 } }], /玩家武器/], [[{ set: 'segments.all.ceaseFire', to: null }], /輸贏條件/],
  ]) assert.ok(put(patch).some((x) => say.test(x)), `${JSON.stringify(patch)}：${put(patch)}`);
  // 少了短名只說一次
  assert.equal(said(FULL, (j) => { delete j.variants.find((v) => v.id === 'storm').text; }).filter((x) => x.path === 'variants.storm.text').length, 1);
  // 自己人的數量也不在可以改的格子裡
  assert.equal(put([{ set: `${G}.swans.count`, to: 2 }]).length, 1);
  // 不是這兩組的變化不管
  assert.deepEqual(about(said(FULL, (j) => j.variants.push({ id: 'x', set: 'mood', patch: [{ set: `${G}.far.count`, to: 7 }] })), 'x'), []);
});
test('雲：八成以上，主要目標 3 公里內、30 秒內要有夠大的洞；本來就這樣的不算到天氣頭上，只提醒', () => {
  const cloud = { cover: 0.8, baseM: 900, topM: 1800 };
  const hole = (at, more) => ({ id: 'gap', kind: 'cloud-hole', at, radiusM: 800, ...more });
  const base = 'segments.day-strike';
  const put = (more, change) => about(said(SEA, (j) => { change?.(j.segments.find((s) => s.id === 'day-strike')); j.variants.push(pick('dark', 'weather', [{ set: `${base}.env.cloud`, to: cloud }, ...more])); }), 'dark').filter((x) => /洞/.test(x));
  const area = (a) => [{ add: `${base}.areas`, item: a }];
  const event = (sec, a) => [{ add: `${base}.events`, item: { id: 'open', when: { t: sec }, do: { area: a } } }];
  // 目標在 [0, 9000]
  assert.equal(put([]).length, 1);
  assert.deepEqual(put(area(hole([0, 11900]))), []);
  assert.equal(put(area(hole([0, 12100]))).length, 1);
  assert.equal(put(area(hole([0, 9000], { radiusM: 700 }))).length, 1);
  assert.equal(put(area(hole([0, 9000], { kind: 'rain' }))).length, 1);
  assert.deepEqual(put(event(30, hole([0, 9000]))), []);
  assert.equal(put(event(31, hole([0, 9000]))).length, 1);
  // 贏的條件裡護著的自己人不算目標：洞在他們頭上沒有用
  const guard = (S) => { for (const k of ['common', 'rampage']) S.roles.pilot.goal[k].win = { all: [{ sink: { group: 'flag', atLeast: 1 } }, { protect: { group: 'ally', atLeast: 1 } }] }; };
  assert.equal(put(area(hole([-7000, -4000])), guard).length, 1);
  // 原文就是八成雲沒洞：提醒在原文那一格，不擋；天氣只換時刻，不算它的
  const list = said(SEA, (j) => { j.segments.find((s) => s.id === 'day-strike').env.cloud = cloud; j.variants.push(pick('dark', 'weather', [{ set: `${base}.env.visibilityKm`, to: 9 }])); });
  assert.deepEqual(about(list, 'dark').filter((x) => /洞/.test(x)), []);
  assert.deepEqual(list.filter((x) => /要放一個洞/.test(x.say)).map((x) => [x.level, x.path]), [['warn', `${base}.env.cloud`]]);
});
test('最難的天氣和最難的時間疊起來再查一次；其他的不互乘', () => {
  const j = file(FULL, (x) => { x.variants.push(pick('fog', 'weather', []), pick('noon', 'time', [{ set: 'segments.all.env.sea', to: 2 }])); });
  const two = S.picksOf(j).filter((x) => x.pick.variants.length > 1);
  assert.deepEqual([...new Set(two.map((x) => x.pick.variants.join()))], ['storm,moon']);
  assert.equal(two.length, 6);
  // 兩兩疊加那一輪：不會同一組出現兩個，也不會同一個出現兩次
  const sets = [...S.mixesOf(j)].map((x) => x.pick.variants.map((id) => j.variants.find((v) => v.id === id).set));
  assert.ok(sets.length && sets.every((l) => new Set(l).size === l.length), JSON.stringify(sets));
  // 各自都對、疊起來才壞：天氣放一塊雨、時間也放一塊同名的
  const rain = (at) => at.map((item) => ({ add: 'segments.all.areas', item }));
  const a = (id, ats) => ({ id, kind: 'rain', at: '@area_top', radiusM: ats });
  const list = said(FULL, (x) => {
    x.variants.find((v) => v.id === 'storm').patch = rain([a('one', 900)]);
    x.variants.find((v) => v.id === 'moon').patch = [{ add: 'segments.all.areas', item: a('one', 800) }];
  });
  assert.ok(list.some((x) => x.level === 'bad'), '疊起來同名沒抓到');
});
test('舊的檔：沒有寫天氣、時間、浪的，不多擋一格，也沒有用到新的三項能力', () => {
  const { walk } = require('../lib.js');
  const { caps: real } = json(ROOT, 'docs/caps.json');
  const fake = ['alpha-1944', 'small-island', 'mixed-sea'].map((n) => `packs/_fake/campaigns/${n}.json`);
  for (const f of fake) assert.deepEqual(said(f).filter((x) => x.level === 'bad' || x.level === 'full').filter((x) => /天氣|時間|雲|浪|搖|海況/.test(x.say)), [], f);
  const all = [...fake, ...walk(ROOT, 'docs/plans/08-samples').filter((f) => f.endsWith('.json'))];
  assert.ok(all.length >= 12);
  for (const f of all) assert.deepEqual(caps.used(json(ROOT, f), 'campaign', real).filter(([id]) => ['CAP-99', 'CAP-100', 'CAP-101'].includes(id)), [], f);
});

const C = (id, fields, more) => ({ [id]: { name: `能力 ${id}`, by: '1-1', when: fields ? '留欄位' : '必做', state: 'todo', ...(fields && { fields }), ...more } });
test('能力編號三位數：CAP-100 認得，CAP-10 不會吃到 CAP-100', () => {
  assert.deepEqual(caps.table({ ...C('CAP-10'), ...C('CAP-100') }), []);
  for (const id of ['CAP-1', 'CAP-1000', 'CAP-1a']) assert.equal(caps.table(C(id)).length, 1, id);
  const all = { ...C('CAP-10', null, { state: 'done' }), ...C('CAP-100') };
  const body = (s) => caps.checkBody(`引擎能力：${s}`, all).bad.join();
  assert.equal(body('用到 CAP-10，都已做好'), '');
  assert.match(body('用到 CAP-100'), /CAP-100（能力 CAP-100）/);
  assert.ok(!/CAP-10[^0]/.test(body('用到 CAP-100')));
  assert.match(body('用到 CAP-101'), /CAP-101 不在/);
  // 工作清單那一欄
  const { judge } = require('../items.js');
  const d = json(ROOT, 'docs/plans/items.json');
  const real = json(ROOT, 'docs/caps.json').caps;
  assert.deepEqual(judge(d, real).bad, []);
  const lost = { ...d, items: d.items.map((i) => (i.gives === 'CAP-100' ? { ...i, gives: '—' } : i)) };
  assert.match(judge(lost, real).bad.join(), /CAP-100 由 沒有人 完成/);
  assert.ok(!/CAP-10 /.test(judge(lost, real).bad.join()));
});
test('用了還沒做的能力：補丁寫進去的也看得到；數字比大小', () => {
  const { caps: real } = json(ROOT, 'docs/caps.json');
  const at = (data) => caps.used(data, 'campaign', real).map(([id]) => id).filter((id) => ['CAP-99', 'CAP-101'].includes(id));
  assert.deepEqual([at({ env: { sea: 6 } }), at({ env: { sea: 7 } }), at({ env: { sea: 8 } }), at({ env: { more: { sea: 8 } } })], [[], ['CAP-101'], ['CAP-101'], []]);
  const patch = (x) => at({ variants: [{ id: 'v', patch: [x] }] });
  assert.deepEqual(patch({ set: 'segments.a.env.sea', to: 7 }), ['CAP-101']);
  assert.deepEqual(patch({ set: 'segments.a.env.sea', to: 5 }), []);
  assert.deepEqual(patch({ set: 'segments.a.env.sea.low', to: 7 }), []);
  assert.deepEqual(patch({ set: 'segments.a.env', to: { sea: 7 } }), ['CAP-101']);
  assert.deepEqual(patch({ add: 'segments.a.areas', item: { id: 'w', kind: 'ring' } }), ['CAP-101']);
  assert.deepEqual(patch({ set: 'segments.a.areas.w.kind', to: 'ring' }), ['CAP-101']);
  assert.deepEqual(at({ events: [{ do: { area: { kind: 'ring' } } }] }), ['CAP-101']);
  assert.deepEqual(at({ events: [{ do: { env: { sea: 8 } } }] }), ['CAP-101']);
  assert.deepEqual([at({ variants: [{ set: 'weather' }] }), at({ variants: [{ set: 'mood' }] })], [['CAP-99'], []]);
});
