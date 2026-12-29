// 來襲：情報裡的這一個正往我方哪一個去、還有幾秒。只用估計的位置與速度，和自己人在哪；電腦躲魚雷、排威脅、換目標都讀它。
/** @typedef {import('./index.js').Look} Look */
/** 最近會離多近才算衝著它來（公尺）：彈、單位；只看多久以內的（秒） */
const NEAR = { shot: 150, unit: 500 }, SOON = 120, STILL = 1;
/** @param {Look} x @param {any} c @param {import('../core/shots.js').Shot | null} s @returns {{ target: number, etaSec: number } | null} */
export function threatOf(x, c, s) {
  if (c.bearingOnly || c.iff === 'friend' || c.iff === 'neutral' || c.vel[0] ** 2 + c.vel[2] ** 2 < STILL) return null; let best = null, soon = SOON;
  for (const u of x.units) {
    if (x.hostile(x.side, u.side) !== 'ally' || !u.entered || u.left !== null || u.body.life === 'gone' || u.body.life === 'dying' || (s?.cls === 'torpedo' && u.cls !== 'ship' && u.cls !== 'sub')) continue;
    const p = u.body.pos, v = u.body.vel, dx = p[0] - c.pos[0], dz = p[2] - c.pos[2], vx = c.vel[0] - v[0], vz = c.vel[2] - v[2], vv = vx * vx + vz * vz; if (vv < STILL) continue;
    const t = (dx * vx + dz * vz) / vv; if (t <= 0 || t >= soon) continue; if (Math.hypot(dx - vx * t, dz - vz * t) < (s ? NEAR.shot : NEAR.unit) + u.body.reach * 0.5) { soon = t; best = { target: u.id, etaSec: t }; }
  }
  return best;
}
