// 試玩用的替身：會開火的噴射機、照真的浮沉算的船、假的槍與飛彈。1-7、1-8b、1-8c 做好以後整支換掉。
import { fixedWing } from '../../engine/air/index.js';
import { ship as hull, WEAPONS as FAKE } from '../../engine/core/test/fakes.js';
import { makeFlood } from '../../engine/ship/flood/index.js';
const GUN = '_trial.gun', DART = '_trial.dart';
/** 這架飛機多出來的三格：真的 unit.json 還沒有掛載與機槍 */
export const fit = { loadouts: { default: { stores: [{ station: 'bomb0', store: DART, count: 4 }, { station: 'bomb1', store: DART, count: 4 }], recommended: true }, light: { stores: [{ station: 'bomb0', store: DART, count: 2 }, { station: 'bomb1', store: DART, count: 2 }] } }, mounts: [{ weapon: GUN, zone: 'nosebay', crew: 'player', rounds: 578 }] };
const KEYS = /** @type {Record<string, string>} */ ({ 'fire.main': GUN, 'drop.main': DART });

/** 飛的部分整個用真的，只多開火 */
export const jet = {
  ...fixedWing, actions: [...(fixedWing.actions ?? []), ...Object.keys(KEYS)],
  fromActions(/** @type {any} */ s, /** @type {any} */ x, /** @type {any} */ assists, /** @type {any} */ world) {
    const c = /** @type {any} */ (fixedWing).fromActions(s, x, assists, world), fire = [], target = x.target?.unit ?? null;
    if (x.held['fire.main']) fire.push({ weapon: GUN, target: null });
    for (const e of x.edges) if (e.a === 'drop.main' && !e.up) fire.push({ weapon: DART, target, count: 1 });
    return { ...c, fire };
  },
  /** 反艦飛彈打到飛機一樣炸掉 */
  hurt: (/** @type {any} */ s, /** @type {any} */ d, /** @type {any} */ w) => /** @type {any} */ (fixedWing).hurt(s, d.kind === 'underwater' ? { ...d, power: 400 } : d, w),
  /** 電腦開的：正前方看得到敵人就開槍 */
  think(/** @type {any} */ s, /** @type {any} */ q, /** @type {any} */ intel, /** @type {any} */ world, /** @type {any} */ ...rest) {
    const b = s.body, d = nose(b.rot ?? [0, 0, 0, 1]); s.shoot = 0;
    for (const c of intel) { const v = c.pos.map((/** @type {number} */ p, /** @type {number} */ i) => p - b.pos[i]), l = Math.hypot(...v); if (c.iff === 'enemy' && l < 1100 && (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / (l || 1) > 0.99) s.shoot = c.id; }
    return /** @type {any} */ (fixedWing).think(s, q, intel, world, ...rest);
  },
  control(/** @type {any} */ s, /** @type {any} */ p, /** @type {any} */ w) { const c = /** @type {any} */ (fixedWing).control(s, p, w); return s.shoot && s.foe ? { ...c, fire: [{ weapon: s.foe, contact: s.shoot }] } : c; },
  create(/** @type {any} */ d) { return Object.assign(/** @type {any} */ (fixedWing).create(d), { foe: d.spec.mounts?.find((/** @type {any} */ m) => m.crew === 'ai')?.weapon ?? '', shoot: 0 }); },
  keys(/** @type {any} */ s, /** @type {string} */ a, /** @type {any} */ out) { if (KEYS[a]) { out.why = ''; if (a === 'fire.main') out.at = 'cannon'; out.store = KEYS[a]; } else /** @type {any} */ (fixedWing).keys(s, a, out); },
};

/** 每一枚換一個地方進水，不然一直打同一格不會沉 */
const SPOTS = [3, -25, 33, -60, 60];
const flood = makeFlood(), P = { heel: 0, trim: 0, sink: 0, state: 'ok' };
/** 開的部分用假零件，進水、傾斜、沉用真的 1-7a；沉法只粗分五種 */
export const ship = {
  ...hull,
  create(/** @type {any} */ d) { const s = hull.create(d), file = d.tables.sinks[d.spec.id ?? 'pacific.yamato-1945']; return Object.assign(s, { file, f: flood.create(file), water: 4000, shown: null, took: 0, trim: 0, deep: 0 }); },
  float(/** @type {any} */ s, /** @type {number} */ steps, /** @type {any} */ world) {
    if (s.life === 'gone') return; s.water = world.depth(s.pos[0], s.pos[2]);
    for (let n = 0; n < steps; n += 3) flood.step(s.f, s.water);
    s.f.news.length = 0; const p = /** @type {typeof P} */ (flood.pose(s.f, P)); s.heel = p.heel; s.trim = p.trim; s.deep = p.sink;
    if (s.life !== 'dying' && s.f.dyingAt >= 0) { s.life = 'dying'; s.sinkClass = p.heel < -0.35 ? 'cap-left' : p.heel > 0.35 ? 'cap-right' : p.trim > 0.12 ? 'stern' : p.trim < -0.12 ? 'bow' : 'even'; s.shown = { flood: structuredClone(flood.save(s.f)), depth: s.water, verdict: { sinkClass: s.sinkClass, also: [] } }; }
    if (['under', 'settled', 'capsized'].includes(p.state)) { s.life = 'gone'; s.rest = 'settled'; }
  },
  step(/** @type {any} */ s, /** @type {any} */ c, /** @type {any} */ w, /** @type {any} */ i, /** @type {any} */ subs) { if (s.life === 'dying') { s.speed *= 0.995; for (let k = 0; k < 3; k++) { s.vel[k] = k === 1 ? 0 : s.vel[k] * 0.995; s.pos[k] += s.vel[k] / 60 / subs; } return; } hull.step(s, c, w, i, subs); },
  hurt(/** @type {any} */ s, /** @type {any} */ d) {
    if (d.kind !== 'underwater') return hull.hurt(s, d);
    flood.hole(s.f, { local: [Math.sign(d.local[0] || 1) * 18, -3, SPOTS[s.took++ % SPOTS.length]], kind: 'underwater' }); flood.fire(s.f, { local: [0, 10, d.local[2]], by: 'missile' }); return { result: 'burst', killed: false, cause: d.cause, zones: [] };
  },
  pose(/** @type {any} */ s, /** @type {any} */ b) {
    hull.pose(s, b); b.pos[1] = -s.deep; b.flood = 0; b.heel = s.heel; b.hull = s.life === 'ok' ? Math.max(0.05, 1 - s.deep / 10) : 0; if (s.shown) b.sink = s.shown;
    const h = Math.sin(s.trim / 2), k = Math.cos(s.trim / 2), [x, y, z, w] = b.rot; b.rot[0] = w * h + x * k; b.rot[1] = y * k + z * h; b.rot[2] = z * k - y * h; b.rot[3] = w * k - x * h;
  },
  save: (/** @type {any} */ s) => ({ ...s, f: flood.save(s.f) }), restore: (/** @type {any} */ j) => ({ ...j, f: flood.restore(j.f, j.file) }),
};

const nose = (/** @type {readonly number[]} */ [x, y, z, w]) => [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))];
/** 從機頭往前射；沒有目標就直直飛 */
const from = (/** @type {number} */ out, /** @type {number} */ down, /** @type {(w: any) => number} */ speed, /** @type {number} */ dies) => (/** @type {any} */ w, /** @type {any} */ a, /** @type {any} */ b, /** @type {any} */ _aim, /** @type {any} */ _rng, /** @type {any} */ s) => { const d = nose(a.body.rot); for (let i = 0; i < 3; i++) { s.pos[i] = a.body.pos[i] + d[i] * out; s.vel[i] = a.body.vel[i] + d[i] * speed(w); } s.pos[1] -= down; s.dies = dies; if (b) s.seek = { t: b.id }; };
const dart = {
  ...FAKE.missile, canFire: () => '', spawn: from(4, 1.6, () => 60, 60 * 70),
  /** 先掉一下、點火、轉向目標；打船的最後壓到水線打 */
  step(/** @type {any} */ w, /** @type {any} */ s, /** @type {any} */ to) {
    const v = Math.hypot(...s.vel) || 1, want = to ? to.body.pos.map((/** @type {number} */ p, /** @type {number} */ i) => p + (i === 1 && to.cls !== 'air' ? 4 - to.body.pos[1] : 0) - s.pos[i]) : s.vel, d = Math.hypot(...want) || 1, next = Math.min(w.speed, v + 5), k = to ? 0.05 : 0;
    if (to && d > 2500) want[1] += Math.min(400, d * 0.06); // 遠的時候平飛過去
    const m = Math.hypot(...want) || 1, n = s.vel.map((/** @type {number} */ x, /** @type {number} */ i) => x / v * (1 - k) + want[i] / m * k), l = Math.hypot(...n) || 1; for (let i = 0; i < 3; i++) { s.vel[i] = n[i] / l * next; s.pos[i] += s.vel[i] / 60; }
  },
};
export const BEHAVIORS = { 'fixed-wing': jet, surface: ship }, WEAPONS = { ...FAKE, gun: { ...FAKE.gun, canFire: () => '', spawn: from(9, 0.6, (w) => w.speed, 180) }, missile: dart };

