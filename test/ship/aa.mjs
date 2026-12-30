// 防空測試共用：真的三艘船與武器檔，一群照固定路線飛的靶機。
import fs from 'node:fs';
import { SHIPS, sea, fleet, RAD } from './sea.mjs';
import { ready } from '../../engine/schema/ready.js';
import { BEHAVIORS, WEAPONS, SPECS, group } from '../../engine/core/test/fakes.js';
import { makeShip } from '../../engine/ship/index.js';
import { shell, flak } from '../../engine/weapons/shell/index.js';
import { gun } from '../../engine/weapons/gun/index.js';

const P = 'pacific.', file = (id, f) => { const u = new URL(`../../packs/pacific/units/${id}/${f}.json`, import.meta.url); return fs.existsSync(u) ? ready(f, JSON.parse(fs.readFileSync(u, 'utf8'))) : null; };
/** 三艘真的船：兵器表、船體檔、沉沒檔、用到的武器，和組開場一樣讀（代號帶包名） */
const SHIP3 = ['yamato-1945', 'yahagi-1945', 'kagero-1945'], table = f => Object.fromEntries(SHIP3.map(id => [P + id, file(id, f)]));
export const HULLS = table('hull'), SINKS = table('sink');
export const ARMED = Object.fromEntries(Object.entries(table('unit')).map(([id, u]) => [id, { ...u, zones: HULLS[id].zones, size: HULLS[id].size }]));
export const ARMS = Object.fromEntries([...new Set(Object.values(ARMED).flatMap(u => u.mounts.map(m => m.weapon)))].map(id => [id, file(id.slice(P.length), 'weapon')]));
/** 照固定的圈子繞的靶機：半徑、高度、速度、方向由分隊的 `more.ring` 給；不開火 */
export const drone = { create: ({ at, spec, more, id }) => ({ id, a: Math.atan2(at[0], -at[2]), r: more.ring?.r ?? Math.hypot(at[0], at[2]), y: at[1], v: more.ring?.v ?? 150, hp: spec.hp, life: 'ok' }), think: () => ({}), control: () => ({ move: {}, aim: [], fire: [] }), guard: (_s, c) => c, step(s, _c, _w, _i, n) { s.a += s.v / s.r / 60 / n; }, hurt(s, d) { s.hp -= d.power; if (s.hp <= 0) s.life = 'gone'; return { result: 'pen', killed: s.hp <= 0, cause: d.cause, zones: [] }; }, pose(s, b) { b.pos[0] = Math.sin(s.a) * s.r; b.pos[1] = s.y; b.pos[2] = -Math.cos(s.a) * s.r; b.vel[0] = Math.cos(s.a) * s.v; b.vel[1] = 0; b.vel[2] = Math.sin(s.a) * s.v; b.hdg = s.a + Math.PI / 2; b.speed = s.v; b.life = s.life; }, float() {}, set() {}, save: s => ({ ...s }), restore: j => ({ ...j }) };
export const TARGET = { ...SPECS.jet, id: 'target', move: [{ kind: 'drone', params: { maxSpeed: 300 } }], hp: 1e9, zones: [], weapons: [], loadouts: {}, seats: [{ seat: 'air', preset: 'fighter', takeover: true }], signature: { eye: 1, radar: 1 } };
/** 開一場：`ships`＝分隊，`foes`＝靶機分隊 */
export const fight = (groups, x = {}, p = {}) => sea(groups, { ...x, weapons: { ...ARMS, ...x.weapons }, tables: { units: { ...SPECS, ...SHIPS, ...ARMED, target: TARGET, ...x.units }, hulls: HULLS, sinks: SINKS, ...x.tables } }, { behaviors: { ...BEHAVIORS, surface: makeShip(), drone }, weapons: { ...WEAPONS, gun, shell, flak }, ...p });
export const drones = (id, n, at, more = {}, x = {}) => group(id, 'blue', 'target', at, { count: n, speed: 150, order: null, more: { ammo: {}, ring: more, formation: { type: 'line', spacingM: 150 } }, ...x });
/** 有彈的分隊（`fleet` 的一律沒彈） */
export const armed = (id, unit, count, formation, order, x = {}) => fleet(id, unit, count, formation, order, { ...x, more: { ammo: undefined, ...x.more } });
export { fleet, group, RAD };
