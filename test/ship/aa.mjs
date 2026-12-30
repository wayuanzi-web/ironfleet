// 防空測試共用：真的船體檔（砲在哪、分區、射界），推估的武器數字，一群照固定路線飛的靶機。
import fs from 'node:fs';
import { SHIPS, sea, fleet, RAD } from './sea.mjs';
import { BEHAVIORS, WEAPONS, SPECS, group } from '../../engine/core/test/fakes.js';
import { makeShip } from '../../engine/ship/index.js';
import { shell, flak } from '../../engine/weapons/shell/index.js';
import { gun } from '../../engine/weapons/gun/index.js';

const hull = id => { const h = JSON.parse(fs.readFileSync(new URL(`../../packs/pacific/units/${id}/hull.json`, import.meta.url), 'utf8')); h.mounts = h.mounts.map(m => ({ ...m, yaw: -(m.yaw ?? 0), arc: m.arc && [-m.arc[1], -m.arc[0]] })); return h; };
export const HULLS = { 'yamato-1945': hull('yamato-1945'), 'yahagi-1945': hull('yahagi-1945'), 'kagero-1945': hull('kagero-1945') };
export const ARMS = {
  'mg-25': { id: 'mg-25', class: 'gun', calMm: 25, chargeKg: 0.01, speed: 900, rpm: 110, flight: { lifeSec: 4 }, release: { maxRangeM: 2500 }, dragK: 0.0004, lowAlt: { belowM: 35, factor: 0.4 }, dispersion: { deflFrac: 0.01, rangeFrac: 0.01 }, damage: { kind: 'pierce', power: 0.4 } },
  'ha-127': { id: 'ha-127', class: 'flak', calMm: 127, chargeKg: 2, speed: 720, reloadSec: 6.6, floorM: 150, release: { maxRangeM: 9000 }, flight: { lifeSec: 15 }, dispersion: { deflFrac: 0.005, rangeFrac: 0.03 }, damage: { kind: 'blast', power: 10, radiusM: 25 } },
  'san-46': { id: 'san-46', class: 'flak', calMm: 460, chargeKg: 60, speed: 780, reloadSec: 55, floorM: 300, release: { maxRangeM: 16000, minRangeM: 3000 }, flight: { lifeSec: 30 }, dispersion: { deflFrac: 0.004, rangeFrac: 0.03 }, damage: { kind: 'blast', power: 40, radiusM: 80 } },
  'ap-46': { id: 'ap-46', class: 'shell', calMm: 460, chargeKg: 34, speed: 780, reloadSec: 40, release: { maxRangeM: 40000 }, dispersion: { deflFrac: 0.004 }, damage: { kind: 'pierce', power: 160 } },
};
const AA = zones => zones.flatMap(zone => ['aa25', 'aa25s', 'aa25t'].map(part => ({ part, weapon: 'mg-25', zone, tubes: 3, bundle: 8 }))), HA = zones => zones.flatMap(zone => ['ha127', 'ha127o'].map(part => ({ part, weapon: 'ha-127', zone, bundle: 1 })));
const arm = (id, base, mounts) => { const h = HULLS[id]; return { ...base, id, zones: h.zones, size: h.size, mounts }; };
export const ARMED = {
  'yamato-1945': arm('yamato-1945', SHIPS.big, [...AA(['aa-port', 'aa-starboard', 'aa-bow', 'aa-stern', 'ha-port', 'ha-starboard', 'bridge', 'secondary-2']), ...HA(['ha-port', 'ha-starboard']), ...['turret-1', 'turret-2', 'turret-3'].flatMap(zone => ['san-46', 'ap-46'].map(weapon => ({ part: 'jp-46cm-triple', weapon, zone, bundle: 1 })))]),
  'yahagi-1945': arm('yahagi-1945', { ...SHIPS.dd, tons: 7600, draft: 5.6 }, ['aa-front', 'aa-mid', 'aa-aft'].flatMap(zone => [{ part: 'jp-25mm-triple-s', weapon: 'mg-25', zone, tubes: 3 }, { part: 'jp-25mm-single-open', weapon: 'mg-25', zone, tubes: 1 }])),
  'kagero-1945': arm('kagero-1945', SHIPS.dd, [{ part: 'aa25', weapon: 'mg-25', zone: 'bridge', tubes: 3 }]),
};
/** 照固定的圈子繞的靶機：半徑、高度、速度、方向由分隊的 `more.ring` 給；不開火 */
export const drone = { create: ({ at, spec, more, id }) => ({ id, a: Math.atan2(at[0], -at[2]), r: more.ring?.r ?? Math.hypot(at[0], at[2]), y: at[1], v: more.ring?.v ?? 150, hp: spec.hp, life: 'ok' }), think: () => ({}), control: () => ({ move: {}, aim: [], fire: [] }), guard: (_s, c) => c, step(s, _c, _w, _i, n) { s.a += s.v / s.r / 60 / n; }, hurt(s, d) { s.hp -= d.power; if (s.hp <= 0) s.life = 'gone'; return { result: 'pen', killed: s.hp <= 0, cause: d.cause, zones: [] }; }, pose(s, b) { b.pos[0] = Math.sin(s.a) * s.r; b.pos[1] = s.y; b.pos[2] = -Math.cos(s.a) * s.r; b.vel[0] = Math.cos(s.a) * s.v; b.vel[1] = 0; b.vel[2] = Math.sin(s.a) * s.v; b.hdg = s.a + Math.PI / 2; b.speed = s.v; b.life = s.life; }, float() {}, set() {}, save: s => ({ ...s }), restore: j => ({ ...j }) };
export const TARGET = { ...SPECS.jet, id: 'target', move: [{ kind: 'drone', params: { maxSpeed: 300 } }], hp: 1e9, zones: [], weapons: [], loadouts: {}, seats: [{ seat: 'air', preset: 'fighter', takeover: true }], signature: { eye: 1, radar: 1 } };
/** 開一場：`ships`＝分隊，`foes`＝靶機分隊 */
export const fight = (groups, x = {}, p = {}) => sea(groups, { ...x, weapons: { ...ARMS, ...x.weapons }, tables: { units: { ...SPECS, ...SHIPS, ...ARMED, target: TARGET, ...x.units }, hulls: HULLS, ...x.tables } }, { behaviors: { ...BEHAVIORS, surface: makeShip(), drone }, weapons: { ...WEAPONS, gun, shell, flak }, ...p });
export const drones = (id, n, at, more = {}, x = {}) => group(id, 'blue', 'target', at, { count: n, speed: 150, order: null, more: { ammo: {}, ring: more, formation: { type: 'line', spacingM: 150 } }, ...x });
/** 有彈的分隊（`fleet` 的一律沒彈） */
export const armed = (id, unit, count, formation, order, x = {}) => fleet(id, unit, count, formation, order, { ...x, more: { ammo: undefined, ...x.more } });
export { fleet, group, RAD };
