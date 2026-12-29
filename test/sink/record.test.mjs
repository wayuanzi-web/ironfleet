// 錄製：背景執行緒走的那一支，和經典版逐位元相同；從模擬交接出來的，沉法和模擬定案的一樣。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { tape } from '../../engine/fx/sink/tape.js';
import { differs } from '../../engine/fx/sink/judge.js';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { sample } from '../../engine/ship/flood/record.js';
import { classic, dice, FULL, play, TEN, unit, way } from '../ship/shots.mjs';
// 基準只有一份：test/ship/classic.test.mjs 的那張表（經典版 3c6898f 算出來的），這裡讀它，不抄第二份
const BASE = (0, eval)(`(${/const BASE = (\{[\s\S]*?\n\});/.exec(readFileSync(new URL('../ship/classic.test.mjs', import.meta.url), 'utf8'))[1]})`);
const hash = r => { const h = createHash('sha256'); for (const k of 'PKWG') h.update(Buffer.from(r[k].buffer, r[k].byteOffset, r[k].byteLength)); return h.digest('hex').slice(0, 16); };
for (const [id, name] of [['bb', '戰艦'], ['cv', '航母'], ['dd', '驅逐艦']]) test(`${name}：演出用的錄製，每一種情境和經典版逐位元相同`, () => {
  const s = classic(id); assert.ok(Object.keys(BASE[id]).length >= 7); for (const [k, want] of Object.entries(BASE[id])) { const c = s.cases[k]; assert.equal(hash(tape({ id: 1, sink: s, hits: c.hits, knobs: { ...c.o, sweep: 8 }, depth: 340 })), want, k); }
});
const D = 180 / Math.PI;
for (const id of ['yamato-1945', 'shokaku-1944-06', 'kagero-1945']) test(`${id}：錄出來的沉法和模擬一次定案的相同，第 0 格的傾斜接得上`, () => {
  const F = makeFlood(), sink = unit(id), mags = sink.magazines.map(m => [0, 10, (m.z0 + m.z1) / 2]), seen = new Set(); let n = 0;
  for (const seed of FULL ? [1, 2, 3, 4, 5, 6] : [5]) for (const w of TEN) {
    if (w.startsWith('magazine') && !mags[w.slice(9) - 1]) continue; const r = play(F, sink, {}, way(w, dice(seed), { beam: sink.beamWlM / 2, scale: sink.lengthM / 263, mags }), { keep: true, depth: 1000 }); if (!r.sinks) continue; n++; seen.add(r.class);
    const rec = tape({ id: 1, sink, flood: F.save(r.s), depth: 1000 }), p = F.pose(r.s), M = new Float32Array(16); sample(rec, 0, 0, M); const down = -M[13]; assert.equal(differs({ sinkClass: r.class, also: [] }, rec, sink), '', `${w} ${r.class}`);
    assert.ok(Math.abs(p.heel * D - rec.G[0]) < 0.01 && Math.abs(-p.trim * D - rec.G[1]) < 0.01 && Math.abs(p.sink - down) < 0.001, `${w} 交接 ${p.heel * D} ${rec.G[0]}｜${p.trim * D} ${rec.G[1]}｜${p.sink} ${down}`);
  }
  assert.ok(n >= 7 && seen.size >= 2, `${n} 局、${[...seen]}`);
});
