// 等結果的時候電腦把玩家那架開去哪：先做贏還差的那一個，贏了再看星星。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run } from './lab.js';
import { SIT, group } from './fakes.js';

const yes = { win: true }, drop = { released: { store: 'egg', atLeast: 1 } };
/** 敵人看得到家；投完就按離開 @param {any} win @param {any} star @param {number} home 家在南邊幾公尺 */
function leave(win, star, home) {
  const b = open({ groups: [group('foe', 'red', 'hull', [0, 0, 1400])], goal: { win, stars: [yes, star, yes], hold: false }, role: { home: [0, 600, home], start: { at: [0, 600, 3000], hdg: 0, speed: 160 } } });
  b.sit(SIT); b.step(60); b.act('drop.main', 4); b.step(180); b.act('tmp.return'); run(b, 1850); const r = b.result(); return { r, sec: b.clock.step / 60 };
}
test('贏要甩掉、星星要回家：先甩掉，贏了再飛回家，兩個都拿到；按的時候在家、離家 6 公里都一樣', () => {
  for (const home of [3000, 8500]) { const { r, sec } = leave({ all: [drop, { escape: { sec: 60 } }] }, { returned: true }, home); assert.deepEqual([r.outcome, r.ended, r.stars[1].ok], ['win', 'over', true], `家在 ${home}`); assert.ok(sec < 600, `${sec} 秒`); }
});
test('反過來，贏要回家、星星要甩掉：先回家', () => { const { r, sec } = leave({ all: [drop, { returned: true }] }, { escape: { sec: 60 } }, 8500); assert.equal(r.outcome, 'win'); assert.ok(sec < 600, `${sec} 秒`); });
