// 一場從開到收：世界接口、時間表、事件的歸屬、邊界、收場、交戰的進出（規定 10、15、26；CAP-05、CAP-10）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, finish, of, unit, named, hands, BUSY } from './lab.js';
import { SIT, RULES, SLOTS, group, setup, parts, flatSea, island } from './fakes.js';
import { makeCore } from '../index.js';
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), ME = { ...SIT, unit: 10 }, far = [group('bb', 'red', 'hull', [0, 0, -30000])];
const goal = (win, x = {}) => ({ win, stars: [{ win: true }, { win: true }, { win: true }], hold: false, ...x });

// ── 世界：同一組測試，平海與有島都過
const LIVE = () => ({ marks: [], areas: [], props: [], fires: [], slicks: [], wrecks: [] });
for (const [name, make] of [['平海', flatSea()], ['有島', island]]) test('世界接口十二支：' + name, () => {
  const live = LIVE(), W = make.create({ setup: { world: { tideM: 2, anchors: { bay: { at: [0, 5000], r: 100 } } } }, live, env: { sea: 3, light: 0.4, visibilityKm: 20 }, step: () => 0 });
  for (const [x, z] of [[0, 0], [1100, 0], [5000, 5000], [1e7, -1e7]]) {
    const h = W.height(x, z), d = W.depth(x, z); assert.ok(Number.isFinite(h)); assert.equal(d, Math.max(0, 2 - h)); assert.equal(W.ground(x, z) === 'water', d > 0); const s = { deg: -1, dir: 9 }; W.slope(x, z, s); assert.ok(s.deg >= 0 && Math.abs(s.dir) <= Math.PI);
    assert.ok(W.cover(x, z) >= 0 && W.cover(x, z) <= 1); assert.equal(W.wave(x, z) > 0, d > 0); assert.ok(W.light(x, 10, z) >= 0 && W.light(x, 10, z) <= 1); const v = { x: 1, y: 1, z: 1 }; W.wind(x, 10, z, v); assert.ok([v.x, v.y, v.z].every(Number.isFinite)); assert.equal(W.props(x, z, 50, [0, 0]), 0);
  }
  const o = { hit: false, t: 0, prop: 0 }; W.block([5000, 100, 5000], [5000, 50, 5000], o); assert.deepEqual(o, { hit: false, t: 1, prop: -1 }); W.block([5000, 100, 5000], [5000, -300, 5000], o); assert.ok(o.hit && o.t > 0 && o.t < 1);
  assert.equal(W.sight([-3000, 20, 0], [3000, 20, 0], 'eye'), name === '平海' ? 1 : 0); assert.deepEqual([W.inArea('bay', 50, 5000), W.inArea('bay', 500, 5000), W.inArea('nowhere', 0, 0)], [true, false, false]);
  const was = W.height(5000, 5000); live.marks.push({ at: [5000, 0, 5000], radiusM: 10, depthM: 4 }); assert.equal(W.height(5000, 5000), was - 4);
});
test('同一個淺灘：潮高過得去，潮低擱淺', () => { const go = tideM => { const b = open({ player: null, roles: [], world: { radiusKm: 40, bounds: {}, tideM, anchors: {} }, groups: [group('lc', 'blue', 'hull', [1600, 0, 0], { hdg: -Math.PI / 2, speed: 10, order: { to: 'lc', do: 'goto', at: [1150, 0, 0] } })], endWhen: { t: 120 } }, { world: island }); run(b, 60); return named(b, 'lc')[0]; }; assert.equal(go(3).rest, null); const low = go(0); assert.equal(low.rest, 'aground'); assert.ok(low.pos[0] > 1290); });
test('一塊雨在中間，雙方都看不到對方；移開後都看得到', () => {
  const two = { player: null, roles: [], groups: [group('a', 'blue', 'post', [-3000, 5, 0]), group('b', 'red', 'post', [3000, 5, 0])], endWhen: { t: 60 } }, seen = b => b.save && [...new Set(of(run(b, 5), 'contact').filter(e => e.target !== (e.data.to === 'blue' ? 1 : 2)).map(e => e.data.to))].sort();
  const rain = { id: 'r', kind: 'rain', at: [0, 0, 0], radiusM: 1000, topM: 2000, blocks: ['eye'] };
  assert.deepEqual(seen(open({ ...two, world: { radiusKm: 40, bounds: {}, anchors: {}, areas: [rain] } })), []); assert.deepEqual(seen(open(two)), ['blue', 'red']);
  const b = open({ ...two, events: [{ id: 'on', when: { t: 0 }, do: { area: rain } }, { id: 'off', when: { t: 10 }, do: { 'area-off': 'r' } }] }); run(b, 9); assert.equal(b.snapshot().areas.length, 1); assert.deepEqual(seen(b), ['blue', 'red']);
});
test('夜間能見度低，被發現的距離變短，雙方一樣', () => { const go = visibilityKm => { const b = open({ player: null, roles: [], env: { sea: 0, visibilityKm }, groups: [group('a', 'blue', 'post', [-3000, 5, 0]), group('b', 'red', 'post', [3000, 5, 0])], endWhen: { t: 60 } }); return of(run(b, 3), 'contact').filter(e => e.target !== (e.data.to === 'blue' ? 1 : 2)).length; }; assert.equal(go(20), 2); assert.equal(go(4), 0); });
test('彈坑留在世界裡，滿了蓋掉最小最遠的；殘骸也在', () => {
  const b = open({ player: null, roles: [], world: { radiusKm: 40, bounds: {}, anchors: {}, marksMax: 5 }, groups: [group('us', 'blue', 'jet', [0, 500, 3000], { count: 4, speed: 150, order: { to: 'us', do: 'attack', target: 'foe' }, more: { ammo: { egg: 6 } } }), group('foe', 'red', 'post', [0, 0, 0], { count: 3, more: { ammo: {} } })], endWhen: { t: 150 }, goal: goal({ cleared: { group: 'foe', atLeast: 'all' } }, { hold: true }) }, { world: { create: a => ({ ...flatSea(-1).create(a) }) } });
  const { r } = finish(b); assert.ok(r.worldState.marks.length > 0 && r.worldState.marks.length <= 5); assert.ok(r.worldState.marks.every(m => m.radiusM > 1 && m.kind === 'crater'));
});

