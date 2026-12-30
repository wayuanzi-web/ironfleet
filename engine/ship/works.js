// 哪一區壞了，船就少什麼：速度、動力、舵、射控。砲座跟著自己那一區，在 `guns.js`。
import { works } from '../core/damage.js';

/** 沒寫數字的 `speed`，那一區打壞剩幾成速度；機艙好幾間、壞一間沒寫數字的剩幾成〔預設值〕 */
const SLOW = 0.7, ONE_ENGINE = 0.5;
/** 水下在舵旁邊幾公尺內炸開，舵就卡住〔預設值〕 */
export const RUDDER_M = 10;
/** 這一區壞了會少什麼：`speed` 沒寫數字是 `SLOW` @param {any} z @param {string} what @returns {number | null} */
export function effect(z, what) { for (const e of z.effects ?? []) { if (e === what) return SLOW; if (typeof e === 'object' && e?.[what] !== undefined) return e[what]; } return null; }
/** 兵器表的分區分成幾類，一種船只算一次 @param {readonly any[]} zones */
export const organs = zones => ({ slow: zones.filter(z => effect(z, 'speed') !== null), engines: zones.filter(z => z.kind === 'engine'), heart: zones.filter(z => z.kind !== 'engine' && effect(z, 'power') !== null), steer: zones.filter(z => effect(z, 'rudder') !== null), eyes: zones.filter(z => effect(z, 'firecontrol') !== null) });

/**
 * 照分區現在的樣子算剩幾成速度、有沒有動力、舵卡在哪。舵那一區壞掉的那一刻卡住：正在轉的就卡在滿舵那一邊，直走的左右各半
 * @param {any} s @param {ReturnType<typeof organs>} O @param {() => number} dice
 */
export function feel(s, O, dice) {
  const gone = (/** @type {any} */ z) => s.zones[z.zone].state === 'destroyed'; let push = s.push0, dead = 0;
  for (const z of O.slow) if (gone(z)) push *= /** @type {number} */ (effect(z, 'speed')); for (const z of O.engines) if (gone(z)) { dead++; if (effect(z, 'speed') === null) push *= ONE_ENGINE; }
  s.push = push; s.dead = (O.engines.length > 0 && dead === O.engines.length) || O.heart.some(gone);
  if (s.jam === null) { if (O.steer.some(gone)) s.jam = Math.abs(s.rudder) > 0.25 ? Math.sign(s.rudder) : dice() < 0.5 ? -1 : 1; } else if (s.jammed && !O.steer.some(gone)) s.jam = null;
  s.jammed = O.steer.some(gone);
}
/** 射控還剩多少：艦橋、指揮儀好的比例，換成瞄準誤差要乘幾倍 @param {any} s @param {ReturnType<typeof organs>} O @param {number} blind 全沒了乘幾倍 */
export const sight = (s, O, blind) => O.eyes.length ? 1 + (blind - 1) * (1 - O.eyes.filter(z => works(z, s.zones[z.zone], s.power)).length / O.eyes.length) : 1;
