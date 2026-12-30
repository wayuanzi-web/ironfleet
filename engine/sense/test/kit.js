// 測試共用：兩邊各一個會看的單位、一個藏得住的目標，和「幾公尺才看得到」的量法。單位、武器、世界借戰場核心測試用的替身。
import { open as start, run } from '../../core/test/lab.js';
import { SPECS, ARMS, group, setup, parts, flatSea, BEHAVIORS } from '../../core/test/fakes.js';
import { makeWorld } from '../../world/index.js';
import { island } from '../../world/test/island.js';
import { makeSense } from '../index.js';

export const eye = (x = {}) => ({ kind: 'eye', rangeM: 12000, ...x }), radar = (x = {}) => ({ kind: 'radar', rangeM: 30000, errM: 100, errRad: 0.01, ...x }), sonar = (x = {}) => ({ kind: 'sonar', mode: 'passive', rangeM: 8000, errRad: 0.02, ...x });
/** 潛艦的替身：姿態與最高點由開場狀態帶進來，跟正式的行為模組一樣填在 `pose` */
const boat = { ...BEHAVIORS.surface, create(d) { const s = BEHAVIORS.surface.create(d); s.want = d.initial.pose ?? null; return s; }, pose(s, b) { BEHAVIORS.surface.pose(s, b); b.poses.length = 0; if (s.want) b.poses.push(...s.want.poses); if (s.want) { b.aux.top = s.want.top; b.pos[1] = s.want.y; } } };
export const TUBE = { ...SPECS.hull, class: 'sub', size: { lo: [-4, -5, -45], hi: [4, 6, 45] }, move: [{ kind: 'boat', params: { maxSpeed: 10, accel: 1, turnRate: 0.05 } }], zones: [], weapons: [], loadouts: {}, sensors: [], signature: { eye: 0.4, radar: 0.3, sound: 0.5, states: { surfaced: { eye: 2 }, periscope: { eye: 0.25, radar: 0.2 }, fast: { sound: 3 } } } };
/** 每一種都看得到：`sensors` 換成要測的 */
export const UNITS = { ...SPECS, tube: TUBE, hull: { ...SPECS.hull, sensors: [eye()] }, deck: { ...SPECS.deck, sensors: [eye()] }, jet: { ...SPECS.jet, sensors: [eye()], signature: { eye: 0.6 } }, post: { ...SPECS.post, sensors: [eye()] }, track: { ...SPECS.track, sensors: [eye()] }, blind: { ...SPECS.post, sensors: [], weapons: [], loadouts: {} } };
export const quiet = { more: { ammo: {} } }, SKILL = setup().difficulty.enemy;
const alone = { player: null, roles: [], goal: null, endWhen: null };
/** 白天、清楚、平海；`x.units`、`x.weapons` 蓋過兵器表，`x.env` 蓋過天氣 */
export function open(x = {}, p = {}) {
  const { units = {}, weapons = {}, env = {}, skill = {}, ...rest } = x, T = setup().tables, s = { ...SKILL, reactSec: 0, ...skill };
  return start({ ...alone, tables: { ...T, units: { ...UNITS, ...units }, weapons: { ...ARMS, ...weapons } }, env: { sea: 0, visibilityKm: 60, light: 1, ...env }, difficulty: { level: 'normal', enemy: s, ally: s }, ...rest }, parts({ behaviors: { ...BEHAVIORS, boat }, sense: makeSense(), world: flatSea(), ...p }));
}
/** 接真的世界（`engine/world/`）：時刻、月亮、雲、海、地形都是真的算法。`x.time` 是 "12:00" */
const seaKit = makeWorld({}), landKit = makeWorld({ terrain: /** @type {any} */ (island()) });
export function real(x = {}, land = false, p = {}) {
  const { time = '12:00', env = {}, ...rest } = x, [h, m] = time.split(':').map(Number); return open({ world: { radiusKm: 40, bounds: {}, anchors: {}, tideM: 0, latLon: [10, 165].map(v => v * Math.PI / 180) }, env: { date: '2001-03-20', time, timeSec: h * 3600 + m * 60, light: undefined, ...env }, ...rest }, { world: land ? landKit : seaKit, ...p });
}
/** 這一方情報裡的清單：存檔裡那一份，不是單位的真實位置 */
export const intel = (b, side) => b.intel(side);
export const about = (b, side, uid) => intel(b, side).find(c => c.unit === uid) ?? null;
/** 看的人站著不動，目標放在幾公尺外最遠還會被發現（誤差 20 公尺） @param {(d: number) => any} make 給距離，組一場；看的人是藍方 */
export function reach(make, { sec = 40, max = 30000, side = 'blue', uid = 2 } = {}) {
  let lo = 0, hi = max; while (hi - lo > 20) { const d = (lo + hi) / 2, b = make(d); let hit = false; for (let i = 0; i < sec * 2 && !hit; i++) { b.step(30); hit = !!about(b, side, uid); } if (hit) lo = d; else hi = d; } return lo;
}
export { group, run, setup };
