// 只跑武器模組，不開整場仗：用真的武器檔，目標照固定情境走，命中照經典版的量法（離目標中心幾公尺）。整場仗的在 battle.test.mjs。
import fs from 'node:fs';
import { ready } from '../../engine/schema/index.js';
import { DT, RING, BALL, foeAt } from './cases.mjs';
export const weapon = (id) => ready('weapon', JSON.parse(fs.readFileSync(new URL(`../../packs/common/units/${id}/weapon.json`, import.meta.url), 'utf8')));
/** 平海；`wind`＝每個高度都一樣的風 @param {number[]} wind */
export const sea = (wind = [0, 0, 0]) => ({ height: () => -200, depth: () => 200, block: (_a, _b, o) => { o.hit = false; o.t = 1; }, sight: () => 1, wind: (_x, _y, _z, o) => { o.x = wind[0]; o.y = wind[1]; o.z = wind[2]; } });
export const crew = (s) => ({ id: 1, unit: 'x', cls: 'air', side: 'a', index: 0, body: { pos: [...s.pos], vel: [...s.vel], rot: s.rot, hdg: s.hdg, box: { lo: [-6, -2, -8], hi: [6, 2, 8] } } });
export const round = () => ({ id: 1, weapon: '', cls: '', by: 1, side: 'a', part: '', store: '', born: 0, run: 0, pos: [0, 0, 0], prev: [0, 0, 0], vel: [0, 0, 0], dies: 3600, seek: null, on: true });
/** 線段 a→b（相對目標）離原點最近幾公尺 */
export function pass(a, b) { const d = b.map((v, i) => v - a[i]), m = d.reduce((k, v) => k + v * v, 0), t = m > 0 ? Math.min(1, Math.max(0, -a.reduce((k, v, i) => k + v * d[i], 0) / m)) : 0; return Math.hypot(...a.map((v, i) => v + d[i] * t)); }
/** 一枚飛到打中、落海或壽命到。`near`＝離目標中心多近算打中；`to`＝給不給它目標 */
export function flight(mod, w, s, { world = sea(), near = BALL, to = false, max = 200 } = {}) {
  const b = round(), mark = (t) => { const f = foeAt(s.foe, t); return { id: 1, type: '', cls: 'air', errM: 0, bearingOnly: false, size: null, hdg: null, from: 'seeker', body: f }; };
  mod.spawn(w, crew(s), to ? mark(0) : null, [], s.dice, b); b.prev = [...b.pos];
  for (let n = 1; n < max / DT; n++) {
    b.prev = [...b.pos]; mod.step(w, b, to ? mark((n - 1) * DT) : null, world); const t = n * DT;
    if (s.foe) { const p = foeAt(s.foe, t - DT).pos, q = foeAt(s.foe, t).pos; if (pass(b.prev.map((v, i) => v - p[i]), b.pos.map((v, i) => v - q[i])) < near) return { hit: true, sec: t, at: b.pos }; }
    if (b.pos[1] <= 0) { const f = b.prev[1] / (b.prev[1] - b.pos[1]), at = b.prev.map((v, i) => v + (b.pos[i] - v) * f); return { hit: false, sec: t - DT * (1 - f), at }; }
    if (n >= b.dies) return { hit: false, sec: t, at: b.pos };
  }
  throw new Error('一直沒有收掉');
}
export { RING };
