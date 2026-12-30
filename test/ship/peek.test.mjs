// 船的電腦不偷看：敵人躲進煙裡以後真的往哪走都不一樣，情報一樣，船收到的、想的、操縱的、射的就要一個字都不差。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fight, armed, drones, drone, ARMED } from './aa.mjs';
import { makeShip } from '../../engine/ship/index.js';
import { BEHAVIORS } from '../../engine/core/test/fakes.js';

const HIDE = 12, SHIPS = ['pacific.yamato-1945', 'pacific.yahagi-1945', 'pacific.kagero-1945'];
/** 船的每一支都抄下來：給它什麼、它回什麼。世界不抄 */
function tap() {
  const S = makeShip(), log = []; const put = (...x) => log.push(JSON.stringify(x));
  return { log, surface: { ...S,
    think(s, q, intel, w, skill, rng, step) { const p = S.think(s, q, intel, w, skill, rng, step); put(step, 'think', q, intel, p); return p; },
    control(s, p, w) { const c = S.control(s, p, w); put('control', c); return c; },
    guard(s, c, w, due) { const g = S.guard(s, c, w, due); put('guard', g); return g; } } };
}
/** 敵機繞圈，躲進煙裡後 `turn`＝0 照原來的繞、其他＝半徑每秒多幾公尺 */
function hidden(id, turn) {
  const t = tap(); let n = 0; const sly = { ...drone, step(s, c, w, i, k) { if (i === 0 && ++n > (HIDE + 2) * 60) s.r += turn / 60; drone.step(s, c, w, i, k); } };
  const eyes = { ...ARMED[id], sensors: ARMED[id].sensors.filter(s => s.kind === 'eye') };
  const b = fight([armed('y', id, 1, undefined, { do: 'goto', at: [0, 0, -60000] }), drones('d', 1, [1500, 400, 0], { r: 1500, v: 60 })], { units: { [id]: eyes }, events: [{ id: 'x', when: { t: HIDE }, do: { area: { id: 's', kind: 'smoke', at: [1500, 0, 0], radiusM: 2500, topM: 3000, blocks: ['eye', 'radar'] } } }] }, { behaviors: { ...BEHAVIORS, surface: t.surface, drone: sly } });
  b.step((HIDE + 20) * 60); const d = [...b.snapshot().units.values()].find(u => u.group === 'd'); return { log: t.log, at: [...d.pos], fired: b.drain().filter(e => e.kind === 'fire').length };
}
test('敵機躲進煙裡以後，不管它真的往哪飛，三艘船想的、操縱的、射的都一樣', () => {
  for (const id of SHIPS) {
    const [a, b, c] = [0, 60, -50].map(t => hidden(id, t)); for (const x of [b, c]) assert.ok(Math.hypot(a.at[0] - x.at[0], a.at[2] - x.at[2]) > 300, '真的飛到不同的地方');
    assert.ok(a.fired > 5, `${id} 有在打`); assert.ok(a.log.length > 1000); for (const x of [b, c]) { assert.equal(x.log.length, a.log.length); const i = a.log.findIndex((l, k) => l !== x.log[k]); assert.equal(i, -1, `${id} 第 ${i} 筆不一樣：${a.log[i]?.slice(0, 300)} ／ ${x.log[i]?.slice(0, 300)}`); }
  }
});