/** 感測的替身：只看敵人，看得到就知道在哪，看不到 10 秒就忘記。真的是 `engine/sense/`（1-3b） */
const FAR = 20000, SEEN = ['ok', 'doomed'];
export const SENSE = { step(/** @type {any} */ { side, index, intel, units, hostile, world, step }) {
  if ((step + index) % 15) return; const here = (/** @type {any} */ u) => u.entered && u.left === null && SEEN.includes(u.body.life), mine = units.filter((/** @type {any} */ u) => u.side === side && here(u));
  for (const u of units) {
    if (u.side === side || hostile(side, u.side) !== 'enemy') continue; const old = intel.list.find((/** @type {any} */ c) => intel.who[c.id].uid === u.id);
    const seen = here(u) && mine.some((/** @type {any} */ e) => Math.hypot(...e.body.pos.map((/** @type {number} */ p, /** @type {number} */ i) => p - u.body.pos[i])) < FAR && world.sight(e.body.pos, u.body.pos, 'eye') > 0);
    if (!seen) { if (old) { old.ageSec += 0.25; intel.who[old.id].eye = false; if (old.ageSec > 10 || !here(u)) intel.list.splice(intel.list.indexOf(old), 1); } continue; }
    const c = old ?? { id: intel.next++, type: u.cls, iff: 'enemy', level: 'confirmed', errM: 0, bearingOnly: false, by: ['eye'], count: 1 }; if (!old) { intel.list.push(c); intel.who[c.id] = { uid: u.id, eye: true, told: '' }; }
    c.pos = [...u.body.pos]; c.vel = [...u.body.vel]; c.ageSec = 0; intel.who[c.id].eye = true;
  }
} };
