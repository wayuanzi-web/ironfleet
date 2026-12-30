// 炸彈：離開飛機時帶著飛機的速度，之後只有重力和空氣阻力；風透過阻力推它。落點圈和真的那一顆用同一條算式。
import { STEP } from '../../core/geom.js';
import { fall, harm } from '../gun/index.js';
import { blocked, floor, release } from './release.js';
/** @typedef {import('../../core/parts.js').Weapon} Weapon */
/** 從機身下方幾公尺離開 */
const BELOW = 1;
/** 最多落幾秒 */
const LONG = 120;

/** @type {Weapon} */
export const bomb = {
  canFire: (w, from, _to, world) => blocked(w, from.body, world),
  spawn(w, from, _to, _aim, _rng, s) {
    for (let i = 0; i < 3; i++) { s.pos[i] = from.body.pos[i]; s.vel[i] = from.body.vel[i]; } s.pos[1] -= BELOW; s.dies = LONG / STEP;
    // 條件沒過還是投得下去的，`dud` 不會爆
    s.seek = null; if (w.release?.onFail === 'dud') s.seek = { check: true, dud: false };
  },
  step(w, s, _to, world) { if (s.seek?.check) { s.seek.check = false; s.seek.dud = release(w, { pos: s.prev, vel: s.vel }, world) !== ''; } fall(s, w.dragK ?? 0, world); },
  onHit: (w, s) => ({ ...harm(w), ...(s.seek?.dud ? { dud: true } : {}) }),
};

const S = { pos: [0, 0, 0], vel: [0, 0, 0] };
/**
 * 現在投下去會落在哪：給落點圈與電腦用。先一次走幾步粗算，快到地面再一步一步走，和真的那一顆差不到半公尺。回幾秒落地，太久是 −1
 * @param {any} w @param {{ pos: ArrayLike<number>, vel: ArrayLike<number> }} b @param {import('../../core/parts.js').World} world @param {number[]} out
 */
export function impact(w, b, world, out) {
  for (let i = 0; i < 3; i++) { S.pos[i] = b.pos[i]; S.vel[i] = b.vel[i]; } S.pos[1] -= BELOW; const k = w.dragK ?? 0; let t = 0;
  while (t < LONG) {
    const high = S.pos[1] - floor(world, S.pos[0], S.pos[2]); if (high <= 0) { for (let i = 0; i < 3; i++) out[i] = S.pos[i]; return t; }
    // 還很高就一次走 0.2 秒
    const n = high > 60 - S.vel[1] * 0.6 ? 12 : 1; const y = S.pos[1], x = S.pos[0], z = S.pos[2]; fall(S, k, world, STEP * n); t += STEP * n;
    if (n === 1) { const g = floor(world, S.pos[0], S.pos[2]); if (S.pos[1] <= g) { const f = Math.min(1, Math.max(0, (y - g) / Math.max(1e-9, y - S.pos[1]))); out[0] = x + (S.pos[0] - x) * f; out[1] = g; out[2] = z + (S.pos[2] - z) * f; return t - STEP * (1 - f); } }
  }
  return -1;
}
