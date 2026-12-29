// 電腦駕駛的底：平飛、照命令轉向、爬升、維持速度。怎麼打（纏鬥、俯衝、編隊接敵）是之後的事，接在這上面。
// 只讀命令換好的目的地，不讀任何單位的真實位置。
import { bearing, clamp, wrap } from '../core/geom.js';
import { station } from '../core/roster.js';
import { autoThrottle, canPull, G0, holdG, lerpTo, move } from './body.js';
import { floor } from './pullup.js';
/** @typedef {import('./body.js').Body} Body */ /** @typedef {import('./body.js').Seen} Seen */
/** 電腦這一刻要的：往哪飛、多高、多快 @typedef {{ hdg: number, alt: number, speed: number }} Plan */
/** 離地至少幾公尺；命令沒寫高度（0）就維持現在的 */
const LOW = 150;
/** 多近算到了、守著一點時繞多大的圈〔預設值〕 */
const NEAR = 400, ORBIT = 2500;
/** 平常最多壓多少坡度、爬升下降最多幾弧度 */
const BANK = 1.25, CLIMB = 0.35;

/** 沒有命令時照這個一直飛 @param {number} hdg @param {number} alt @param {number} speed */
export const openPilot = (hdg, alt, speed) => ({ kind: '', hdg, alt, speed });
/** @typedef {ReturnType<typeof openPilot>} Pilot */
/** 平常飛多快：表上有寫就用，沒寫照升力係數 0.35 算 @param {Body} s @param {Seen} e */
const cruise = (s, e) => s.k.cruise ?? Math.sqrt(2 * e.W / (e.rho * s.k.areaM2 * 0.35));

/** @param {Body} s @param {Pilot} p @param {Seen} e @param {import('../core/parts.js').Orders} q @param {any} world @returns {Plan} */
export function plan(s, p, e, q, world) {
  const g = q.goal, idle = g.kind === 'none' || g.kind === 'self';
  if (p.kind !== g.kind) { p.kind = g.kind; p.hdg = e.track; p.alt = s.pos[1]; p.speed = e.V; }
  const least = floor(world, s.pos[0], s.pos[2]) + LOW, want = g.y > 1 ? g.y : p.alt; let hdg = p.hdg, speed = Number.isNaN(g.speed) ? cruise(s, e) : g.speed, x = g.x, z = g.z;
  if (idle) return { hdg, alt: Math.max(p.alt, least), speed: Number.isNaN(g.speed) ? p.speed : speed };
  const to = bearing(s.pos[0], s.pos[2], x, z);
  if (q.index) { const [right, back] = station(q.more?.formation, q.index), h = Number.isNaN(g.hdg) ? to : g.hdg, si = Math.sin(h), co = Math.cos(h); x += co * right - si * back; z += si * right + co * back; }
  const d = Math.hypot(x - s.pos[0], z - s.pos[2]), b = bearing(s.pos[0], s.pos[2], x, z);
  if (g.kind === 'hold') { const r = Math.max(g.r, ORBIT); hdg = d > r * 1.5 ? b : b + Math.PI / 2 - clamp((d - r) / r, -1, 1) * 0.9; }
  else if ((g.kind === 'follow' || g.kind === 'escort') && !Number.isNaN(g.hdg)) { const ahead = d * Math.cos(wrap(b - g.hdg)); hdg = d > NEAR * 3 ? b : g.hdg + clamp(d * Math.sin(wrap(b - g.hdg)) / 600, -0.6, 0.6); if (Number.isNaN(g.speed)) speed += clamp(ahead * 0.05, -40, 80); }
  else if (d > NEAR) hdg = p.hdg = b; else if (!Number.isNaN(g.hdg)) hdg = g.hdg;
  return { hdg: wrap(hdg), alt: Math.max(want, least), speed };
}
/** 照計畫開 @param {Body} s @param {Seen} e @param {Plan} p @param {number} push 急轉加成最多填多少 @param {number} dt */
export function drive(s, e, p, push, dt) {
  const off = wrap(p.hdg - e.track), can = canPull(s, e) * 0.85, most = Math.min(BANK, can > 1.05 ? Math.acos(1 / can) : 0.3), bank = clamp(Math.atan(off * e.V / (G0 * 2.2)), -most, most);
  const climb = clamp((p.alt - s.pos[1]) / Math.max(400, e.V * 4), -CLIMB, CLIMB * lerpTo(85, 170, e.V)), rate = clamp((climb - e.gamma) * 0.8, -0.15, 0.15) - s.gdot * 0.3, fast = e.V - p.speed;
  return move({ bank, n: Math.max(-0.5 + 0.9 * lerpTo(0.55, 0.8, Math.abs(e.bank)), holdG(e, rate)), rollRate: 1.75, rollFirst: true, push: push * Math.sign(off) * lerpTo(0.2, 0.8, Math.abs(off)), throttle: autoThrottle(s, e, p.speed, dt), brake: s.brake ? fast > 5 : fast > 25 });
}
