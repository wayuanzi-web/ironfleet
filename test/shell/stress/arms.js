// 壓力測試的行為與武器：都是替身，照試玩頁那一份（../arms.js）改。多出來的只有「哪一把槍、哪一種彈看兵器表」，火點、車、隊伍用核心測試的假單位。
import { fixedWing } from '../../../engine/air/index.js';
import { BEHAVIORS as MOCK, WEAPONS as FAKE } from '../../../engine/core/test/fakes.js';
import { BEHAVIORS as TRIAL, SENSE as SEE, WEAPONS as ARMS } from '../arms.js';
/** 鍵 → 武器，照這一架的兵器表 @param {any} spec @returns {Record<string, string>} */
const keysOf = (spec) => ({ 'fire.main': spec.mounts?.find((/** @type {any} */ m) => m.crew === 'player')?.weapon ?? '', 'drop.main': spec.loadouts?.default?.stores[0]?.store ?? '' });
const plane = {
  ...TRIAL['fixed-wing'],
  create(/** @type {any} */ d) { return Object.assign(/** @type {any} */ (TRIAL['fixed-wing']).create(d), { armed: keysOf(d.spec) }); },
  fromActions(/** @type {any} */ s, /** @type {any} */ x, /** @type {any} */ assists, /** @type {any} */ world) {
    const c = /** @type {any} */ (fixedWing).fromActions(s, x, assists, world), k = s.armed, fire = [], target = x.target?.unit ?? null;
    if (x.held['fire.main']) fire.push({ weapon: k['fire.main'], target: null }); for (const e of x.edges) if (e.a === 'drop.main' && !e.up) fire.push({ weapon: k['drop.main'], target, count: 1 });
    return { ...c, fire };
  },
  /** 自己這一架很耐打：量到一半沒了就收場，數字接不起來 */
  hurt: (/** @type {any} */ s, /** @type {any} */ d, /** @type {any} */ w) => /** @type {any} */ (TRIAL['fixed-wing']).hurt(s, s.armed['fire.main'] ? { ...d, power: d.power * 0.01 } : d, w),
  keys(/** @type {any} */ s, /** @type {string} */ a, /** @type {any} */ out) { const w = s.armed[a]; if (w) { out.why = ''; if (a === 'fire.main') out.at = 'cannon'; out.store = w; } else /** @type {any} */ (fixedWing).keys(s, a, out); },
};
/** 站在地上，不是海平面。假單位只認三格動法，從兵器表換過來 */
const ground = (/** @type {any} */ b, /** @type {(p: any) => any} */ move) => ({ ...b, create(/** @type {any} */ d) { return b.create({ ...d, spec: { ...d.spec, move: [{ ...d.spec.move[0], params: move(d.spec.move[0].params) }] } }); }, step(/** @type {any} */ s, /** @type {any} */ c, /** @type {any} */ w, /** @type {any} */ i, /** @type {any} */ subs) { b.step(s, c, w, i, subs); if (s.life === 'ok') s.pos[1] = Math.max(0, w.height(s.pos[0], s.pos[2])); } });
/**
 * 假單位把整張兵器表、整份沉沒檔放在狀態裡，存檔會大好幾倍，量出來就不是真的了：存的時候拿掉，讀的時候照代號補回來
 * @param {any} b
 */
const light = (b) => {
  const known = /** @type {Map<string, any>} */ (new Map());
  return { ...b, create(/** @type {any} */ d) { const s = b.create(d); known.set(s.unit = d.spec.id, { spec: s.spec, ...(s.file && { file: s.file }) }); return s; }, save(/** @type {any} */ s) { const { spec: _s, file: _f, ...rest } = b.save ? b.save(s) : s; return rest; }, restore(/** @type {any} */ j) { const all = { ...j, ...known.get(j.unit) }; return b.restore ? b.restore(all) : all; } };
};
export const BEHAVIORS = { 'fixed-wing': plane, surface: light(TRIAL.surface), static: light(ground(MOCK.static, () => ({ maxSpeed: 1, accel: 0, turnRate: 0 }))), tracked: light(MOCK.tracked), walk: light(ground(MOCK.walk, (p) => ({ maxSpeed: p.speed, accel: 2, turnRate: 3 }))) };
/** 炸彈離機時不等開彈艙，按了就掉 */
export const WEAPONS = { ...ARMS, bomb: { ...FAKE.bomb, canFire: () => '' }, flak: FAKE.flak };
export const SENSE = SEE;
