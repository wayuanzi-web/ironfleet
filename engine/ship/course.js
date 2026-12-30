// 往哪開：把分隊的命令變成這一艘的航向與速度。先後是：躲魚雷 → 不撞船 → 保持隊形或照命令走 → 之字。
import { bearing, clamp, wrap } from '../core/geom.js';
import { follow, place, onRing } from './keep.js';
import { around, clear, comb } from './avoid.js';

/** 沒人教也會做的之字：每幾秒換邊、偏幾度。看得到敵機或魚雷、而且正要去什麼地方時才走。全部的船用同一個時鐘換邊，所以一起轉、陣形不散〔預設值〕 */
const WEAVE = { sec: 85, rad: 22 * Math.PI / 180, seeM: 20000 };
/** 命令自己就會寫往哪走的 */
const GOING = ['goto', 'follow-route', 'patrol', 'convoy', 'withdraw', 'retreat', 'attack-area'];
/** 打船的命令：離目標這麼遠就轉成舷側對著它，比例是主砲射程的幾成〔預設值〕 */
const STAND = 0.6;
/** 每一次想出來的：往哪、多快、舵要不要打死、為什麼（`torpedo` `ship` 空字串） @typedef {{ hdg: number, speed: number, hard: number, why: string }} Plan */
const SPOT = { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, off: 0 };

/** 不會變的那一份：動法參數、別種船的半長、是不是飛機、主砲射程、躲不躲魚雷。不進存檔 @typedef {{ move: import('./helm.js').Surface, halfOf: (type: string) => number, air: (type: string) => boolean, gunM: number, dodges: boolean, draft: number }} Known */
/** 附近有沒有敵機或魚雷（不躲魚雷的船看到魚雷也不走之字） @param {any} s @param {Known} K @param {readonly any[]} intel */
const hunted = (s, K, intel) => intel.some(c => c.iff !== 'friend' && c.iff !== 'neutral' && (c.type === 'torpedo' ? K.dodges : K.air(c.type)) && Math.hypot(c.pos[0] - s.pos[0], c.pos[2] - s.pos[2]) < WEAVE.seeM);

