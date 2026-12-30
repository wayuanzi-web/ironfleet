// 保命：看到魚雷就轉、快撞上就讓、前面水淺就繞。每半秒重想一次；只看情報與世界的水深，不知道別人真的在哪。
import { bearing, clamp, wrap } from '../core/geom.js';

/** 往前看幾秒會不會撞；沒輪到自己讓的，剩這麼近才動 〔預設值〕 */
const AHEAD = 90, LAST = 40;
/** 兩艘最近要留幾倍的「半長和」 */
const ROOM = 1.5;
/** 可以試的轉向（度）與幾成速度。先轉小、再轉大、再減速，都不行才急轉、停車 */
const TURNS = [0, 10, -10, 20, -20, 30, -30], SLOWS = [1, 0.6, 0.25], HARD = [60, -60, 100, -100], RAD = Math.PI / 180;
/** 魚雷剩這麼近，再換方向也來不及：維持滿舵 */
const LATE = 15;

/** 情報裡別的船，離我多近、要不要我讓、是不是同一隊 @typedef {{ x: number, z: number, vx: number, vz: number, room: number, mine: boolean, mate: boolean }} Other */
/** 避碰的記憶：這次往哪邊讓、幾成速度 @typedef {{ dh: number, slow: number }} Dodge */

/**
 * 該誰讓。同一隊的：排後面的讓；其他照海上的規矩：對頭的兩邊都往右讓、從後面追上的讓、交叉的看到對方在右舷的讓。
 * @param {number} hdg @param {number} speed @param {readonly number[]} pos @param {any} c
 */
function mustYield(hdg, speed, pos, c) {
  const rel = wrap(bearing(pos[0], pos[2], c.pos[0], c.pos[2]) - hdg), v = Math.hypot(c.vel[0], c.vel[2]); if (v < 0.5) return true;
  const h = Math.atan2(c.vel[0], -c.vel[2]), cross = Math.abs(wrap(h - hdg)); if (cross > 150 * RAD) return true;
  if (cross < 60 * RAD && Math.abs(wrap(rel - 0)) < 68 * RAD && speed > v) return true;            // 我從後面追上
  if (cross < 60 * RAD && Math.abs(rel) > 112 * RAD) return false;                                  // 它從後面追上我
  return rel > 0;
}
/**
 * 看得到的別艘船。`half(type)`＝那一種船的半長
 * @param {any} s @param {any} q @param {readonly any[]} intel @param {(type: string) => number} half @returns {Other[]}
 */
export function around(s, q, intel, half) {
  const out = /** @type {Other[]} */ ([]);
  for (const c of intel) {
    if (c.bearingOnly) continue; const h = half(c.type); if (!(h > 0)) continue; const dx = c.pos[0] - s.pos[0], dz = c.pos[2] - s.pos[2], d = Math.hypot(dx, dz); if (d < 10 || d > 4000) continue;   // 10 公尺內的是自己
    let mine = null, room = (h + s.half) * ROOM; for (const m of q.mates) if (Math.abs(m.pos[0] - c.pos[0]) + Math.abs(m.pos[2] - c.pos[2]) < 25) { mine = m.index < q.index; room = Math.min(room, Math.max(h + s.half + 20, (q.more?.formation?.spacingM ?? 600) * 0.7)); break; }
    out.push({ x: dx, z: dz, vx: c.vel[0], vz: c.vel[2], room: room + (c.errM ?? 0) * 0.5, mine: mine ?? mustYield(s.hdg, s.speed, s.pos, c), mate: mine !== null });
  }
  return out;
}
/** 往前看分幾段算，每段幾秒 */
const LEGS = 9, LEG = AHEAD / LEGS;
const X = new Float64Array(LEGS + 1), Z = new Float64Array(LEGS + 1);
/** 我改成那個方向、那個速度，真的會走成什麼樣子：舵要時間、轉有快慢、加減速也慢。填進 `X`、`Z`（離現在的位置） @param {any} s @param {import('./helm.js').Surface} p @param {number} hdg @param {number} v */
function track(s, p, hdg, v) {
  let h = s.hdg, u = s.speed, x = 0, z = 0, wait = (p.rudderSec ?? 8) * 0.5;
  for (let i = 1; i <= LEGS; i++) {
    const t = Math.max(0, LEG - wait), most = p.turnRate * Math.max(0, u) / p.maxSpeed * 0.8 * t, off = clamp(wrap(hdg - h), -most, most); wait = Math.max(0, wait - LEG);
    const a = h + off / 2, w = u + clamp(v - u, -p.accel * LEG, p.accel * LEG), d = (u + w) / 2 * LEG; x += Math.sin(a) * d; z -= Math.cos(a) * d; X[i] = x; Z[i] = z; h += off; u = w;
  }
}
/** 照剛算好的那條路走，會不會離誰太近；回傳太近的程度（0＝都夠遠），越近、越早越糟。`plan`＝在挑新的路：不輪我讓的也看遠一點 @param {readonly Other[]} l @param {boolean} plan */
function crowd(l, plan) {
  let bad = 0;
  for (const o of l) {
    let k = 0; for (let i = 1; i <= LEGS; i++) {
      const t0 = (i - 1) * LEG; if (!o.mine && t0 >= LAST && !(plan && !o.mate)) break; const ax = o.x + o.vx * t0 - X[i - 1], az = o.z + o.vz * t0 - Z[i - 1], bx = o.vx * LEG - X[i] + X[i - 1], bz = o.vz * LEG - Z[i] + Z[i - 1], bb = bx * bx + bz * bz, f = bb < 1e-6 ? 0 : clamp(-(ax * bx + az * bz) / bb, 0, 1), gap = Math.hypot(ax + bx * f, az + bz * f);
      if (gap < o.room) k = Math.max(k, (1 - gap / o.room) * (2 - (t0 + f * LEG) / AHEAD) * (!o.mine && t0 >= LAST ? 0.4 : 1));
    } bad = Math.max(bad, k);
  }
  return bad;
}
/** 快撞上就換一個方向與速度：代價最小的那一個。沒有危險回傳 false @param {any} s @param {import('./helm.js').Surface} p @param {readonly Other[]} l @param {Dodge} was @param {{ hdg: number, speed: number }} want @returns {boolean} */
export function clear(s, p, l, was, want) {
  if (l.length) track(s, p, want.hdg, want.speed); if (!l.length || crowd(l, false) === 0) { was.dh = 0; was.slow = 1; return false; }
  let best = Infinity, H = want.hdg, V = want.speed, D = 0, S = 1;
  const test = (/** @type {number} */ dh, /** @type {number} */ slow, /** @type {number} */ extra) => {
    const h = wrap(want.hdg + dh * RAD), v = want.speed * slow; track(s, p, h, v); const cost = crowd(l, true) * 200 + Math.abs(dh) * 0.1 + (dh < 0 ? 0.3 : 0) + (1 - slow) * 6 + extra + (was.dh * dh < 0 ? 3 : 0) + (was.slow < 1 && slow === 1 ? 0.5 : 0);
    if (cost < best) { best = cost; H = h; V = v; D = dh; S = slow; }
  };
  for (const slow of SLOWS) for (const dh of TURNS) test(dh, slow, 0); if (best > 15) for (const dh of HARD) for (const slow of [1, 0.25]) test(dh, slow, 3); if (best > 60) test(0, -0.3, 6);
  was.dh = D; was.slow = S; want.hdg = H; want.speed = V; return D !== 0 || S !== 1;
}

