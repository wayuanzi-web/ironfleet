// 304 局的一部分，每日全套跑；要自己跑：FULL=1 node --test test/ship/rate-ten.full.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { compare, dice, FULL, game, TEN, way, wild } from './shots.mjs';
test('步長 60 與 20：十種打法各 8 局、亂打 24 局', { skip: !FULL && '每日全套才跑' }, (t) => {
  const r = dice(11); const s = game('bb'); const m = s.turrets.slice(0, 3).map((t) => [0, 11, t.at[2]]); const list = [...TEN.flatMap((w) => Array.from({ length: 8 }, () => way(w, r, { mags: m }))), ...Array.from({ length: 24 }, () => wild(r, 131, 18.5, 4, 8))];
  const c = compare(makeFlood({ hz: 60 }), makeFlood(), s, list); t.diagnostic(JSON.stringify(c));
  assert.equal(c.differ, 0); assert.ok(c.way <= c.sunk * 0.05); assert.ok(c.sec <= 15);
});
