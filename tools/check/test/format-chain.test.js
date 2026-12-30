// 好幾段的開場：樣本 two-legs/（兩段、兩個角色）→ 真的 buildSetup → 真的戰場核心走到結算。
// 只有單位的開法與魚雷是替身：會不會動、打不打得中不在這裡驗。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const C = require('../../../engine/core/index.js');
const fake = require('../../../engine/core/test/fakes.js');
const { open: tree, checkOne } = require('../format/pack.js');
const ROOT = path.join(__dirname, '../../..');
const FILE = 'packs/_fake/campaigns/two-legs.json';
/** 樣本當成假內容包裡的檔。不放進 packs/_fake/campaigns/：別的測試數那裡有幾份 */
const HERE = { [FILE]: 'campaign', 'packs/_fake/lang/zh-TW/two-legs.json': 'zh-TW', 'packs/_fake/lang/en/two-legs.json': 'en' };
const json = (f) => (HERE[f] ? JSON.parse(fs.readFileSync(path.join(__dirname, 'two-legs', `${HERE[f]}.json`), 'utf8')) : fs.existsSync(path.join(ROOT, f)) ? JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')) : undefined);
const copy = (v) => JSON.parse(JSON.stringify(v));
const open = (change) => {
  const j = json(FILE);
  change?.(j);
  return S.openCampaign((x) => (x === FILE ? j : json(x.replace(/^modes\//, 'packs/_fake/modes/'))), '_fake.two-legs', ['common']);
};
const route = C.makeRoute(S.routeParts());
const core = { carryIn: C.carryIn, applyCarry: C.applyCarry, howMany: C.howMany, ...route };
const start = (B, more = {}) => ({ schema: 1, campaign: B.id, scene: B.chains[0].scene, chain: B.chains[0].id, arms: 'historic', rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [], ...more });
/** 照路線問的下一步坐進去 */
const enter = (run, B, role, more = {}) => {
  const n = route.nextStep(run, B);
  assert.equal(n.kind, 'seg');
  return { ...run, path: [...run.path, { kind: 'seg', step: n.step, seg: n.seg, role: role ?? n.roles[0], loadout: null, assists: [], seed: 7, slots: fake.SLOTS, restarts: 0, result: null, ...more }] };
};
const choose = (run, B, picked) => { const n = route.nextStep(run, B); assert.equal(n.kind, 'choice'); return { ...run, path: [...run.path, { kind: 'choice', step: n.step, choice: n.choice, picked }] }; };
const setup = (run, B) => S.buildSetup(run, B, core);

// —— 替身：會放魚雷的飛機與船、會自己追的魚雷 ——
const storeOf = (s) => Object.values(s.spec.loadouts)[0]?.stores[0].store ?? '_fake.gun-a';
const shooter = (b, params) => ({
  ...b,
  create: (d) => b.create({ ...d, spec: { ...d.spec, move: [{ kind: d.spec.move[0].kind, params: params ?? d.spec.move[0].params }] } }),
  keys(s, a, out) { out.why = ''; if (a === 'drop.main') out.store = storeOf(s); },
  fromActions(s, x) {
    return { move: { turn: 0, climb: 0, throttle: 0.7 }, aim: [], fire: x.edges.filter((e) => e.a === 'drop.main' && !e.up).map(() => ({ weapon: storeOf(s), target: x.target?.unit ?? 0, count: 1 })) };
  },
});
const chase = { ...fake.missile, canFire: () => '', spawn(w, ...a) { fake.missile.spawn({ ...w, speed: 300 }, ...a); }, step(w, s, to) { fake.missile.step({ ...w, speed: 300 }, s, to); }, onHit: () => ({ kind: 'underwater', power: 0, radiusM: 0, holeM2: 12, igniteP: 0 }) };
const engine = C.makeCore(fake.parts({ behaviors: { ...fake.BEHAVIORS, 'fixed-wing': shooter(fake.plane, { maxSpeed: 120, accel: 20, turnRate: 0.3 }), surface: shooter(fake.ship) }, weapons: { ...fake.WEAPONS, torpedo: chase, shell: chase, bomb: chase }, sense: fake.eyes(40000) }));
/** 坐進這一步的角色，照 shots 寫的（第幾秒 → 還浮著的第幾艘）各放一枚，打到收場。half＝打到一半存檔、換一個核心接著打 */
function fight(run, B, shots, half = 0) {
  const s = setup(run, B);
  let b = engine.createBattle(s, fake.RULES);
  const me = () => [...b.snapshot().units.values()].find((u) => u.group === s.player.role && u.life !== 'gone');
  b.sit({ unit: me().id, seat: s.player.seat, preset: s.player.preset, assists: [], turnFeel: 'arcade' });
  const foe = (n) => [...b.snapshot().units.values()].filter((u) => u.side === 'red' && u.life !== 'gone' && u.life !== 'dying')[n];
  for (let sec = 1; !b.result() && sec < 400; sec++) {
    if (shots[sec] !== undefined) { const t = foe(shots[sec]); if (t) { assert.equal(b.act('target.pick', { unit: t.id }), ''); assert.equal(b.act('drop.main'), ''); } }
    b.step(60);
    if (sec === half) { const save = JSON.parse(JSON.stringify({ ...b.save(), bytes: [...b.save().bytes] })); b.close(); b = engine.restoreBattle({ ...save, bytes: Uint8Array.from(save.bytes) }, fake.RULES); }
  }
  const result = b.result();
  assert.ok(result, '收不了場');
  return { s, result, run: { ...run, path: [...run.path.slice(0, -1), { ...run.path.at(-1), result }] } };
}
const check = (change) => {
  const over = Object.fromEntries(Object.keys(HERE).map((f) => [f, json(f)]));
  change?.(over[FILE]);
  return checkOne(tree(ROOT, { over }), FILE).report.list.filter((x) => x.level === 'bad' || x.level === 'full').map((x) => `${x.path} ${x.say}`);
};
const unitsOf = (r, g) => r.units.filter((u) => u.group === g);

test('樣本過得了格式檢查，每一段、每一個角色都組得起來', () => assert.deepEqual(check(), []));

test('飛機打第一段、軍艦打第二段：帶進來的都對，走得到結算；打到一半存檔再讀回來，結果一樣', () => {
  const B = open();
  const one = fight(enter(start(B), B, 'pilot'), B, { 5: 0 });
  assert.deepEqual([one.result.outcome, one.result.chain, one.s.goal.mid, one.s.goal.ahead], ['done', 'next', true, 'segs']);
  assert.deepEqual(route.nextStep(one.run, B).options, ['wait', 'haze', 'home']);
  // 整場紀錄存成字再讀回來，組出來的一模一樣
  const run = enter(choose(copy(one.run), B, 'haze'), B, 'captain');
  const s = setup(run, B);
  assert.deepEqual(setup(copy(run), open()), s);
  assert.deepEqual([s.player.role, s.goal.whole, s.goal.ahead, s.goal.base], ['captain', true, 'none', one.result.step / 60]);
  // 沉的留在名單上、沉著；另一艘好好的；飛機的魚雷放掉了
  const of = (l, id) => l.find((g) => g.id === id);
  assert.deepEqual(of(s.groups, 'pair').more.carried.map((u) => u.life), ['gone', 'ok']);
  assert.equal(of(s.roles, 'pilot').more.carried[0].ammo['_fake.eel'], 0);
  // 兩個數量：打中過 → 後到的少一艘；彈剩 0 成 → 拖船兩艘
  assert.deepEqual([of(s.groups, 'late').count, of(s.groups, 'tug').count], [1, 2]);
  // 段間選的：能見度、拖船的命令
  assert.deepEqual([s.env.visibilityKm, of(s.groups, 'tug').standing], [8, { do: 'goto', at: [0, 0, 2000] }]);
  assert.deepEqual(s.chainState.chose, { next: 'haze' });
  assert.equal(s.chainState.counts[C.condKey({ sink: { group: 'pair' } })].have, 1);
  const two = fight(run, B, { 5: 0 });
  assert.equal(route.nextStep(two.run, B).kind, 'end');
  const end = route.settleChain(two.run, B);
  assert.deepEqual([end.outcome, end.stars.map((x) => x.ok), end.total], ['win', [true, true, false], 2]);
  const again = fight(run, B, { 5: 0 }, 9);
  assert.deepEqual(again.result, two.result);
  assert.deepEqual(route.settleChain(copy(again.run), B), end);
});
test('反過來，軍艦打第一段、飛機打第二段；飛機沒開過也照電腦開的帶', () => {
  const B = open();
  const one = fight(enter(start(B), B, 'captain'), B, { 5: 0 });
  const s = setup(enter(choose(one.run, B, 'wait'), B, 'pilot'), B);
  assert.deepEqual([s.player.role, s.env.visibilityKm, s.groups.find((g) => g.id === 'tug').count], ['pilot', 15, 1]);
  assert.equal(s.roles.find((r) => r.id === 'pilot').more.carried[0].fuel, unitsOf(one.result, 'pilot')[0].fuel);
  const two = fight(enter(choose(one.run, B, 'wait'), B, 'pilot'), B, { 5: 0 });
  assert.equal(route.settleChain(two.run, B).outcome, 'win');
});
test('第一段沒打中、選回去：第二段不開，照樣結算；選項的條件不成立就不出現', () => {
  const B = open();
  const one = fight(enter(start(B), B, 'pilot'), B, {});
  assert.deepEqual(route.nextStep(one.run, B).options, ['wait', 'home']);
  const s = setup(enter(choose(one.run, B, 'wait'), B, 'pilot'), B);
  assert.deepEqual(['late', 'tug'].map((id) => s.groups.find((g) => g.id === id).count), [2, 1]);
  const home = choose(one.run, B, 'home');
  assert.equal(route.nextStep(home, B).kind, 'end');
  assert.equal(route.settleChain(home, B).outcome, 'lose');
});
test('兵器 × 無雙 × 兩段 × 兩個角色：都組得出來，交出去的沒有 @；兩段要一起數的是同一份', () => {
  const B = open();
  const each = (v, f, p = '') => { f(v, p); if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) each(x, f, `${p}.${k}`); };
  for (const arms of ['historic', 'breakthrough']) for (const rampage of [0, 2, 3]) for (const role of ['pilot', 'captain']) {
    const first = enter(start(B, { arms, rampage }), B, role);
    const { run: _a, ...a } = setup(first, B);
    const fought = { ...first, path: [{ ...first.path[0], result: { outcome: 'done', chain: 'next', ended: 'over', step: 6000, waited: 600, tally: {}, units: [], stars: null, partialStars: 0, livesLeft: null, starCap: 3, worldState: {} } }] };
    const { run: _b, ...b } = setup(enter(choose(fought, B, 'wait'), B, role), B);
    for (const s of [a, b]) each(s, (v, p) => { if (typeof v === 'string' && v[0] === '@') assert.match(p, /onPlayerLost\.from$/, `${arms} ×${rampage} ${role} ${p}＝${v}`); });
    assert.deepEqual(a.watch, b.watch);
    assert.ok(a.watch.length);
    // 等彈落地的 600 步不算進場長上限
    assert.equal(b.rampage?.usedSec ?? 90, 90);
    assert.equal(a.rampage?.usedSec ?? 0, 0);
    assert.equal(b.goal.base, 100);
  }
});
test('條件的側傾照度交給核心：只歪 5 度，不算 10 度', () => {
  assert.deepEqual(S.ready('campaign', json(FILE)).choices[0].options[1].showIf, { heel: { group: 'pair', atLeast: 10 } });
  const B = open();
  const run = enter(start(B, { arms: 'breakthrough' }), B, 'pilot');
  assert.ok(setup(run, B).watch.some((c) => c.heel?.atLeast === 10));
  const leaning = (deg) => ({ ...run, path: [{ ...run.path[0], result: { outcome: 'done', chain: 'next', ended: 'over', step: 60, waited: 0, tally: { [C.condKey({ heel: { group: 'pair' } })]: { have: deg, of: 1 } }, units: [], stars: null, partialStars: 0 } }] });
  assert.deepEqual([5, 11].map((d) => route.nextStep(leaning(d), B).options.includes('haze')), [false, true]);
});
test('少給路線那一包：說得出少哪幾支', () => {
  const B = open();
  const { taskOf: _t, playedSec: _p, ...less } = core;
  assert.throws(() => S.buildSetup(enter(start(B), B, 'pilot'), B, less), /makeRoute\(routeParts\(\)\).*taskOf、playedSec/);
});
test('同一個合稱在兩段是不同的隊、又沒說哪一段：檢查就擋，不等到開場', () => {
  const said = check((j) => { delete j.chains[0].goal.historic.stars[1].hit.segment; });
  assert.ok(said.some((x) => /foes.*segment/.test(x)), said.join('\n'));
});
test('每段各有任務：題目是別段那個角色的，這一段照開、紀錄照留', () => {
  const B = open((j) => {
    const { goal } = j.chains[0];
    delete j.chains[0].goal;
    const own = { common: { win: { sink: { group: 'pair', atLeast: 1 } } }, historic: { stars: goal.historic.stars.slice(0, 1).concat({ 'sink-class': { group: 'pair', class: '@order' } }, { win: true }), orders: [{ id: 'left', text: 'bar.hits', class: 'cap-left' }] }, breakthrough: { stars: [{ win: true }, { win: true }, { win: true }] }, rampage: { stars: [{ win: true }, { win: true }, { win: true }] } };
    for (const S2 of j.segments) for (const r of Object.values(S2.roles)) r.goal = copy(own);
    delete j.segments[1].roles.captain.goal.historic.orders;
    j.segments[1].roles.captain.goal.historic.stars[1] = { win: true };
  });
  const one = fight(enter(start(B, { pickedOrder: 'left' }), B, 'pilot'), B, { 5: 0 });
  assert.equal(one.s.pickedOrder.id, 'left');
  assert.deepEqual(one.s.goal.stars[1], { 'sink-class': { group: 'pair', class: 'cap-left' } });
  const run = enter(choose(one.run, B, 'wait'), B, 'captain');
  assert.equal(setup(run, B).pickedOrder, null);
  assert.equal(S.fitRun(copy(run), B).run.pickedOrder, 'left');
  assert.throws(() => setup({ ...run, pickedOrder: 'nope' }, B), /沒有這一題 nope/);
});
test('已經不可能贏的條件交得到核心，角度與接點都換好', () => {
  const B = open((j) => { j.chains[0].goal.common.hopeless = { reach: { group: 'pair', area: '@area_gate', atLeast: 1 } }; });
  const run = enter(start(B), B, 'pilot');
  assert.deepEqual(route.wholeGoal(run, B).hopeless, { reach: { group: 'pair', area: 'area_gate', atLeast: 1 } });
  const got = { ...run, path: [{ ...run.path[0], result: { outcome: 'done', chain: 'next', ended: 'over', step: 60, waited: 0, tally: { [C.condKey({ reach: { group: 'pair', area: 'area_gate' } })]: { have: 1, of: 2 } }, units: [], stars: null, partialStars: 0 } }] };
  assert.equal(route.outlook(got, B), 'lost');
});
