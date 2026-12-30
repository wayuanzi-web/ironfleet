// 照核心的順序開一架（操縱 → 保命 → 兩小步力學），不開整場仗。玩家那一架的兵器表是真的那一份。
import fs from 'node:fs';
import { ready } from '../../engine/schema/index.js';
import { fixedWing as W, byHand, safe } from '../../engine/air/index.js';
export const SPEC = ready('unit', JSON.parse(fs.readFileSync(new URL('../../packs/common/units/fa18e/unit.json', import.meta.url), 'utf8')));
export const SEA = { height: () => -30 };
export const ALL = ['pullup.auto'];
export const baseline = (id) => JSON.parse(fs.readFileSync(new URL(`classic/${id}.json`, import.meta.url), 'utf8'));
/** 空中的一架，有人坐著、已經坐穩 */
export function plane({ alt = 3000, v = 230, thr = 0.85, th = 0, bombs = 0, spec = SPEC } = {}) {
  const s = W.create({ spec, at: [0, alt, 40000], hdg: 0, speed: v, initial: {}, carried: null, tables: {}, rng: [] }), b = s.body; W.toFine(s); s.hand.since = -1;
  b.load = { kg: bombs * 450, cd: bombs * 0.0025 }; b.rot = [Math.sin(th / 2), 0, 0, Math.cos(th / 2)]; b.vel = [0, Math.sin(th) * v, -Math.cos(th) * v]; b.thr = b.eng = thr; s.height = alt; return s;
}
export const row = (s) => [...s.body.pos, ...s.body.vel, ...s.body.rot, s.body.g, s.body.eng, s.pull.on ? 1 : 0];
/** 往前一步 1/60 秒 */
export function tick(s, held = {}, edges = [], assists = ALL, world = SEA, feel = 'arcade') {
  s.height = s.body.pos[1]; const c = W.guard(s, W.fromActions(s, { held, edges, target: null, feel }, assists, world), world, true); W.step(s, c, world, 0, 2); W.step(s, c, world, 1, 2); return c;
}
const HAND = { ez: ([x, y]) => ({ as: 'stick', x: x * 127, y: -y * 127 }), stick: ([x, y]) => ({ as: 'direct', x: x * 127, y: y * 127 }), gy: ([x, y]) => ({ as: 'tilt', x: x * 127, y: y * 127 }), aim: ([y, p]) => ({ as: 'circle', x: 0, y: 0, dir: [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)] }) };
/** 跑一段，每 0.1 秒記一列。`seg.fine`：這一段的輸入落在 1/120 秒上，手也每 1/120 秒讀一次。`swap(s, i)`＝半路換掉那一架 */
export function fly(seg, swap = (s) => s) {
  let s = plane({ ...seg.init, bombs: 4 }), edges = [], k = 0, c = null; const th = seg.init.th ?? 0, held = {}, out = [], ev = seg.ev.map(([t, a]) => [Math.round(t * 120), a]); s.hand.want = 'aim'; s.hand.aim = [0, Math.sin(th), -Math.cos(th)];
  for (let i = 0; i < seg.sec * 120; i++) {
    if (i % 12 === 0) out.push(row(s)); s = swap(s, i);
    if (seg.fine || i % 2 === 0) {
      for (; k < ev.length && ev[k][0] <= i; k++) { const a = ev[k][1]; for (const n in HAND) if (n in a) { if (a[n]) held.steer = HAND[n](a[n]); else delete held.steer; } if ('trick' in a) edges.push({ a: 'special', v: 'stunt' }); if ('thr' in a) edges.push({ a: 'power.up', v: a.thr }); if ('brake' in a) edges.push({ a: 'brake.air' }); if ('flaps' in a) s.body.flaps = !s.body.flaps; }
      s.height = s.body.pos[1]; const x = { held, edges, target: null, feel: 'arcade' }; c = seg.fine ? { move: safe(s, byHand(s, x, ALL, 1 / 120), SEA, 1 / 120) } : W.guard(s, W.fromActions(s, x, ALL, SEA), SEA, true); edges = [];
    }
    W.step(s, c, SEA, i % 2, 2);
  }
  out.push(row(s)); return out;
}
/** 兩段最多差多少：位置公尺、速度公尺／秒、姿態度、G */
export function apart(A, B) {
  const m = { pos: 0, vel: 0, att: 0, g: 0 };
  A.forEach((a, i) => { const b = B[i], d = (...k) => Math.hypot(...k.map((j) => a[j] - b[j])), e = Math.hypot(...[6, 7, 8, 9].map((j) => a[j] + b[j])); m.pos = Math.max(m.pos, d(0, 1, 2)); m.vel = Math.max(m.vel, d(3, 4, 5)); m.att = Math.max(m.att, 4 * Math.asin(Math.min(1, Math.min(d(6, 7, 8, 9), e) / 2)) * 57.2958); m.g = Math.max(m.g, Math.abs(a[10] - b[10])); });
  return m;
}
