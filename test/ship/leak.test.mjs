// 殘段漏氣、每秒 10 步也要穩：每艘有沉沒資料的船，每座彈藥庫與燃料庫各誘爆一次。每秒 20、30 步的那兩套在 leak.full.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { blast, fleet } from './blast.mjs';
import { dice, shoot, unit, way } from './shots.mjs';
// 這裡的大和要當「翻過去也不會殉爆的船」，前提寫明，不跟著資料變
const F = makeFlood(); const bb0 = unit('yamato-1945'); const bb = { ...bb0, magazine: { ...bb0.magazine, capsize: false } }; const ca = unit('myoko-1942');
/** 照打法打完，走 sec 秒 */
const run = (sink, tuned, hits, sec, depth = 5000, f = F) => { const s = f.create(sink, tuned); let i = 0; for (let n = 0; n < sec * f.hz && !s.under; n++) { while (i < hits.length && n / f.hz >= hits[i][0]) { shoot(f, s, hits[i][1], hits[i][2]); i++; } f.step(s, depth); } return s; };
const zigzag = Array.from({ length: 6 }, (_, i) => [i * 4, 'torpedo', [(i % 2 ? 1 : -1) * 18.5, -3, 118 * (-0.6 + 0.24 * i)]]);
const left = way('cap-left', dice(3)); const cut = (s) => s.S.B.some((b) => b.kind === 'seg'); const dry = (sink) => ({ ...sink, knobs: { ...sink.knobs, airSec: 0 } });

for (const sink of fleet()) test(`每秒 10 步，${sink.id} 每座庫各誘爆一次：沒有 NaN、不跳、沉得下去、存檔讀回相同`, () => { for (const m of sink.magazines) blast(sink, m.id, 10); });

test('翻覆後殉爆斷成幾截：左右交錯六枚，900 秒內整艘看不見；不漏氣就一直浮著', () => {
  const on = { magazine: { capsize: true } }; const s = run(bb, on, zigzag, 900); assert.ok(cut(s)); assert.equal(F.pose(s).state, 'under'); assert.equal(F.pose(run(dry(bb), on, zigzag, 900)).state, 'dying');
});
test('沒斷的船倒扣浮著：進入沉沒中 300 秒以內和不漏氣的一樣，之後才漏，沉得下去', () => {
  for (const sink of [bb, ca]) {
    const hits = sink === bb ? left : [0, 6, 12, 18].map((t, i) => [t, 'torpedo', [-sink.beamWlM / 2, -3, sink.lengthM / 2 * [-0.2, 0.02, 0.25, 0.02][i]]]);
    const a = F.create(sink); const b = F.create(dry(sink)); let i = 0; let n = 0;
    for (; a.dyingAt < 0 || a.t - a.dyingAt < 299; n++) { while (i < hits.length && n / 20 >= hits[i][0]) { for (const s of [a, b]) shoot(F, s, hits[i][1], hits[i][2]); i++; } F.step(a, 5000); F.step(b, 5000); if (n % 20 === 0) assert.deepEqual(F.pose(a), F.pose(b), `${sink.id} ${a.t}`); assert.ok(n < 20 * 900); }
    assert.equal(cut(a), false); assert.equal(F.pose(a).state, 'dying'); for (n = 0; n < 20 * 400; n++) { F.step(a, 5000); F.step(b, 5000); } assert.equal(F.pose(a).state, 'under', sink.id); assert.equal(F.pose(b).state, 'dying', sink.id);
  }
});
test('擱淺、坐底、翻在淺水的照舊留著：再等 10 分鐘，樣子不變，也不漏氣', () => {
  const seen = new Set(); const six = zigzag.map(([, k, at]) => [0, k, at]);
  for (const [hits, depth] of [[left.slice(0, 2), 11], [six, 13], [left, 25]]) {
    const s = run(bb, {}, hits, 600, depth); const p = F.pose(s); assert.ok(['aground', 'settled', 'capsized'].includes(p.state), `${depth}：${p.state}`); seen.add(p.state);
    for (let n = 0; n < 20 * 600; n++) F.step(s, depth); assert.deepEqual(F.pose(s), p); assert.ok(s.S.B.every((b) => b.la < 0 && b.alive === 1));
  }
  assert.deepEqual([...seen].sort(), ['aground', 'capsized', 'settled']);
});
test('斷成幾截、淺水：每秒 10 步也停得住，不會一直抖', () => { const f = makeFlood({ hz: 10 }); const sink = unit('genyo-1944'); const s = f.create(sink); for (let i = 0; i < 3; i++) f.strike(s, { by: 'bomb', magazine: 'T3C' }); for (let n = 0; n < 10 * 900 && !s.rest; n++) f.step(s, 25); assert.ok(s.rest, '停住了'); });
