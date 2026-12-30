// 測試用：分區有形狀的假單位（和 `hull.json` 同一種寫法），挨打全部走 `damage.js`。1-7、1-8 寫 `create`、`hurt` 照這個樣子就好。
import { BEHAVIORS, SPECS, ARMS, parts, setup } from './fakes.js';
import { openZones, setZone, spread } from '../damage.js';
import { next } from '../rng.js';

const Z = (zone, kind, shape, hp, x = {}) => ({ zone, kind, ...shape, hp, suppress: null, recoverSec: 0, repairSec: null, armorMm: 0, needsPower: false, fire: 0, parent: null, ...x });
const box = (at, size) => ({ shape: 'box', at, size }), section = (z0, z1, y0, y1) => ({ shape: 'section', at: [0, (y0 + y1) / 2, (z0 + z1) / 2], z0, z1, y0, y1 });
/** 船：三段船身、前後砲塔、艦橋、機砲、甲板下的彈藥庫 */
export const HULL = [
  Z('bow', 'hull', section(-100, -40, -8, 8), 300, { armorMm: 100 }), Z('mid', 'hull', section(-40, 40, -8, 8), 400, { armorMm: 200, fire: 0.5 }), Z('stern', 'hull', section(40, 100, -8, 8), 300, { armorMm: 100 }),
  Z('t1', 'turret', box([0, 11, -60], [10, 6, 12]), 200, { armorMm: 300 }), Z('t2', 'turret', box([0, 11, 60], [10, 6, 12]), 200, { armorMm: 300 }), Z('bridge', 'bridge', box([0, 14, 0], [8, 12, 10]), 100, { suppress: 60, recoverSec: 20 }),
  Z('aa', 'aa', box([8, 9, 20], [6, 2, 16]), 60, { suppress: 10, recoverSec: 15 }), Z('engine', 'engine', box([0, -2, 20], [14, 8, 24]), 200, { armorMm: 100 }), Z('mag', 'magazine', box([0, -2, -60], [10, 5, 16]), 150, { armorMm: 50, parent: 'bow' }),
];
const JET = [Z('nose', 'hull', { shape: 'sphere', at: [0, 0, -7], r: 1 }, 20), Z('body', 'hull', { shape: 'capsule', at: [0, 0, -6], to: [0, 0, 7], r: 1 }, 60), Z('wing-l', 'wing', box([-4, 0, 1], [6, 0.4, 3]), 40), Z('wing-r', 'wing', box([4, 0, 1], [6, 0.4, 3]), 40)];
const TANK = [Z('hull', 'hull', box([0, 1, 0], [3.4, 2, 7.6]), 80, { armorMm: { front: 80, side: 40, rear: 20, top: 15 } }), Z('gun', 'gun', box([0, 2.5, 0], [2.4, 1, 3]), 40, { armorMm: 90 })];
const RUNWAY = [-400, -130, 130, 400].map((z, i) => Z('seg-' + (i + 1), 'runway', box([0, 0.5, z], [40, 1, 260]), 100, { repairSec: 30 }));
const POST = [Z('gun', 'gun', box([0, 3, 0], [10, 6, 10]), 60, { suppress: 8, recoverSec: 10 })], TEAM = [Z('all', 'hull', box([0, 1, 0], [20, 2, 20]), 30)];

const zoned = B => ({ ...B,
  create(d) { const s = B.create(d); s.zones = openZones(d.spec.zones, d.initial, d.carried, d.step); s.dice = [...d.rng]; return s; },
  set(s, what, v, step) { if (what !== 'zone') return B.set(s, what, v); for (const [k, to] of Object.entries(v)) setZone(s.spec.zones, s.zones, k, to, step); },
  hurt(s, d) {
    if (d.kind === 'underwater') return B.hurt(s, d);
    const r = spread(s.spec.zones, s.zones, d, { half: s.spec.size.hi[0], roll: () => next(s.dice) }), dead = s.spec.zones.filter(z => ['hull', 'wing', 'gun'].includes(z.kind) && s.spec.class !== 'ship').some(z => s.zones[z.zone].state === 'destroyed');
    if (dead && s.life === 'ok') { s.life = 'dying'; return { ...r, killed: true }; } s.power = !s.spec.zones.some(z => z.kind === 'engine' && s.zones[z.zone].state !== 'ok'); return r;
  } });
export const UNITS = { ...SPECS, hull: { ...SPECS.hull, zones: HULL }, jet: { ...SPECS.jet, zones: JET }, track: { ...SPECS.track, zones: TANK }, strip: { ...SPECS.strip, zones: RUNWAY }, post: { ...SPECS.post, zones: POST }, team: { ...SPECS.team, zones: TEAM } };
export const GUNS = { ...ARMS, ap: { ...ARMS.shell, chargeKg: 0, ammo: [{ id: 'ap', kind: 'ap', pen: [[0, 120], [10000, 60]] }], damage: { kind: 'pierce', power: 90 } } };
export const zonedParts = (x = {}) => parts({ behaviors: Object.fromEntries(Object.entries(BEHAVIORS).map(([k, b]) => [k, zoned(b)])), ...x });
export const tables = (units = {}, weapons = {}) => ({ ...setup().tables, units: { ...UNITS, ...units }, weapons: { ...GUNS, ...weapons } });