// ── 時間表
const EVENTS = [{ id: 'at-ten', when: { t: 10 }, do: [{ report: 'radio.ten' }, { spawn: 'more' }] }, { id: 'on-hit', when: { hit: { group: 'bb', atLeast: 1 } }, do: { report: 'radio.hit' } }, { id: 'after', when: { t: { sec: 5, after: 'at-ten' } }, do: { report: 'radio.after' } }];
const timed = () => ({ events: EVENTS, groups: [group('bb', 'red', 'hull', [0, 0, 3000]), group('more', 'red', 'jet', [0, 900, -20000], { enter: 'event', count: 2, speed: 100 }), group('us', 'blue', 'jet', [0, 500, 6000], { count: 2, speed: 150, order: { to: 'us', do: 'attack', target: 'bb' } })], role: { start: { at: [0, 900, 20000], hdg: 0, speed: 150 } } });
const said = ev => of(ev, 'report').map(e => e.data.text);
test('時間觸發、條件觸發、「某件事之後幾秒」各做一次', () => { const b = open(timed()); assert.equal(named(b, 'more').length, 0); const ev = run(b, 30), l = of(ev, 'report'); assert.deepEqual(said(ev).sort(), ['radio.after', 'radio.hit', 'radio.ten']); const at = t => l.find(e => e.data.text === t).step / 60; assert.ok(Math.abs(at('radio.ten') - 10) < 0.2); assert.ok(Math.abs(at('radio.after') - 15) < 0.3); assert.equal(named(b, 'more').length, 2); assert.equal(of(ev, 'spawn').length, 2); });
test('存檔還原後不重做；還沒做的照做', () => { for (const sec of [5, 12, 25]) { const b = open(timed()), a = said(run(b, sec)), c = b.core.restoreBattle(b.save(), RULES), rest = said(run(c, 30 - sec)); assert.deepEqual([...a, ...rest].sort(), ['radio.after', 'radio.hit', 'radio.ten'], `第 ${sec} 秒`); assert.equal(named(c, 'more').length, 2); } });
test('時間表的每一種動作都做得到', () => {
  const act = (o, x = {}) => { const b = open({ groups: [group('bb', 'red', 'hull', [0, 0, 0], { speed: 10 }), group('w', 'red', 'hull', [3000, 0, 0])], events: [{ id: 'e', when: { t: 1 }, do: o }], ...x }); const ev = run(b, 4); return { b, ev }; };
  assert.equal(act({ power: 'bb', to: 'off' }).b.snapshot().units.get(1).vel[2] > -9.9, true); assert.equal(act({ light: 'bb', to: 'on' }).b.snapshot().units.get(1).aux.lamp, 1); assert.equal(unit(act({ zone: 'bb', set: { 'turret-a': 'destroyed' } }).b, 1).zones['turret-a'].state, 'destroyed');
  assert.ok(of(act({ order: 'bb', to: { do: 'hold' } }).ev, 'order-state').length > 0); assert.equal(act({ bar: { text: 'bar.x', show: { hit: { atLeast: 3 } } } }).b.snapshot().bar.need, 3); assert.equal(act({ fx: 'x.smoke', at: [0, 0, 0] }).ev.find(e => e.kind === 'blast').impact.fx, 'x.smoke');
  assert.ok(of(act({ blast: { at: [0, 0, 0], chargeKg: 900, power: 80, radiusM: 200 } }).ev, 'zone').length > 0); const late = of(act({ blast: { at: [0, 0, 0], chargeKg: 900, delaySec: 2 } }).ev, 'blast'); assert.ok(late[0].step >= 178);
  const w = act({ end: 'win' }).b.result(), l = act({ end: 'lose' }).b.result(), e = act({ end: true }).b.result(); assert.deepEqual([w.ended, w.outcome, l.ended, l.outcome, e.ended, e.outcome], ['script-win', 'win', 'script-lose', 'lose', 'over', 'lose']);
});
test('環境慢慢變；選擇過期用預設的，按了用按的', () => {
  const x = { events: [{ id: 'dusk', when: { t: 1 }, do: { env: { light: 0.9 }, overSec: 4 } }, { id: 'ask', when: { t: 1 }, do: { choice: 'c' } }, { id: 'yes', when: { chose: { choice: 'c', option: 'a' } }, do: { report: 'radio.a' } }, { id: 'no', when: { chose: { choice: 'c', option: 'b' } }, do: { report: 'radio.b' } }], choices: [{ id: 'c', seconds: 3, default: 'b', options: [{ id: 'a' }, { id: 'b', effect: [{ group: 'bb', order: { do: 'hold' } }] }] }], env: { sea: 0, visibilityKm: 40, light: 0.1 } };
  const a = open(x); run(a, 1.5); a.answer('c', 'a'); assert.deepEqual(said(run(a, 5)), ['radio.a']); const b = open(x), ev = run(b, 6); assert.deepEqual(said(ev), ['radio.b']); assert.ok(of(ev, 'order-state').length > 0); assert.equal(a.log().entries.find(e => e.kind === 'choice').picked, 'a');
});