/** 去一個會動的點：瞄它前面一點，追上了就和它一樣快。離得遠就全速直線過去 @param {any} s @param {typeof SPOT} o @param {Plan} p @param {number} max */
function chase(s, o, p, max) {
  const v = Math.hypot(o.vx, o.vz), near = 4 * s.half;
  if (v < 0.5) { p.hdg = o.off > near ? bearing(s.pos[0], s.pos[2], o.x, o.z) : s.hdg; p.speed = o.off > near ? Math.min(max, 2 + o.off / 60) : 0; return; }
  const ux = o.vx / v, uz = o.vz / v, dx = o.x - s.pos[0], dz = o.z - s.pos[2], along = dx * ux + dz * uz;           // 正的＝我落後
  if (o.off > 1500 && along > 0) { const t = o.off / max; p.hdg = bearing(s.pos[0], s.pos[2], o.x + o.vx * t * 0.7, o.z + o.vz * t * 0.7); p.speed = max; return; }
  const look = Math.max(1, Math.hypot(o.ax - o.x, o.az - o.z)), side = -dx * uz + dz * ux, base = bearing(o.x, o.z, o.ax, o.az);
  p.hdg = wrap(base + clamp(Math.atan2(side, look), -0.9, 0.9)); p.speed = clamp(v + along / 40, v * 0.35, max);
}
/** @param {any} s @param {Known} K @param {any} q 分隊的命令 @param {readonly any[]} intel @param {number} step @returns {Plan} */
export function decide(s, K, q, intel, step) {
  const M = K.move, max = M.maxSpeed, cruise = M.cruise ?? max * 0.8, g = q.goal, f = q.more?.formation, L = q.mates[0], lead = !L || L.index === q.index, p = /** @type {Plan} */ ({ hdg: s.hdg, speed: 0, hard: 0, why: '' });
  follow(s.keep, q.mates, f, q.of, step);
  let x = g.x, z = g.z, moving = false; const none = g.kind === 'none' || g.kind === 'self', escort = g.kind === 'follow' || g.kind === 'escort';
  if (escort) {
    // 跟著別人：目的地自己會動，兩次想的差就是它的速度
    const T = s.tail, dt = (step - T.at) / 60; if (T.at >= 0 && dt > 0 && dt < 3 && Math.hypot(x - T.x, z - T.z) < max * 3 * dt + 5) { const a = Math.min(1, dt / 6); T.vx += ((x - T.x) / dt - T.vx) * a; T.vz += ((z - T.z) / dt - T.vz) * a; } else if (T.at < 0) { T.vx = Math.sin(g.hdg || 0) * s.speed; T.vz = -Math.cos(g.hdg || 0) * s.speed; }
    T.x = x; T.z = z; T.at = step;
  } else s.tail.at = -1;
  if (escort && (lead || f?.type === 'ring')) {
    if (f?.type === 'ring') [x, z] = onRing(s.keep, q.index, f, q.of, x, z); const T = s.tail, v = Math.hypot(T.vx, T.vz), look = Math.max(3 * s.half, v * 30), k = v > 0.5 ? look / v : 0;
    SPOT.x = x; SPOT.z = z; SPOT.vx = T.vx; SPOT.vz = T.vz; SPOT.ax = x + T.vx * k; SPOT.az = z + T.vz * k; SPOT.off = Math.hypot(x - s.pos[0], z - s.pos[2]); chase(s, SPOT, p, max);
  } else if (!lead && !g.away) { place(s.keep, q.mates, q.index, f, q.of, s.pos, Math.max(3 * s.half, s.speed * 25), SPOT); chase(s, SPOT, p, max); }
  else if (none) { p.hdg = s.idle.hdg; p.speed = s.idle.speed; moving = p.speed > 1; }
  else {
    const d = Math.hypot(x - s.pos[0], z - s.pos[2]), want = Number.isNaN(g.speed) ? (g.kind === 'attack' || g.kind === 'intercept' || g.away ? max : cruise) : Math.min(max, g.speed); let h = d > 30 ? bearing(s.pos[0], s.pos[2], x, z) : s.hdg, v = want;
    if (g.kind === 'hold') { if (d < Math.max(200, g.r || 0)) v = 0; }
    else if (g.kind === 'attack' || g.kind === 'intercept') { const R = g.r || K.gunM * STAND; if (d < R) { const a = wrap(h + Math.PI / 2), b = wrap(h - Math.PI / 2); h = Math.abs(wrap(a - s.hdg)) < Math.abs(wrap(b - s.hdg)) ? a : b; if (d < R * 0.5) h = wrap(h + Math.sign(wrap(h - bearing(s.pos[0], s.pos[2], x, z))) * 0.5); } }
    else if (g.kind === 'attack-area') { if (d < Math.max(g.r, K.gunM * STAND)) v = Math.min(v, cruise * 0.5); }
    // 散開：各走各的方向
    if (g.away && g.kind === 'convoy') { h = wrap(s.keep.frame + (q.index - (q.of - 1) / 2) * (Math.PI * 1.2 / Math.max(2, q.of))); v = max; }
    p.hdg = h; p.speed = v; moving = v > 1; s.idle.hdg = s.hdg; s.idle.speed = 0;
  }
  // 有後面的船要跟，帶頭的留一點餘地讓它們追得上
  if (lead && q.mates.length > 1) p.speed = Math.min(p.speed, max * 0.9);
  if (lead && moving && (GOING.includes(g.kind) || none) && hunted(s, K, intel)) p.hdg = wrap(p.hdg + (Math.floor(step / 60 / WEAVE.sec) % 2 ? -1 : 1) * WEAVE.rad);
  if (K.dodges) { const side = comb(s, s.comb, intel, step); if (side !== null) { p.hdg = s.comb.hdg; p.speed = max; p.hard = side; p.why = 'torpedo'; } }
  if (clear(s, M, around(s, q, intel, K.halfOf), s.dodge, p)) { p.why = 'ship'; p.hard = 0; }
  return p;
}
