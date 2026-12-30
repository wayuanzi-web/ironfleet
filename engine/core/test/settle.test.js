// 到了這一段的收場、只在等彈落地的時候：不算進場長上限，時間表寫死的收場也不再理會。只有一段的；好幾段的在 test/core/chain-battle.test.js。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './lab.js';
import { SIT, RULES, group } from './fakes.js';

const yes = { win: true }, HIT = { destroy: { group: 'bb' } }, ASK = t => ({ id: 'ask', when: { t }, do: { end: true, ask: true } }), END = (t, end) => ({ id: 'over', when: { t }, do: { end } });
const cap = sec => ({ failAfterSec: sec, usedSec: 0, refillSec: {}, respawnSec: 3, comboSec: 10, showCombo: true });
/** 第 14.9 秒投下、第 28 秒多才打中的同一顆炸彈；第 15 秒按 `key` @param {any} x @param {string} [key] @param {any} [win] */
function drop(x, key, win = HIT) {
  const b = open({ groups: [group('bb', 'red', 'post', [0, 0, -987])], goal: { win, stars: [yes, yes, yes], hold: false }, rampage: cap(20), ...x, role: { start: { at: [0, 900, 3000], hdg: 0, speed: 160 }, ...x.role } });
  b.sit(SIT); b.step(894); assert.equal(b.act('drop.main', 4), ''); b.step(6); if (key) assert.equal(b.act(key), ''); while (!b.result() && b.clock.step < 9000) b.step(1); const r = b.result(); return { b, r, sec: r.step / 60, got: [r.outcome, r.ended] };
}
test('同一顆炸彈：到時間收場的、按「看結算」的，等落地都不算進上限，都贏在同一刻', () => {
  const a = drop({ endWhen: { t: 15 } }), b = drop({ events: [ASK(12)] }, 'tmp.result'); assert.deepEqual([a.got, b.got], [['win', 'over'], ['win', 'over']]); assert.ok(a.sec > 28 && Math.abs(a.sec - b.sec) < 0.1, `${a.sec}、${b.sec}`);
  for (const x of [a, b]) { assert.ok(Math.abs(x.r.waited - (x.r.step - 900)) <= 8, `等了 ${x.r.waited} 步`); assert.ok(Math.abs(x.b.snapshot().rampage.timeLeftSec - 5) < 0.2); }
});
test('「看結算」出來以前就按離開的：照算進上限，先走不會比留下來好；等到它出來才開始不算', () => {
  const early = drop({}, 'tmp.return'); assert.deepEqual([early.got, early.r.waited], [['lose', 'timeout'], 0]); assert.ok(Math.abs(early.sec - 20) < 0.2);
  const later = drop({ events: [ASK(18)] }, 'tmp.return'); assert.deepEqual(later.got, ['win', 'over']); assert.ok(Math.abs(later.r.waited - (later.r.step - 1080)) <= 8, `${later.r.waited}`);
});
test('按「看結算」以後還在往回飛的：照舊等它到，照算進上限；沒有上限就飛得到', () => {
  const role = { home: [0, 600, 6000] }, win = { all: [HIT, { returned: true }] }, x = drop({ events: [ASK(12)], role }, 'tmp.result', win); assert.deepEqual([x.got, x.r.waited], [['lose', 'timeout'], 0]);
  const free = drop({ events: [ASK(12)], role, rampage: null }, 'tmp.result', win); assert.equal(free.r.outcome, 'win'); assert.ok(free.sec > 30, `${free.sec}`);
});
test('等落地的時候，時間表寫死的輸贏不再理會；收場以前到的、提早按離開以後到的照算', () => {
  assert.deepEqual(drop({ endWhen: { t: 15 }, events: [END(20, 'lose')] }).got, ['win', 'over']); assert.deepEqual(drop({ events: [ASK(12), END(20, 'lose')] }, 'tmp.result').got, ['win', 'over']);
  const far = { groups: [group('bb', 'red', 'post', [0, 0, -9000])] }; assert.deepEqual(drop({ ...far, endWhen: { t: 15 }, events: [END(20, 'win')] }).got, ['lose', 'over'], '寫死的贏也一樣');
  assert.deepEqual(drop({ endWhen: { t: 19 }, events: [END(17, 'lose')] }).got, ['lose', 'script-lose']); const early = drop({ rampage: null, events: [END(20, 'lose')] }, 'tmp.return'); assert.deepEqual(early.got, ['lose', 'script-lose'], '先按離開躲不掉');
});
test('等的途中存檔、還原：收在同一步，結果相同；上一版格式的存檔說不能讀，不丟例外', () => {
  const b = open({ groups: [group('bb', 'red', 'post', [0, 0, -987])], goal: { win: HIT, stars: [yes, yes, yes], hold: false }, rampage: cap(20), events: [ASK(12), END(22, 'lose')], role: { start: { at: [0, 900, 3000], hdg: 0, speed: 160 } } });
  b.sit(SIT); b.step(894); b.act('drop.main', 4); b.step(6); b.act('tmp.result'); b.step(420); const save = b.save(), c = b.core.restoreBattle(structuredClone(save), RULES); assert.equal(b.result(), null); assert.notEqual(typeof c, 'string', String(c));
  while (!b.result()) { b.step(1); c.step(1); } assert.equal(c.hash(), b.hash()); assert.deepEqual(c.result(), b.result()); assert.equal(b.result().outcome, 'win'); assert.equal(b.core.restoreBattle({ ...save, schema: save.schema - 1 }, RULES), 'save-schema');
});