// ── 事件
test('命中、擊落、轉向、沒爆的事件：誰打的、什麼原因，一個都不空', () => {
  const b = open({ ...BUSY(), tables: { ...setup().tables, weapons: Object.fromEntries(Object.entries(setup().tables.weapons).map(([k, w]) => [k, { ...w, dud: 0.3 }])) } }), ev = run(b, 60, hands(4, ME)), l = ev.filter(e => ['hit', 'zone', 'life', 'forced-turn', 'friendly-hit', 'sink-verdict'].includes(e.kind)); assert.ok(l.length > 100);
  for (const e of l.filter(e => e.kind === 'hit' || e.by !== undefined)) { assert.ok(e.by > 0 && e.credit > 0 && e.cause, JSON.stringify(e)); } for (const e of l) assert.ok(e.cause, JSON.stringify(e)); assert.ok(l.some(e => e.impact?.result === 'dud'));
  for (const e of of(ev, 'hit').slice(0, 100)) { assert.ok(e.impact.at.every(Number.isFinite) && e.impact.seed >= 0 && e.weapon && e.shot && e.release); if (e.impact.result === 'dud') assert.equal(e.impact.chargeKg, 0); }
  const id = ev.filter(e => e.kind !== 'rate').map(e => e.id); assert.deepEqual(id, [...id].sort((a, b) => a - b)); assert.equal(new Set(id).size, id.length);
});
test('玩家親手打的、輔助打的分得出來', () => { const go = auto => { const b = open({ groups: [group('bb', 'red', 'hull', [0, 0, 5000])], role: { start: { at: [0, 300, 5800], hdg: 0, speed: 100 } } }); b.sit(SIT); b.step(40); if (auto) b.act('auto', 'guns'); else { b.act('target.next'); b.act('fire.main'); } return of(run(b, 2), 'fire').filter(e => e.who === 2); }; assert.ok(go(false).length && go(false).every(e => e.hand)); assert.ok(go(true).every(e => !e.hand)); });
test('玩法零件：逐件收到事件、按時叫、結束時交數字；丟例外也不影響輸贏', () => {
  const got = []; const b = open({ endWhen: { t: 6 } }, {}, { id: 'strike', start: () => ({ n: 0 }), onEvent: (c, s, e) => { s.n++; got.push(e.kind); if (e.kind === 'contact') c.signal('hello', { a: 1 }); }, tick: (c, s) => { s.units = c.units.size; s.d = c.distance(1, 2); }, end: (_c, s) => s }); const { ev, r } = finish(b);
  assert.ok(r.mode.n > 3 && r.mode.units === 2 && r.mode.d > 0); assert.ok(of(ev, 'mode-signal').length > 0); assert.ok(got.includes('end')); const c = open({ endWhen: { t: 2 } }, {}, { ...RULES, end() { throw Error('壞了'); } }); assert.equal(finish(c).r.outcome, 'lose'); assert.equal(c.result().mode, null); assert.ok(c.log().entries.some(e => e.kind === 'note' && e.text.includes('壞了')));
});

// ── 邊界
test('出邊界：玩家先警告、再叫回、最後撤離；電腦到邊界直接撤離', () => {
  const b = open({ groups: [...far.map(g => ({ ...g, at: [0, 0, 0] })), group('run', 'red', 'jet', [0, 500, -9000], { speed: 190, order: { to: 'run', do: 'withdraw' } })], world: { radiusKm: 12, bounds: { warnKm: 9, returnKm: 10.5 }, anchors: {} }, role: { start: { at: [0, 600, 8000], hdg: Math.PI, speed: 200 } }, env: { sea: 0, visibilityKm: 3 } }); b.sit({ ...SIT, unit: 3 }); b.step(1); b.act('steer', { as: 'stick', x: 0, y: 0 }); b.act('power.full'); const { ev, r } = finish(b, 120);
  assert.deepEqual(of(ev, 'bounds-warn').map(e => e.data.level), ['warn', 'return', 'leave']); assert.deepEqual(of(ev, 'leave').map(e => [e.who, e.data.why]).sort(), [[2, 'withdraw'], [3, 'out-of-bounds']]); assert.equal(r.ended, 'lost'); assert.equal(r.units.find(u => u.id === 2).left, 'withdrawn');
});

