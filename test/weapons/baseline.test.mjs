// 每種武器 1,000 次，和經典版（classic/baseline.json，量法在 classic/measure.mjs）比命中率、飛行時間、射程。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { N, RING, scene, sum } from './cases.mjs';
import { flight, sea, weapon } from './rig.mjs';
import { gun } from '../../engine/weapons/gun/index.js';
import { bomb } from '../../engine/weapons/bomb/index.js';
const OLD = JSON.parse(fs.readFileSync(new URL('classic/baseline.json', import.meta.url), 'utf8')), far = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
/** 容許差：命中率 5 個百分點；飛行時間、射程 5% */
const HIT = 0.05, REL = 0.05;
export function close(t, kind, got, old = OLD[kind]) {
  t.diagnostic(`${kind}：命中 ${got.hit}（經典 ${old.hit}）、飛行 ${got.sec} 秒（${old.sec}）、射程中位 ${got.midM}（${old.midM}）、最遠 5% ${got.farM}（${old.farM}）`);
  assert.equal(got.n, N); assert.ok(Math.abs(got.hit - old.hit) <= HIT, `${kind} 命中率`); for (const k of ['sec', 'midM', 'farM']) assert.ok(Math.abs(got[k] / old[k] - 1) <= REL, `${kind} ${k}`);
}
const all = (kind, one) => sum(Array.from({ length: N }, (_, i) => { const s = scene(kind, i); return { m: s.foe ? far(s.pos, s.foe.pos) : 0, ...one(s) }; }));

test('機砲 1,000 次', (t) => { const w = weapon('gun-20'); close(t, 'gun', all('gun', (s) => flight(gun, w, s))); });
test('炸彈 1,000 次：瞄的是經典版算的落點，落在 15 公尺內算中', (t) => {
  const w = weapon('mk83'), plain = { ...w, dragK: 0 }, world = sea();
  const go = (x) => all('bomb', (s) => { const a = flight(bomb, x, s, { world }), z = flight(bomb, plain, s, { world }); return { hit: Math.hypot(...s.aim) < RING, sec: a.sec, m: Math.hypot(a.at[0], a.at[2]), off: far(a.at, z.at) }; });
  close(t, 'bomb', go(plain)); close(t, 'bomb', go(w));
});
