// 條件「側傾幾度」：戰役檔寫度，核心也拿度比。換算那一層不可以動它。
const test = require('node:test');
const assert = require('node:assert/strict');
const { condition } = require('../../../engine/schema/ready.js');
const { LEAVES } = require('../../../engine/core/conditions.js');

/** 真的核心：一艘船一直側傾這麼多度，過了 sec 秒，條件成立了沒 */
function holds(cond, deg, sec = 2) {
  const leaf = LEAVES.heel(cond.heel, { R: { ids: () => [1], by: () => ({ body: { heel: (deg * Math.PI) / 180 } }) } });
  for (let i = 0; i < sec * 60; i++) leaf.poll(1);
  return leaf.read().ok;
}

test('寫 10 度，換完還是 10', () => {
  assert.deepEqual(condition({ heel: { group: 'x', atLeast: 10 } }), { heel: { group: 'x', atLeast: 10 } });
  assert.equal(condition({ any: [{ heel: { group: 'x', atLeast: 10 } }] }).any[0].heel.atLeast, 10);
});

test('寫 10 度，核心側傾 9 度不成立、11 度成立，左右都算，要斜滿一秒', () => {
  const c = condition({ heel: { group: 'x', atLeast: 10 } });
  assert.deepEqual([9, 11, -9, -11].map((d) => holds(c, d)), [false, true, false, true]);
  assert.equal(holds(c, 11, 0.5), false);
});