/** 躲魚雷的記憶：往哪個方位、哪一枚、第幾步以前都照這樣 @typedef {{ hdg: number, id: number, until: number, side: number }} Comb */
/**
 * 衝著自己來的魚雷：轉到和它的航跡平行，選轉得少的那一邊；剩不到 15 秒就維持滿舵。回傳舵要打到底的那一邊（0＝照方位轉），沒有魚雷是 null。
 * @param {any} s @param {Comb} k @param {readonly any[]} intel @param {number} step @returns {number | null}
 */
export function comb(s, k, intel, step) {
  let c = null; for (const x of intel) if (x.type === 'torpedo' && x.threat?.target === s.id && (!c || x.threat.etaSec < c.threat.etaSec)) c = x;
  if (!c) { if (step < k.until) return 0; k.id = 0; return null; }
  if (c.id !== k.id || c.threat.etaSec > LATE) {
    // 同一枚的，選過哪一頭就不再換，免得左右搖擺
    const run = Math.atan2(c.vel[0], -c.vel[2]), a = wrap(run - s.hdg), b = wrap(run + Math.PI - s.hdg), near = Math.abs(a) <= Math.abs(b) ? a : b, keep = c.id === k.id && Math.abs(wrap(run - k.hdg)) < Math.abs(wrap(run + Math.PI - k.hdg)) ? a : c.id === k.id ? b : near;
    k.hdg = wrap(s.hdg + keep); k.side = Math.sign(keep) || 1; k.id = c.id;
  }
  k.until = step + 5 * 60; return c.threat.etaSec <= LATE && Math.abs(wrap(k.hdg - s.hdg)) > 5 * RAD ? k.side : 0;
}

/** 往前看幾秒的水深、多留幾公尺 〔預設值〕 */
const SHOAL_SEC = 60, KEEL_M = 2, LOOKS = 6;
/** 這個方向一路過去，幾秒後會太淺；都夠深是 Infinity @param {any} s @param {any} world @param {number} hdg @param {number} need @param {number} v */
function shoal(s, world, hdg, need, v) { const x = Math.sin(hdg), z = -Math.cos(hdg); for (let i = 1; i <= LOOKS; i++) { const t = SHOAL_SEC * i / LOOKS, d = v * t + s.half; if (world.depth(s.pos[0] + x * d, s.pos[2] + z * d) < need) return t; } return Infinity; }
/** 前面太淺就繞開。回傳要改去的方位與速度的倍數；不用改是 null @param {any} s @param {any} world @param {number} draft @returns {{ hdg: number, slow: number } | null} */
export function deepWater(s, world, draft) {
  const need = draft + KEEL_M, v = Math.max(3, Math.abs(s.speed)), t = shoal(s, world, s.hdg, need, v); if (t === Infinity) return null;
  let best = null, far = t; for (const d of [30, -30, 60, -60, 90, -90, 130, -130, 180]) { const h = wrap(s.hdg + d * RAD), k = shoal(s, world, h, need, v); if (k === Infinity) return { hdg: h, slow: t < 20 ? 0.4 : 1 }; if (k > far) { far = k; best = h; } }
  return { hdg: best ?? s.hdg, slow: t < 20 ? -1 : 0.3 };
}
