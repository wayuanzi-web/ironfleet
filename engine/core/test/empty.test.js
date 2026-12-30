// 前段換算出 0 個的分隊：名單上有這一隊，沒有半個單位。開得了場、打得完，也不報沒有主詞的事。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './lab.js';
import { group } from './fakes.js';

const X = (none = {}, more = [], x = {}) => ({ player: null, roles: [], endWhen: { t: 6 }, groups: [group('bb', 'red', 'hull', [0, 0, 0]), group('none', 'red', 'hull', [500, 0, 0], { count: 0, ...none }), group('foe', 'blue', 'post', [3000, 0, 0]), ...more], events: [], ...x });
/** 打到收場，中間存讀一次 */
const play = s => { const b = open(s), ev = []; let c = null; for (let i = 0; i < 900 && !b.result(); i++) { b.step(1); c?.step(1); if (i === 100) c = b.core.restoreBattle(b.save(), b.rules); ev.push(...b.drain()); } assert.ok(b.result(), '收得了場'); if (c) assert.equal(c.hash(), b.hash()); return { b, ev, said: ev.filter(e => e.kind === 'order-state') }; };

test('0 個的分隊：每一種命令、從哪裡下的都安靜跳過', () => {
  for (const d of ['goto', 'hold', 'patrol', 'follow', 'escort', 'attack', 'attack-area', 'retreat', 'withdraw', 'launch']) {
    const c = { to: 'none', do: d, at: [900, 0, 0], area: { at: [900, 0, 0], r: 100 }, target: d === 'follow' || d === 'escort' ? 'bb' : 'foe', group: 'bb', speedFrac: 0.5 };
    for (const s of [X({ order: c }), X({ standing: c }), X({}, [], { events: [{ id: 'e', when: { t: 1 }, do: { order: c } }] })]) assert.deepEqual(play(s).said, [], d);
  }
});
test('別人碰到 0 個的分隊：打它、跟它的當作目標沒了；叫它進場、改它的分區沒有事', () => {
  for (const d of ['follow', 'escort', 'attack']) { const { said } = play(X({}, [group('b2', 'red', 'hull', [900, 0, 900], { order: { to: 'b2', do: d, target: 'none' } })])); assert.deepEqual(said.map(e => [e.data.state, e.data.why]), [['done', 'target-gone']], d); assert.ok(said.every(e => e.who)); }
  for (const act of [{ spawn: 'none' }, { zone: 'none', set: { a: 'destroyed' } }]) assert.equal(play(X({}, [], { events: [{ id: 'e', when: { t: 1 }, do: act }] })).ev.filter(e => e.kind === 'spawn').length, 0);
});
test('母艦那一隊 0 個：飛機和母艦前一段沉了一樣，從空中開始', () => {
  const { b, ev } = play(X({}, [group('cap', 'red', 'jet', [0, 0, 0], { more: { aboard: 'none' } })])), u = [...b.snapshot().units.values()].find(x => x.group === 'cap'); assert.ok(u && u.pos[1] > 250, String(u?.pos)); assert.equal(ev.filter(e => e.kind === 'spawn').length, 0, '開場就在外面，不是中途進場');
});
