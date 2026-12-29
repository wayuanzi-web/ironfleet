'use strict';
// 只有一段的戰役怎麼判：補第 7 輪審核指出 07-single/check.mjs 沒蓋到的（建議 7）。每一條都故意改壞參考程式試過，會紅。
// 1-3a 寫進 engine/core/ 時，這一檔跟著改讀正式的。離開以後能不能取消、要等多久由 0-5e 定，這裡不寫死
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const DIR = path.resolve(__dirname, '../../../docs/plans');
const FILE = process.env.SINGLE_RUN || path.join(DIR, '07-single/single.mjs'); // 改壞的那一份從環境變數指過來
const skip = !fs.existsSync(FILE) && '參考程式已經刪掉';
const load = () => import(FILE);
const KINDS = JSON.parse(fs.readFileSync(path.join(DIR, '08-conditions.json'), 'utf8'));
const WIN = { win: true };
const goal = (win, more = {}) => ({ win, stars: [WIN, WIN, WIN], hold: false, ...more });
/** `at`：條件 → 第幾秒起成立；`world(t)`：那一秒其他的事。回傳「收場 輸贏 三顆星 第幾秒」 */
async function play(g, at, world = () => ({})) {
  const { begin, tick, settleOne } = await load();
  let st = begin();
  for (let sec = 0; sec <= 2000; sec++) {
    const w = { sec, seen: (c) => sec >= (at[Object.keys(c)[0]] ?? Infinity), ...world(sec) };
    st = tick(st, g, w);
    if (!st.ended) continue;
    const r = settleOne(g, st.ended, w.seen, st);
    return `${st.ended} ${r.outcome} ${r.stars.map((s) => +s.ok).join('')} ${sec}`;
  }
  return '收不了場';
}
const press = (key, n) => (t) => ({ key: t === n ? key : null });
const mix = (...f) => (t) => Object.assign({}, ...f.map((g) => g(t)));
const sinking = (spans) => (t) => ({ sinking: (g) => !!spans[g] && t >= spans[g][0] && t < spans[g][1] });
const BB = { sink: { group: 'bb' } };

test('停手等結果的時候：場長上限到了是輸，輸的條件成立也是輸', { skip }, async () => {
  const wait = mix(press('leave', 100), sinking({ bb: [50, 300] }));
  assert.strictEqual(await play(goal(BB), { sink: 300 }, wait), 'over win 111 300', '沒事的話等到沉');
  assert.strictEqual(await play(goal(BB), { sink: 300 }, mix(wait, (t) => ({ timeUp: t >= 200 }))), 'timeout lose 000 200');
  assert.strictEqual(await play(goal(BB, { lose: { 'protect-failed': {} } }), { sink: 300, 'protect-failed': 200 }, wait), 'failed lose 000 200');
});
test('贏了以後不給「重來」，要守的也一樣', { skip }, async () => {
  const { begin, canRetry } = await load();
  const w = { sec: 10, seen: () => false };
  for (const hold of [false, true]) {
    assert.strictEqual(canRetry(goal(BB, { hold }), begin(), w), true);
    assert.strictEqual(canRetry(goal(BB, { hold }), { ...begin(), wonAt: 5 }, w), false);
  }
});
test('換任務時，部分達成每一條也算好要不要守到收場', { skip }, async () => {
  const { goalOf } = await load();
  const G = { historic: { win: BB, stars: [WIN, WIN, WIN], partial: [{ when: { protect: { atLeast: 3 } }, stars: 1 }, { when: { hit: { atLeast: 1 } }, stars: 1 }] } };
  const B = { chains: [{ id: 'k', steps: [{ seg: 's' }] }], segments: [{ id: 's', roles: { p: { goal: G } } }] };
  const run = { chain: 'k', arms: 'historic', rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [{ kind: 'seg', seg: 's', role: 'p' }] };
  const g = goalOf(run, B, (x) => x, KINDS);
  assert.deepStrictEqual([g.hold, ...g.partial.map((p) => p.hold)], [false, true, false]);
});
test('離開那一步已經拿不到的，之後不為它多等：贏、星星都一樣', { skip }, async () => {
  // 離開時只有 bb 在沉；240 秒起友軍又打中 b2，和玩家無關
  const w = mix(press('leave', 100), sinking({ bb: [50, 250], b2: [240, 400] }));
  assert.strictEqual(await play(goal(BB, { stars: [WIN, WIN, { cleared: { group: 'b2' } }] }), { sink: 250 }, w), 'over win 110 250', '星星');
  assert.strictEqual(await play(goal({ cleared: { group: 'b2' } }, { partial: [{ when: BB, stars: 1 }] }), { sink: 250 }, w), 'over partial 000 250', '贏');
});
test('有順序的：做過的那幾步不算「還會變」', { skip }, async () => {
  const steps = [{ disabled: { group: 'bb' } }, { capture: { area: 'a' } }];
  assert.strictEqual(await play(goal({ hit: {} }, { stars: [WIN, WIN, { sequence: { steps } }] }), { hit: 100, disabled: 90 }, sinking({ bb: [80, 300] })), 'won win 110 100');
});
test('停手以後等不等，四種條件各歸各類', { skip }, async () => {
  // [彈在飛等不等, 船在沉等不等]。佔住要人在場上；護航清掉多少看船沉；近身、敵人退走只看打出去的那幾發
  for (const [name, shot, harm] of [['close', true, false], ['capture', false, false], ['cleared', true, true], ['enemy-withdraw', true, false]]) {
    const g = goal({ hit: {} }, { stars: [WIN, WIN, { [name]: { group: 'bb' } }] });
    const until = async (w) => +(await play(g, { hit: 100 }, w)).split(' ').pop();
    assert.strictEqual(await until((t) => ({ inflight: t < 130 })), shot ? 130 : 100, `${name}：彈在飛`);
    assert.strictEqual(await until(sinking({ bb: [50, 200] })), harm ? 200 : 100, `${name}：船在沉`);
  }
});