// ── 收場（判法本身在 test/core/single.test.js，這裡看真的打起來接得對不對）
const kill = (x = {}) => open({ groups: [group('bb', 'red', 'hull', [0, 0, 0], { more: { ammo: {} } }), group('us', 'blue', 'jet', [0, 500, 5000], { count: 4, speed: 150, more: { loadout: 'fish' }, order: { to: 'us', do: 'attack', target: 'bb' } })], role: { start: { at: [0, 600, 9000], hdg: 0, speed: 150 } }, tables: { ...setup().tables, mode: { strike: { afterWinSec: 5 } } }, ...x });
test('沉了就贏：致命傷、沉沒、沉法、條件、收場的事件依序都有', () => { const { ev, r } = finish(kill()); assert.equal(r.outcome, 'win'); assert.equal(r.ended, 'won'); const at = k => ev.findIndex(k); const a = at(e => e.kind === 'life' && e.data.life === 'doomed'), s = at(e => e.kind === 'life' && e.target === 1 && e.data.life === 'dying'), v = at(e => e.kind === 'sink-verdict'), w = at(e => e.kind === 'condition' && e.data.id === 'win' && e.data.ok), z = at(e => e.kind === 'end'); assert.ok(a >= 0 && a < s && s < z && v < z && w >= 0 && w < z, [a, s, v, w, z].join()); assert.ok(r.key.length === 0 || r.key.every(i => ev.some(e => e.id === i))); assert.equal(r.counts.bb.sunk, 1); assert.equal(r.units[0].sinkClass !== null, true); });
test('輸的條件、時間到、自己的收場', () => {
  assert.equal(finish(kill({ goal: goal({ hit: { atLeast: 99999 } }, { lose: { sink: { group: 'bb', atLeast: 1 } } }) })).r.ended, 'failed'); assert.equal(finish(open({ groups: far, endWhen: { t: 7 } })).r.step / 60 >= 7, true);
  const r = finish(open({ groups: far, rampage: { failAfterSec: 10, usedSec: 4, refillSec: {}, respawnSec: 3, comboSec: 10, showCombo: true } })); assert.deepEqual([r.r.ended, Math.round(r.r.step / 60)], ['timeout', 6]);
});
test('按返航：停手、電腦接著飛回家；贏了以後按就立刻結算', () => {
  const b = open({ groups: [group('bb', 'red', 'hull', [0, 0, -30000])], goal: goal({ all: [{ released: { store: 'egg', atLeast: 1 } }, { returned: true }] }), role: { home: [4000, 600, 4000] }, world: { radiusKm: 40, bounds: {}, anchors: {} } }); b.sit(SIT); b.step(60); b.act('drop.main', 4); run(b, 20); b.act('tmp.return'); b.step(2); assert.equal(b.act('fire.main'), 'none'); assert.equal(b.why('tmp.return'), 'leaving'); assert.ok(b.snapshot().closing); const { r } = finish(b); assert.equal(r.outcome, 'win'); assert.equal(r.ended, 'over');
});
test('收場的鍵：沒有坐著也按得到；結束以後說得出為什麼不能按', () => { const b = open({ groups: far }); assert.equal(b.why('tmp.return'), ''); b.act('tmp.return'); finish(b); assert.equal(b.why('tmp.return'), 'ended'); assert.equal(b.why('fire.main'), 'none'); });
test('離開以後在等結果：再按一次「看結算」就照現在的判，不用等到最後', () => {
  const b = open({ groups: far, goal: goal({ returned: true }), role: { home: [0, 600, -30000] }, world: { radiusKm: 40, bounds: {}, anchors: {} } }); b.sit(SIT); b.step(60); b.act('tmp.return'); run(b, 1); assert.ok(b.snapshot().closing); assert.equal(b.why('tmp.return'), 'leaving'); assert.equal(b.why('tmp.result'), '');
  assert.equal(b.act('tmp.result'), ''); const { r, sec } = finish(b); assert.deepEqual([r.ended, r.outcome], ['over', 'lose']); assert.ok(sec < 3, `${sec} 秒`); assert.equal(b.why('tmp.result'), 'ended');
});
test('自己先沒了：射出去的還會落地，只換得到部分達成，不會再贏；沒有東西在飛就當場結束', () => {
  const go = (drop, win = { cleared: { group: 'late', atLeast: 1 } }) => { const b = open({ groups: [group('foe', 'red', 'hull', [0, 0, 1400]), group('late', 'red', 'hull', [30000, 0, 0])], goal: goal(win, { partial: [{ when: { hit: { group: 'foe', atLeast: 1 } }, stars: 1, text: 'result.trade', hold: false }] }), role: { start: { at: [0, 600, 3000], hdg: 0, speed: 160 } }, events: [{ id: 'boom', when: { t: 5 }, do: { blast: { at: 'pilot', power: 500, radiusM: 60, chargeKg: 50 } } }] }); b.sit({ ...SIT, unit: 3 }); b.step(60); if (drop) b.act('drop.main', 4); const { ev, r } = finish(b); return { r, hit: of(ev, 'hit').length, lost: of(ev, 'player-lost')[0].step, end: of(ev, 'end')[0].step }; };
  const a = go(true); assert.ok(a.hit > 0); assert.deepEqual([a.r.ended, a.r.outcome, a.r.partialStars, a.r.because.text], ['lost', 'partial', 1, 'result.trade']); assert.ok(a.r.step > a.lost && a.end >= a.lost + 180);
  const n = go(false); assert.deepEqual([n.r.ended, n.r.outcome, n.r.step - n.lost < 6, n.end - n.lost], ['lost', 'lose', true, 180]); const w = go(true, { hit: { group: 'foe', atLeast: 1 } }); assert.equal(w.r.outcome === 'win', false, '沒了以後才中的不算贏');
});
test('自己的收場可以寫「贏了、補戰果的時間也用完」', () => { const { r } = finish(kill({ endWhen: { any: [{ win: true }, { t: 900 }] } })); assert.equal(r.outcome, 'win'); const wait = finish(kill({ goal: goal({ all: [{ sink: { group: 'bb', atLeast: 1 } }] }, { hold: true }), endWhen: { any: [{ win: true }, { t: 200 }] } })).r; assert.deepEqual([wait.ended, wait.outcome, Math.round(wait.step / 60)], ['over', 'win', 200]); });
test('還沒做的東西，開場就列清楚，不會打到一半才壞', () => { assert.throws(() => open({ lanes: [{}], events: [{ id: 'x', when: { coverage: {} }, do: { dance: 1 } }], groups: [group('a', 'red', 'hull', [0, 0, 0], { more: { promote: {} } })] }), e => /lanes/.test(e.message) && /dance/.test(e.message) && /coverage/.test(e.message) && /背景單位/.test(e.message)); });

