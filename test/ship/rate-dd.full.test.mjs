// 304 局的一部分，每日全套跑；要自己跑：FULL=1 node --test test/ship/rate-dd.full.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { compare, dice, FULL, game, wild } from './shots.mjs';
test('步長 60 與 20：驅逐艦邊緣 80 局', { skip: !FULL && '每日全套才跑' }, (t) => {
  const r = dice(14); const s = game('dd'); const list = Array.from({ length: 80 }, () => wild(r, 59, 5, 1, 5));
  const c = compare(makeFlood({ hz: 60 }), makeFlood(), s, list); t.diagnostic(JSON.stringify(c));
  assert.equal(c.differ, 0); assert.ok(c.way <= c.sunk * 0.05); assert.ok(c.sec <= 15);
});
