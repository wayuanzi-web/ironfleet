// 每秒 60 次與 20 次比：沉不沉一局都不能不同、沉法不同 5% 以內、時間差 15 秒以內。全部 304 局在 rate-*.full.test.mjs（每日全套跑）
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { compare, dice, game, way, wild } from './shots.mjs';
const A = makeFlood({ hz: 60 }); const B = makeFlood();
const same = (r) => { assert.ok(r.sunk > 0, '至少要有一局沉'); assert.equal(r.differ, 0); assert.ok(r.way <= r.sunk * 0.05, `沉法不同 ${r.way}/${r.sunk}`); assert.ok(r.sec <= 15, `最多差 ${r.sec} 秒`); };
test('步長 60 與 20：戰艦三局', () => { const r = dice(21); const s = game('bb'); same(compare(A, B, s, [way('cap-left', r), way('stern2', r), way('magazine-1', r, { mags: [[0, 11, s.turrets[0].at[2]]] })])); });
test('步長 60 與 20：航母、驅逐艦各兩局', () => { same(compare(A, B, game('cv'), [7, 11].map((n) => wild(dice(n), 128, 12.5, 9, 12)))); same(compare(A, B, game('dd'), [1, 2].map((n) => wild(dice(n), 59, 5, 6, 8)))); });