// ── 進出
test('輸出：每個單位都有一筆，沒進場的原樣帶回；拿來當下一場的輸入，跑得起來', async () => {
  const { carryIn, applyCarry } = await import('../carry.js'); const b = kill({ groups: [group('bb', 'red', 'hull', [0, 0, 0], { count: 2, more: { ammo: {} } }), group('us', 'blue', 'jet', [0, 500, 5000], { count: 4, speed: 150, more: { loadout: 'fish' }, order: { to: 'us', do: 'attack', target: 'bb' } }), group('late', 'red', 'deck', [9000, 0, 0], { enter: 'event' })] }), { r } = finish(b);
  assert.equal(r.units.length, 8); assert.equal(r.units.find(u => u.group === 'late').left, 'not-entered'); assert.deepEqual(JSON.parse(JSON.stringify(r)), r, '純資料');
  const run1 = setup().run, two = { ...run1, path: [{ ...run1.path[0], result: r }, { ...run1.path[0], step: 'two', seg: 'two', result: null }] }, B = { segments: [{ id: 'one', roles: {} }, { id: 'two', roles: {}, carry: [{ from: 'one', group: 'bb', fields: ['alive', 'zones', 'flood', 'heel', 'ammo'] }, { from: 'one', world: ['marks', 'wrecks'] }] }] }, c = carryIn(two, B);
  const n = open({ run: two, worldState: c.world, groups: [applyCarry(group('bb', 'red', 'hull', [0, 0, 0], { count: 2 }), c.groups.bb)], endWhen: { t: 20 }, goal: goal({ hit: { atLeast: 1 } }) }), end = finish(n).r; assert.equal(end.ended, 'over');
  const gone = r.units.filter(u => u.group === 'bb' && (u.life === 'gone' || u.life === 'dying')).length; assert.ok(gone >= 1); assert.equal(end.units.filter(u => u.group === 'bb' && u.life === 'gone').length, gone); assert.equal(end.counts.bb.entered, 2 - gone); assert.equal(end.worldState.wrecks.length >= r.worldState.wrecks.length, true);
});
test('沒有玩家：不帶畫面快跑，和一格一格拍快照，逐步相同', () => { const x = { ...BUSY(), player: null, roles: [], endWhen: { t: 40 } }, a = open(x), b = open(x, { freeze: true }); while (a.step(1)) { b.advance(1 / 60 + 1e-12); if (a.clock.step % 60 === 0) { b.snapshot(); assert.equal(a.hash(), b.hash(), String(a.clock.step)); } } assert.deepEqual(a.result(), b.result()); });
test('除錯模式的快照改不動', () => { const b = open(BUSY(), { freeze: true }); b.step(10); const s = b.snapshot(); assert.throws(() => { 'use strict'; s.units.get(1).life = 'gone'; }); assert.throws(() => s.units.clear()); });
test('核心不知道哪一方是玩家以外的事：沒有玩家、沒有任務也開得起來', () => { const b = makeCore(parts()).createBattle(setup({ player: null, roles: [], goal: null, slots: SLOTS }), RULES); assert.equal(b.step(600), 600); assert.equal(b.result(), null); });
test('按了但不能用：不排、回傳原因、記一筆備註；一直按同一顆只記一筆，不影響重播', () => { const b = open({ groups: far }); for (let i = 0; i < 30; i++) { assert.equal(b.act('fire.main'), 'none'); b.step(1); } const c = open({ groups: far }); c.step(30); assert.equal(b.hash(), c.hash()); assert.deepEqual(b.log().entries.filter(e => e.kind === 'note').map(e => e.text), ['按了但不能用 fire.main none']); });

