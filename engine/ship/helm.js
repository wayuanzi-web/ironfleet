// 操舵：車鐘與舵怎麼變成航向、速度、位置。船身長、轉得慢、一轉就掉速，全部由兵器表的 `surface` 參數決定。
import { clamp, wrap } from '../core/geom.js';

/** 倒車最快是前進的幾成；沒有動力時靠水的阻力慢慢停〔預設值〕 */
const ASTERN = 0.35, COAST = 0.5;
/** 滿舵的水阻：每秒多掉現在速度的幾分之一〔預設值〕 */
const RUB = 60;
/** 每秒轉幾弧度、舵幾秒到滿 …：兵器表的參數，載入時已經換成弧度 @typedef {{ maxSpeed: number, accel: number, turnRate: number, rudderSec?: number, turnLoss?: number, cruise?: number }} Surface */
/** 操舵用到的狀態。`push`＝主機鍋爐還剩幾成；`jam`＝舵卡在哪裡（−1 左滿舵～1 右滿舵），沒卡是 null；`yaw`＝現在每秒轉幾弧度 @typedef {{ pos: number[], vel: number[], hdg: number, speed: number, rudder: number, yaw: number, push: number, power: boolean, jam: number | null, stuck: boolean }} Hull */

/** 走一步 @param {Hull} s @param {{ throttle: number, rudder: number }} m @param {Surface} p @param {number} dt */
export function sail(s, m, p, dt) {
  const max = p.maxSpeed, to = s.jam ?? clamp(m.rudder, -1, 1), swing = (p.rudderSec ?? 8) > 0 ? dt / (p.rudderSec ?? 8) : 2;
  s.rudder += clamp(to - s.rudder, -swing, swing);
  const drive = s.power ? s.push : 0, ask = clamp(m.throttle, -ASTERN, 1) * max * drive * (1 - (p.turnLoss ?? 0.3) * Math.abs(s.rudder)), grip = drive > 0 ? p.accel : p.accel * COAST, drag = Math.abs(s.rudder * s.speed) / RUB;
  if (s.stuck) { s.speed = 0; s.yaw = 0; } else { s.speed += clamp(ask - s.speed, -(grip + drag) * dt, grip * dt); s.yaw = p.turnRate * s.rudder * s.speed / max; }
  s.hdg = wrap(s.hdg + s.yaw * dt); s.vel[0] = Math.sin(s.hdg) * s.speed; s.vel[2] = -Math.cos(s.hdg) * s.speed; s.pos[0] += s.vel[0] * dt; s.pos[2] += s.vel[2] * dt;
}
/** 要轉到那個方位，舵打多少：差得多就滿舵，快到了先回舵，不會轉過頭 @param {Hull} s @param {number} hdg @param {Surface} p */
export function steer(s, hdg, p) { const lag = (p.rudderSec ?? 8) * 0.6, off = wrap(hdg - s.hdg) - s.yaw * lag; return clamp(off / Math.max(0.05, p.turnRate * 4), -1, 1) * (s.speed < -0.1 ? -1 : 1); }
/** 要這個速度，車鐘推多少：舵打著會掉速，補回來；全速以上補不了 @param {Hull} s @param {number} v @param {Surface} p */
export function engine(s, v, p) { const f = Math.max(0.05, s.push) * (1 - (p.turnLoss ?? 0.3) * Math.abs(s.rudder)); return clamp(v / (p.maxSpeed * f), v < 0 ? -ASTERN : 0, 1); }
