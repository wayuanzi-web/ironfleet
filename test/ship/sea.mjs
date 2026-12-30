// 船的行為測試共用：真的行為模組、真的浮沉、真的感測，放在平海上；兵器是兩種推估的船（大船、驅逐艦）。
import { open, run } from '../../engine/core/test/lab.js';
import { SPECS, ARMS, BEHAVIORS, WIN, WEAPONS, group, setup, parts, flatSea } from '../../engine/core/test/fakes.js';
import { makeShip } from '../../engine/ship/index.js';
import { makeSense } from '../../engine/sense/index.js';

const RAD = Math.PI / 180, look = [{ kind: 'eye', rangeM: 20000, errM: 60, errRad: 0.003 }];
const move = (maxSpeed, accel, turn, rudderSec, x = {}) => [{ kind: 'surface', params: { maxSpeed, accel, turnRate: turn * RAD, rudderSec, turnLoss: 0.3, ...x } }];
const Z = (zone, kind, at, size, hp, x = {}) => ({ zone, kind, shape: 'box', at, size, hp, armorMm: 0, fire: 0.5, suppress: null, recoverSec: 0, repairSec: null, needsPower: false, effects: [], ...x });
export const SHIPS = {
  big: { id: 'big', class: 'ship', tons: 65000, draft: 10.5, size: { lo: [-19.5, -10.5, -131], hi: [19.5, 40, 131] }, move: move(14, 0.05, 2, 10), sensors: look, nerve: { dodgeTorpedo: true }, signature: { eye: 1, radar: 1 }, weapons: [], loadouts: {}, seats: [], zones: [Z('rudder', 'rudder', [0, -5, 121], [4, 5, 13], 100), Z('engine', 'engine', [0, -4, 40], [30, 8, 40], 300), Z('bridge', 'bridge', [0, 25, 2], [8, 20, 10], 60)] },
  dd: { id: 'dd', class: 'ship', tons: 2500, draft: 3.8, size: { lo: [-5.4, -3.8, -59], hi: [5.4, 22, 59] }, move: move(18, 0.15, 3.6, 5), sensors: look, nerve: { dodgeTorpedo: true }, signature: { eye: 1, radar: 0.6 }, weapons: [], loadouts: {}, seats: [], zones: [Z('rudder', 'rudder', [0, -2, 55], [2, 3, 4], 30), Z('engine', 'engine', [0, -1, 15], [8, 4, 25], 80), Z('bridge', 'bridge', [0, 10, -22], [6, 8, 8], 25)] },
};
export const T = setup().tables, UNITS = { ...SPECS, ...SHIPS }, quiet = { more: { ammo: {} } }, NEVER = { ...WIN, win: { sink: { group: 'any', atLeast: 99 } } };
/** 開一場只有電腦的 @param {any[]} groups @param {any} [x] @param {any} [p] */
export const sea = (groups, x = {}, p = {}) => open({ player: null, roles: [], goal: NEVER, endWhen: { t: 1800 }, env: { sea: 0, visibilityKm: 60, light: 1 }, groups, ...x, tables: { ...T, units: UNITS, weapons: { ...ARMS, ...x.weapons }, ...x.tables } }, parts({ behaviors: { ...BEHAVIORS, surface: makeShip() }, sense: makeSense(), weapons: WEAPONS, world: flatSea(), ...p }));
export const fleet = (id, unit, count, formation, order, x = {}) => group(id, x.side ?? 'red', unit, x.at ?? [0, 0, 0], { count, speed: x.speed ?? 11, hdg: x.hdg ?? 0, order: order && { to: id, ...order }, more: { ammo: {}, formation, ...x.more } });
const wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** 兩艘船身（長方形）離多近；重疊是 0 */
export function gap(a, b, size = 1) {
  const pts = u => { const s = Math.sin(u.hdg), c = Math.cos(u.hdg), h = UNITS[u.unit].size.hi, out = []; for (let i = -6; i <= 6; i++) for (const w of [-1, 0, 1]) { const x = w * h[0], z = i / 6 * h[2]; out.push([u.pos[0] + c * x - s * z, u.pos[2] + s * x + c * z]); } return out; };
  let d = Infinity; for (const p of pts(a)) for (const q of pts(b)) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1])); return d * size;
}
export const units = b => [...b.snapshot().units.values()].filter(u => u.unit === 'big' || u.unit === 'dd' || u.unit.endsWith('-1945')).map(u => ({ id: u.id, unit: u.unit, group: u.group, pos: [...u.pos], hdg: Math.atan2(u.vel[0], -u.vel[2]), rot: u.rot, vel: [...u.vel], life: u.life, speed: Math.hypot(u.vel[0], u.vel[2]) }));
/** 跑 sec 秒，每半秒看一次；回傳全程最近的船身距離 */
export function watch(b, sec, each) { let near = Infinity; for (let i = 0; i < sec * 2; i++) { if (!b.step(30)) break; const l = units(b); for (let j = 0; j < l.length; j++) for (let k = 0; k < j; k++) if (Math.hypot(l[j].pos[0] - l[k].pos[0], l[j].pos[2] - l[k].pos[2]) < 700) near = Math.min(near, gap(l[j], l[k])); each?.(l, i / 2); } return near; }
export { group, run, wrap, RAD, parts };