// ── 給畫面與世界的
test('快照有這一刻的海況、雲、能見度：時間表改了就跟著變，不是開場那一份；存了再讀一樣', () => {
  const x = { env: { sea: 2, visibilityKm: 20, cloud: { cover: 0.2, baseM: 800, topM: 1500, holes: 0 } }, events: [{ id: 'fog', when: { t: 2 }, do: { env: { visibilityKm: 4 }, overSec: 4 } }, { id: 'over', when: { t: 3 }, do: { env: { sea: 5, cloud: null } } }] }, b = open(x);
  assert.deepEqual(b.snapshot().env, x.env); run(b, 4); const mid = b.snapshot().env; assert.ok(mid.visibilityKm < 20 && mid.visibilityKm > 4, String(mid.visibilityKm)); assert.deepEqual([mid.sea, mid.cloud], [5, null]); run(b, 4); assert.equal(b.snapshot().env.visibilityKm, 4); assert.equal(x.env.visibilityKm, 20);
  const c = b.core.restoreBattle(b.save(), RULES); assert.deepEqual(c.snapshot().env, b.snapshot().env); const f = open(x, { freeze: true }); assert.throws(() => { 'use strict'; f.snapshot().env.sea = 0; }); assert.throws(() => { 'use strict'; f.snapshot().env.cloud.cover = 1; });
});
test('遮蔽區的漂法收到的已經是引擎的軸向［東, 南］，照加：換好的「往北 5 公尺」真的往北，時間表才放的也是', () => {
  const north = { kind: 'rain', radiusM: 500, topM: 900, drift: [2, -5] }, b = open({ player: null, roles: [], world: { radiusKm: 40, bounds: {}, anchors: {}, areas: [{ id: 'a', at: [100, 0, 1000], ...north }] }, events: [{ id: 'e', when: { t: 5 }, do: { area: { id: 'b', at: [0, 0, 0], ...north } } }], endWhen: { t: 60 } });
  run(b, 15); const [a, l] = b.snapshot().areas; for (const [got, want] of [[a.at, [130, 0, 925]], [l.at, [20, 0, -50]]]) assert.ok(Math.hypot(got[0] - want[0], got[2] - want[2]) < 1, `${got}，要 ${want}`);
});
/** 贏了（打中一發）、還要等飛回家的那一顆星；補戰果 5 秒 */
const waiting = (x = {}) => open({ groups: [group('foe', 'red', 'hull', [0, 0, 1400])], goal: { ...goal({ hit: { group: 'foe', atLeast: 1 } }), stars: [{ win: true }, { returned: true }, { win: true }] }, role: { home: [0, 600, -15000], start: { at: [0, 600, 3000], hdg: 0, speed: 160 } }, world: { radiusKm: 40, bounds: {}, anchors: {} }, tables: { ...setup().tables, mode: { strike: { afterWinSec: 5 } } }, ...x });
const toWait = b => { b.sit(SIT); b.step(60); b.act('drop.main', 4); let n = 0, won = 0; while (!b.snapshot().closing && n++ < 6000) { b.step(1); if (!won && b.drain().some(e => e.kind === 'condition' && e.data.id === 'win' && e.data.ok)) won = b.clock.step; } return won; };
test('贏了、補戰果的時間用完，在等結果：換電腦開、不開火，玩家的搖桿沒有用；開回去那顆星照樣等得到', () => {
  const go = x => { const b = waiting(), won = toWait(b), at = b.clock.step; assert.ok(Math.abs(at - won - 300) <= 12, `贏了以後給 5 秒，實際 ${at - won} 步`); assert.equal(b.why('steer'), 'none'); assert.equal(b.why('fire.main'), 'none'); assert.equal(b.act('steer', { as: 'stick', x, y: 0 }), 'none'); assert.equal(b.sit(SIT), 'ended'); const ev = run(b, 4), pos = [...unit(b, 2).pos]; assert.equal(of(ev, 'fire').filter(e => e.who === 2).length, 0); return { b, pos }; };
  const l = go(-120), r = go(120); assert.deepEqual(l.pos, r.pos, '左右各拉 4 秒，位置要一樣'); const { r: end } = finish(l.b); assert.deepEqual([end.outcome, end.ended, end.stars.map(s => s.ok).join()], ['win', 'won', 'true,true,true']);
});
test('還沒按過離開就在等結果：兩顆鍵都按得到，先按一次是離開，再按「看結算」才是現在結算；離開座位只說一次', () => {
  const b = waiting(); b.sit(SIT); b.step(60); b.act('drop.main', 4); const ev = []; while (!b.snapshot().closing) ev.push(...run(b, 0.1)); const keys = () => ['tmp.result', 'tmp.return', 'tmp.skip'].map(k => b.why(k)).join(); assert.equal(of(ev, 'seat-out').length, 1); assert.equal(keys(), ',,');
  const since = b.snapshot().closing.since; assert.equal(b.act('tmp.result'), ''); const mid = run(b, 2); assert.equal(b.result(), null, '第一次按只是離開'); assert.equal(keys(), ',leaving,'); assert.equal(b.snapshot().closing.since, since);
  assert.equal(b.act('tmp.result'), ''); const { r, ev: rest } = finish(b); assert.deepEqual([r.outcome, r.ended, r.stars.map(s => s.ok).join()], ['win', 'won', 'true,false,true']); assert.equal(of([...mid, ...rest], 'seat-out').length, 0);
});
test('換電腦開以後快轉不再受座位的上限；不等東西的當場收，不多說一次離開座位', () => {
  const b = waiting(); b.requestRate({ by: 'seat', want: 8 }); toWait(b); b.advance(1 / 60); assert.equal(b.snapshot().rate, 8);
  const c = waiting({ goal: goal({ hit: { group: 'foe', atLeast: 1 } }) }); c.sit(SIT); c.step(60); c.act('drop.main', 4); const { ev, r } = finish(c); assert.equal(r.ended, 'won'); assert.equal(of(ev, 'seat-out').length, 0);
});
test('這一段自己的收場到了、還有東西在飛：一樣換電腦開；存了再讀，每一步都一樣', () => {
  const b = waiting({ endWhen: { t: 3 }, goal: goal({ hit: { group: 'foe', atLeast: 1 } }) }); b.sit(SIT); b.step(60); b.act('drop.main', 4); b.step(130); assert.ok(b.snapshot().closing); assert.equal(b.why('steer'), 'none'); assert.equal(b.why('tmp.return'), '');
  const c = b.core.restoreBattle(b.save(), RULES); assert.equal(c.why('tmp.result'), ''); while (b.step(1)) { c.step(1); assert.equal(b.hash(), c.hash()); } assert.deepEqual(b.result(), c.result()); assert.deepEqual([b.result().outcome, b.result().ended], ['win', 'over']);
});
test('「贏了、補戰果的時間也用完」寫在 `endWhen`：要守的贏在那一步，收場寫自己的收場；自己先沒了、還在等落地的，兩顆收場鍵都按不動', () => {
  const { r } = finish(kill({ endWhen: { any: [{ win: true }, { t: 900 }] }, tables: { ...setup().tables, mode: { strike: { afterWinSec: 5 } } } })); assert.deepEqual([r.outcome, r.ended], ['win', 'over']);
  const c = open({ groups: [group('foe', 'red', 'hull', [0, 0, 1400]), group('late', 'red', 'hull', [30000, 0, 0])], goal: goal({ cleared: { group: 'late', atLeast: 1 } }, { partial: [{ when: { hit: { group: 'foe', atLeast: 1 } }, stars: 1, hold: false }] }), role: { start: { at: [0, 600, 3000], hdg: 0, speed: 160 } }, events: [{ id: 'boom', when: { t: 5 }, do: { blast: { at: 'pilot', power: 500, radiusM: 60, chargeKg: 50 } } }] });
  c.sit({ ...SIT, unit: 3 }); c.step(60); c.act('drop.main', 4); let n = 0; while (!c.snapshot().closing && n++ < 1200) c.step(1); assert.ok(c.snapshot().closing); assert.deepEqual([c.why('tmp.result'), c.why('tmp.return')], ['leaving', 'leaving']);
});
test('離開以後那架才被擊落、還沒贏：不會再贏，「現在結算」也收回；在等結果的那架飛到邊界，不再對玩家警告', () => {
  const b = open({ groups: [group('foe', 'red', 'hull', [0, 0, 1400])], goal: goal({ cleared: { group: 'foe', atLeast: 1 } }, { partial: [{ when: { hit: { group: 'foe', atLeast: 1 } }, stars: 1, hold: false }] }), role: { start: { at: [0, 600, 3000], hdg: 0, speed: 160 } }, events: [{ id: 'boom', when: { t: 5 }, do: { blast: { at: 'pilot', power: 500, radiusM: 60, chargeKg: 50 } } }] });
  b.sit(SIT); b.step(60); b.act('drop.main', 4); b.step(60); b.act('tmp.return'); b.step(6); assert.equal(b.why('tmp.result'), ''); let n = 0; while (!of(b.drain(), 'player-lost').length && n++ < 600) b.step(1); b.step(6); assert.equal(b.result(), null); assert.equal(b.why('tmp.result'), 'leaving');
  const c = waiting({ world: { radiusKm: 8, bounds: {}, anchors: {} } }); toWait(c); assert.equal(of(run(c, 60), 'bounds-warn').length, 0);
});
/** 時間到（60 秒）魚雷還在路上，打得到就贏；戰場半徑 12 公里，等的時候飛機會飛出去。照審核給的步驟 */
const longWait = (x = {}, press) => {
  const T = setup().tables, jet = T.units.jet, units = { ...T.units, jet: { ...jet, weapons: [jet.weapons[0], jet.weapons[2]], loadouts: { default: [{ store: 'gun', count: 400 }, { store: 'fish', count: 4 }] } } };
  const b = open({ goal: goal({ sink: { group: 'foe', atLeast: 1 } }), endWhen: { t: 60 }, world: { radiusKm: 12, bounds: {}, anchors: {} }, groups: [group('foe', 'red', 'hull', [0, 0, 0])], role: { start: { at: [0, 600, 2200], hdg: 0, speed: 160 } }, tables: { ...T, units }, ...x });
  b.sit(SIT); b.step(60); b.act('target.next'); b.act('drop.main', 2); b.step(121); b.act('drop.main', 2); b.act('steer', { as: 'stick', x: 50, y: 0 }); const ev = []; if (press) { ev.push(...run(b, 40)); b.act('tmp.return'); } const f = finish(b); return { ...f, ev: [...ev, ...f.ev], b };
};
test('等結果的時候電腦把玩家那架開出戰場：算離場，不算玩家沒了；自動換手、自己按離開都照樣等到落地、照樣贏', () => {
  for (const press of [false, true]) { const { ev, r } = longWait({}, press); assert.deepEqual([r.outcome, r.ended], ['win', 'over'], `自己按：${press}`); assert.equal(of(ev, 'player-lost').length, 0); assert.deepEqual(of(ev, 'leave').filter(e => e.who === 2).map(e => e.data.why), ['withdraw']); assert.equal(r.units.find(u => u.id === 2).left, 'withdrawn'); assert.notEqual(r.counts.foe.sunk, 0); }
});
test('等結果的時候真的被擊落：照舊算玩家沒了、不會再贏；還在打的時候自己飛出去也照舊', () => {
  const shot = longWait({ events: [{ id: 'boom', when: { t: 66 }, do: { blast: { at: 'pilot', power: 500, radiusM: 60, chargeKg: 50 } } }] }); assert.deepEqual([shot.r.outcome, shot.r.ended, of(shot.ev, 'player-lost').length], ['lose', 'lost', 1]);
  const b = open({ groups: far, world: { radiusKm: 8, bounds: {}, anchors: {} }, role: { start: { at: [0, 600, -7000], hdg: 0, speed: 160 } } }); b.sit(SIT); b.step(1); const { ev, r } = finish(b, 300, x => x.act('steer', { as: 'stick', x: 0, y: 1 })); assert.deepEqual([r.ended, of(ev, 'player-lost').length], ['lost', 1]);
});
test('飛出戰場以後：再也拿不到的不空等，甩掉敵人的照樣數到滿；已經回到家的不會又被開走', () => {
  const at = { start: { at: [0, 600, 3000], hdg: 0, speed: 160 } }, mode = { tables: { ...setup().tables, mode: { strike: { afterWinSec: 2 } } } }, groups = [group('foe', 'red', 'hull', [0, 0, 1400])], win = { hit: { group: 'foe', atLeast: 1 } }, go = (star, x) => { const b = open({ groups, goal: { ...goal(win), stars: [{ win: true }, star, { win: true }] }, ...mode, ...x }); b.sit(SIT); b.step(60); b.act('drop.main', 4); return finish(b); };
  const away = go({ escape: { sec: 60 } }, { role: at, world: { radiusKm: 6, bounds: {}, anchors: {} } }); assert.equal(away.r.units.find(u => u.id === 2).left, 'withdrawn'); assert.equal(away.r.stars[1].ok, true); assert.ok(away.sec < 200, `${away.sec} 秒`); assert.equal(of(away.ev, 'player-lost').length, 0);
  const home = go({ all: [{ returned: true }, { sink: { group: 'foe', atLeast: 1 } }] }, { role: { ...at, home: [0, 600, 1500] }, world: { radiusKm: 4, bounds: {}, anchors: {} } }); assert.equal(home.r.units.find(u => u.id === 2).left, null, '守在家附近，不撤離');
  const far1 = go({ returned: true }, { role: { ...at, home: [0, 600, -15000] }, world: { radiusKm: 4, bounds: {}, anchors: {} } }); assert.equal(far1.r.units.find(u => u.id === 2).left, 'withdrawn'); assert.deepEqual([far1.r.outcome, far1.r.stars[1].ok], ['win', false]); assert.ok(far1.sec < 100, `${far1.sec} 秒`);
});
test('等結果的時候一直按著：每一顆「按了但不能用」只記一筆；離開座位以後自動的燈全滅', () => {
  const b = waiting(); b.sit(SIT); b.step(60); b.act('drop.main', 4); b.step(1); b.act('auto', 'guns'); b.step(1); assert.deepEqual(b.snapshot().player.auto, ['guns']); while (!b.snapshot().closing && b.step(1));  assert.deepEqual(b.snapshot().player.auto, []);
  const notes = () => b.log().entries.filter(e => e.kind === 'note').map(e => e.text), n = notes().length; for (let i = 0; i < 300; i++) { b.act('steer', { as: 'stick', x: i % 100, y: 0 }); b.act('fire.main'); b.step(1); } assert.deepEqual(notes().slice(n), ['按了但不能用 steer none', '按了但不能用 fire.main none']);
  b.step(120); b.act('fire.main'); assert.equal(notes().length, n + 3, '放開很久以後再按，是另一次');
});
