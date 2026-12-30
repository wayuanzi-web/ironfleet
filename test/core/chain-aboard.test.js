// 搭載加好幾段：收回船上也算清掉。同一條條件，同一架在整條鏈只算一次；以前沒有替這一條數過的照算；寫了 `segment`、`eachSegment` 的只看那一段。
import test from 'node:test';
import assert from 'node:assert/strict';
import { condKey } from '../../engine/core/index.js';
import { pile } from '../../engine/core/tally.js';
import { chainOf, check, cleared, count } from './aboard-play.mjs';
import { battle, campaign, enter, group, part, start, SPECS } from './chain-fight.mjs';
import { setup } from '../../engine/core/test/fakes.js';

/** 放出來、第 20 秒叫回船上、第 200 秒收場 */ const HOME = { sec: 200, acts: [[1, 'launch'], [20, 'home']] };
const AGAIN = { sec: 200, acts: [[1, 'launch'], [20, 'home'], [190, 'launch']] }, IDLE = { sec: 5, acts: [] }, OUT = { sec: 8, acts: [[1, 'launch']] };
const SHOT = { sec: 20, acts: [[1, 'launch'], [10, 'mine', 0], [12, 'mine', 1]] }, BOOM = { sec: 20, acts: [[1, 'launch'], [12, 'boom']] };
/** 一段接一段，飛機跟著帶 */ const chain = (...l) => l.map((s, i) => i ? { ...s, from: i - 1 } : s);

// ［經過, 每一段, 整條鏈的任務, 贏不贏, 每一段數到幾架, 任務寫的那一條數到幾架］
const ROWS = [
  ['第一段自己收回，第二段玩家親手打掉兩架，只算玩家的', chain(HOME, SHOT), cleared({ by: 'player', atLeast: 2 }), true, [0, 2]],
  ['第一段收回，第二段打掉，只問第二段', chain(HOME, BOOM), cleared({ atLeast: 'all', segment: 's1' }), true, [2, 2]],
  ['第一段收回，第二段打掉，每一段都要', chain(HOME, BOOM), cleared({ atLeast: 'all', eachSegment: true }), true, [2, 2]],
  ['收回、又放出來，還在飛就過段，第二段打掉：只有兩架', chain(AGAIN, BOOM), cleared({ atLeast: 3 }), false, [2, 2]],
  ['三段：收回、沒放出來、打掉：只有兩架', chain(HOME, IDLE, BOOM), cleared({ atLeast: 3 }), false, [2, 0, 2]],
  ['三段：收回、放出來沒打掉、打掉：只有兩架', chain(HOME, OUT, BOOM), cleared({ atLeast: 3 }), false, [2, 0, 2]],
  // 這幾種本來就對，不可以改壞
  ['收回再打掉，要兩架', chain(HOME, BOOM), cleared({ atLeast: 2 }), true, [2, 2]],
  ['沒有收回去的，第二段打掉才算', chain(OUT, BOOM), cleared({ atLeast: 2 }), true, [0, 2]],
  ['第二段是新的一批，不是同一架：四架', [HOME, BOOM], cleared({ atLeast: 4 }), true, [2, 2]],
  ['第二段才第一次收回，第三段打掉：兩架', chain(OUT, HOME, BOOM), cleared({ atLeast: 3 }), false, [0, 2, 2]],
  ['收回三次：兩架', chain(HOME, HOME, HOME), cleared({ atLeast: 3 }), false, [2, 2, 2]],
];
for (const [name, segs, goal, win, have] of ROWS) test(`清掉幾架，跨段：${name}`, () => {
  const { bad, x } = check(segs, [goal]); assert.deepEqual(bad, [], '戰鬥中、judge()、結算都和一架一架數的一樣'); const { atLeast, segment, eachSegment, ...a } = goal.cleared;
  assert.deepEqual(x.fights.map(f => f.tally[condKey({ cleared: a })].have), have); assert.equal(x.end.outcome, win ? 'win' : 'lose'); assert.equal(x.fights.at(-1).outcome, win ? 'win' : 'lose'); assert.equal(x.judge(goal), win);
});

test('每一段各自的任務：只看自己這一段，前一段收回過的照算', () => {
  const x = chainOf(chain(HOME, BOOM), null); assert.deepEqual(x.fights.map(f => f.outcome), ['win', 'win']); assert.equal(x.end.outcome, 'win');
  const y = chainOf(chain(HOME, OUT), null); assert.deepEqual(y.fights.map(f => f.outcome), ['win', 'lose']);
});

test('亂數排收回、放出來、打掉、還在飛就過段、隔幾段、換新的一批、中途存檔還原：和一架一架數的完全一樣', () => {
  const r = count(0, 90); assert.deepEqual(r.bad, []); assert.ok(r.again > 25 && r.late > 4 && r.yes > 30, JSON.stringify(r));
});

test('停手等落地的時候，機庫不再放飛機出來：收場以前在排隊的留在船上，帶到下一段是還沒進場', () => {
  const T = setup().tables, tables = { ...T, units: { ...T.units, deck: { ...SPECS.deck, carries: [{ what: 'jet', count: 4, intervalSec: 5, exit: 'deck' }] } } }, go = sec => {
    const B = campaign([part('one', { endWhen: { t: sec }, more: { tables }, events: [{ id: 'go', when: { t: 3 }, do: { order: 'cv', to: { do: 'launch', group: 'air' } } }],
      groups: [group('ours', 'blue', 'hull', [0, 0, 0]), group('raid', 'red', 'jet', [0, 500, 3000], { speed: 160, more: { loadout: 'fish' }, order: { to: 'raid', do: 'attack', target: 'ours', releaseM: 2500 } }), group('cv', 'red', 'deck', [9000, 0, 0]), group('air', 'red', 'jet', [9000, 0, 0], { count: 4, speed: 100, enter: 'event', more: { aboard: 'cv', ammo: {} } })] }), part('two', { fresh: ['bb', 'pilot'] })], { win: { protect: { group: 'ours' } } });
    const x = battle(enter(start(B), B), B); return { x, out: x.ev.filter(e => e.kind === 'spawn' && e.data.from !== undefined).map(e => Math.round(e.step / 60)) }; };
  assert.deepEqual(go(60).out, [3, 8, 13, 18], '沒收場的話，後面還會一直放'); const { x, out } = go(12);
  assert.ok(x.sec > 60, `魚雷還沒到，要等：${x.sec}`); assert.deepEqual(out, [3, 8]); assert.deepEqual(x.r.units.filter(u => u.group === 'air').map(u => u.left), [null, null, 'not-entered', 'not-entered']);
});

test('以前的紀錄沒有記數過哪幾架：照加，不當掉；有記的同一架只算一次', () => {
  const c = cleared({ atLeast: 3 }), old = have => ({ have, of: 4 }), now = (...who) => ({ have: who.length, of: 4, who });
  assert.deepEqual(pile(c, [old(2), old(1)]), { have: 3, of: 4 }); assert.deepEqual(pile(c, [now('0:2', '0:3'), now('0:3')]), { have: 2, of: 4, who: ['0:2', '0:3'] });
  assert.deepEqual(pile(c, [old(2), undefined, now('0:3'), now('0:3', '1:4')]), { have: 4, of: 4, who: ['0:3', '1:4'] });
});
