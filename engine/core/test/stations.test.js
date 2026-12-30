// 七種隊形、好幾隊跟同一隊、用不完的彈配 0、放不了飛機的三種原因。
import test from 'node:test';
import assert from 'node:assert/strict';
import { station } from '../roster.js';
import { open, run, of, unit, named, finish } from './lab.js';
import { SPECS, BEHAVIORS, WIN, group, setup, parts } from './fakes.js';

const TYPES = ['column', 'line', 'ring', 'echelon', 'vee', 'convoy', 'stair'], T = setup().tables, quiet = { more: { ammo: {} } };
const alone = { player: null, roles: [], goal: { ...WIN, win: { sink: { group: 'any', atLeast: 99 } } }, endWhen: { t: 1500 } };
const round = l => l.map(v => Math.round(v) + 0);

test('七種隊形：縱隊往後、橫隊往右、梯隊右後、V 字左右分、船隊成列、階梯斜著往後、圓陣圍圓心；誰都不疊在一起', () => {
  const at = (type, i, n = 8, x = {}) => round(station({ type, spacingM: 1000, ...x }, i, n));
  assert.deepEqual([at('column', 2), at('line', 2), at('echelon', 1), at('vee', 1), at('vee', 2), at('vee', 3), at('stair', 2)], [[0, 2000], [2000, 0], [707, 707], [707, 707], [-707, 707], [1414, 1414], [1000, 1732]]);
  assert.deepEqual([at('convoy', 1, 6, { cols: 2 }), at('convoy', 2, 6, { cols: 2 }), at('convoy', 3, 9)], [[1000, 0], [0, 1000], [0, 1000]]); assert.deepEqual([0, 1, 2, 3].map(i => at('ring', i, 4)), [[0, -1000], [1000, 0], [0, 1000], [-1000, 0]]);
  assert.deepEqual([at('ring', 0, 1), at('ring', 0, 1, { around: 'flag' })], [[0, 0], [0, -1000]], '只有一個的圓陣就在圓心，除非寫了圍著誰');
  for (const type of TYPES) { const l = Array.from({ length: 14 }, (_, i) => station({ type, spacingM: 600 }, i, 12)); l.forEach((a, i) => l.slice(0, i).forEach(b => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 300, `${type} ${i}`))); }
  assert.deepEqual(station(undefined, 2), [120, 0]); assert.deepEqual(round(station({ type: 'vee', spacingM: 1000 }, 1)), [707, 707], '沒給共幾個也行');
});
test('開場照隊形擺：圓陣給的位置是圓心，船頭朝哪裡就跟著轉', () => {
  const b = open({ ...alone, groups: [group('dd', 'red', 'hull', [100, 0, 200], { count: 4, hdg: Math.PI / 2, ...quiet, more: { ammo: {}, formation: { type: 'ring', spacingM: 1500 } } })] });
  assert.deepEqual([1, 2, 3, 4].map(i => round(unit(b, i).pos)), [[1600, 0, 200], [100, 0, 1700], [-1400, 0, 200], [100, 0, -1300]]);
});
/** 每一隊最後想去哪 */
const goals = groups => { const to = {}, S = BEHAVIORS.surface, b = open({ ...alone, groups }, { behaviors: { ...BEHAVIORS, surface: { ...S, think(m, q, ...r) { to[q.id] = [q.goal.x, q.goal.z].map(v => Math.round(v / 5) * 5 + 0); return S.think(m, q, ...r); } } } }); b.step(40); return to; };
const lead = (count = 2, formation = { type: 'column', spacingM: 600 }) => group('lead', 'red', 'post', [0, 0, 0], { count, more: { ammo: {}, formation } }), tail = (id, order = {}, x = {}) => group(id, 'red', 'hull', [0, 0, 9000], { order: { to: id, do: 'follow', target: 'lead', ...order }, ...x });
test('好幾隊都跟同一隊、都沒寫 slot：照分隊先後一隊接一隊往後排', () => {
  assert.deepEqual(goals([lead(), tail('a', {}, { count: 3, more: { ammo: {}, formation: { type: 'column', spacingM: 600 } } }), tail('b'), tail('c', { do: 'escort' })]), { a: [0, 1200], b: [0, 3000], c: [0, 3600] });
  assert.deepEqual(goals([lead(), tail('a', { slot: 5 }), tail('b')]), { a: [0, 3000], b: [0, 1200] }, '有寫的站自己寫的位置，不佔別人的'); assert.deepEqual(goals([lead(), tail('a', { target: 'b' }), tail('b')]), { a: [60, 9000], b: [0, 1200] }, '跟的不是同一隊，不用讓；沒寫隊形的當橫隊');
});
test('自己排圓陣的跟著別隊：目的地是他們的正中間；跟在 V 字、圓陣後面的站在最後', () => {
  const ring = { count: 4, more: { ammo: {}, formation: { type: 'ring', spacingM: 1500, around: 'lead' } } }; assert.deepEqual(goals([lead(3), tail('a', { do: 'escort' }, ring), tail('b')]), { a: [0, 600], b: [0, 1800] });
  assert.deepEqual(goals([lead(3, { type: 'vee', spacingM: 1000 }), tail('a')]).a, [1415, 1415]); assert.deepEqual(goals([lead(4, { type: 'ring', spacingM: 1000 }), tail('a')]).a, [0, 2000], '圓心在原點，排到圓的後面');
});
test('用不完的彈，開場寫 0：這一段打不出去，帶到下一段還是 0；寫一半的照樣用不完', async () => {
  const { carryIn, applyCarry } = await import('../carry.js'); assert.ok(carryIn && applyCarry);
  const units = { ...T.units, post: { ...SPECS.post, loadouts: {}, mounts: [{ part: 'm1', weapon: 'gun', rounds: null }] } }, go = more => { const b = open({ ...alone, endWhen: { t: 8 }, tables: { ...T, units }, groups: [group('g', 'red', 'post', [0, 0, 0], { order: { to: 'g', do: 'attack', target: 'foe' }, more }), group('foe', 'blue', 'hull', [900, 0, 0], quiet)] }), { ev, r } = finish(b); return { n: of(ev, 'fire').filter(e => e.who === 1).length, ammo: JSON.parse(JSON.stringify(r.units[0].ammo)) }; };
  const none = go({ initial: { ammo: 0 } }); assert.deepEqual(none, { n: 0, ammo: { gun: 0 } }); assert.deepEqual(go({ carried: [{ ammo: none.ammo }] }), none); assert.deepEqual(go({ carried: [{ cap: { ammo: 0 } }] }), none, '帶入時壓到 0 的也一樣');
  const half = go({ initial: { ammo: 0.5 } }); assert.ok(half.n > 5); assert.deepEqual(half.ammo, {});
});
const units = { ...SPECS, deck: { ...SPECS.deck, carries: [{ what: 'jet', count: 4, intervalSec: 5, exit: 'deck' }] } };
/** 第 5 秒出事，第 10 秒叫它放飛 */
const cv = (act, more = {}, pose) => { const S = BEHAVIORS.surface, b = open({ ...alone, endWhen: { t: 60 }, goal: { ...WIN, win: { 'flightdeck-out': { group: 'cv', atLeast: 1 } } }, tables: { ...T, units }, events: act ? [{ id: 'x', when: { t: 5 }, do: act }] : [], groups: [group('cv', 'red', 'deck', [0, 0, 0], { more: { ammo: {}, ...more } }), group('air', 'red', 'jet', [0, 0, 0], { count: 4, speed: 100, enter: 'event', more: { aboard: 'cv', ammo: {} } })] }, pose ? { behaviors: { ...BEHAVIORS, surface: { ...S, pose(s, y) { S.pose(s, y); pose(s, y); } } } } : {}); run(b, 10); b.command({ to: 'cv', do: 'launch', group: 'air', then: { do: 'hold', at: [0, 800, -8000] } }); run(b, 30); const out = named(b, 'air').length; return [out, finish(b).r.outcome]; };
test('放不了飛機的條件只有一份：甲板全壞、停電、歪超過 8 度，飛機放不出來，任務也算「不能起飛」', () => {
  const won = cv(null); assert.equal(won[0], 4); assert.notEqual(won[1], 'win'); assert.deepEqual(cv({ zone: 'cv', set: { deck: 'destroyed' } }), [0, 'win']); assert.deepEqual(cv(null, { initial: { power: 'off' } }), [0, 'win']);
  const lean = deg => cv(null, {}, (_s, y) => { y.heel = -deg * Math.PI / 180; }); assert.deepEqual(lean(9), [0, 'win']); assert.deepEqual(lean(7), won);
});
