// 進場點：這個單位進場那一刻要擺哪裡。寫死的一個地方，或跟著某一隊（那一隊會動，所以進場那一刻才算）。純算式，不改任何東西。
import { station } from './roster.js';
import { flat, wrap } from './geom.js';
/** @typedef {import('../public.d.ts').SpawnPoint} SpawnPoint */
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./roster.js').Roster} Roster */

/** 飛機至少離地（水面）幾公尺 */
const CLEAR = 150;
/** 水不夠深的，往跟著的那一隊那邊一段一段退 */
const TRIES = 10;

/** 寫得對不對；對的回空字串。開場前查，不等進場才發現 @param {any} g 分隊的開場資料 @param {(n: string) => boolean} there 這一場有沒有這一隊 */
export function badSpawn(g, there) {
  const p = g.from; if (!p) return ''; const o = p.offset, num = (/** @type {any[]} */ l) => l.every(Number.isFinite);
  if (g.more?.aboard) return 'from 和 aboard 只能寫一個：還在船上的從船上放出來';
  if (!o === !p.at) return 'from 要寫 at 或 offset，只能寫一個';
  if (!o) return num([...p.at, p.hdg, p.speed]) && p.at.length === 3 ? '' : 'from 的 at、hdg、speed 要是數字';
  if (!num([o.fwdM, o.rightM, p.turnRad, p.alt, p.speed])) return 'from 的 fwdM、rightM、turnRad、alt、speed 要是數字';
  return o.of === g.id ? 'from 跟著自己' : there(o.of) ? '' : `from 跟著的 ${o.of} 這一場沒有`;
}

/** 跟著哪一個：第一個還能打的；都不能打了就第一個，用它最後的位置。還沒進場的照它開場擺的地方 @param {Roster} R @param {string} of */
function lead(R, of) { const ids = R.ids(of); return R.by(ids.find(i => R.able(R.by(i))) ?? ids[0]); }

/**
 * @param {SpawnPoint} p @param {Unit} u @param {number} i 一起進場的第幾個（從 0 算），照隊形往旁邊或往後排 @param {any} formation
 * @param {Roster} R @param {{ height: (x: number, z: number) => number, depth: (x: number, z: number) => number }} world
 * @returns {{ pos: number[], hdg: number, speed: number }}
 */
export function spawnAt(p, u, i, formation, R, world) {
  const [right, back] = station(formation, i); if (!p.offset) return { pos: shift(p.at, p.hdg, -back, right), hdg: p.hdg, speed: p.speed };
  const by = lead(R, p.offset.of), hdg = wrap(by.body.hdg + p.turnRad); let pos = shift(shift(by.body.pos, by.body.hdg, p.offset.fwdM, p.offset.rightM), hdg, -back, right);
  if (u.cls === 'ship' || u.cls === 'sub') { pos = afloat(pos, by, u, world); pos[1] = p.alt; } else { const top = world.height(pos[0], pos[2]); pos[1] = u.cls === 'air' ? Math.max(p.alt, Math.max(0, top) + CLEAR) : top; }
  return { pos, hdg, speed: p.speed };
}
/** 從一點照航向往前、往右幾公尺 @param {readonly number[]} p @param {number} hdg @param {number} fwd @param {number} right */
function shift(p, hdg, fwd, right) { const s = Math.sin(hdg), c = Math.cos(hdg); return [p[0] + s * fwd + c * right, p[1], p[2] - c * fwd + s * right]; }
/** 艦隊開到岸邊，旁邊那一點可能是淺灘或陸地：往艦隊那邊退到夠深，不貼到船身；都不夠深就挑最深的 @param {number[]} pos @param {Unit} by @param {Unit} u @param {{ depth: (x: number, z: number) => number }} world */
function afloat(pos, by, u, world) {
  const c = by.body.pos, need = Math.max(1, -u.body.box.lo[1]), far = flat(pos, c), near = Math.min(1, (by.body.reach + u.body.reach) / Math.max(1, far)); let best = pos, deep = -Infinity;
  for (let k = 0; k <= TRIES; k++) { const f = 1 + (near - 1) * k / TRIES, q = [c[0] + (pos[0] - c[0]) * f, pos[1], c[2] + (pos[2] - c[2]) * f], d = world.depth(q[0], q[2]); if (d > need) return q; if (d > deep) { deep = d; best = q; } }
  return best;
}
