// 玩家親手開船：車鐘和舵。砲交給電腦（分工 guns、aa）或各座位自己的零件。
import { clamp } from '../core/geom.js';

/** 車鐘的每一檔：推多少，負的是倒車 */
const BELL = /** @type {Record<string, number>} */ ({ 'power.astern': -1, 'power.stop': 0, 'power.slow': 0.3, 'power.half': 0.6, 'power.full': 1 });
export const ACTIONS = ['steer', ...Object.keys(BELL), 'power.up', 'power.down'];
/** 隔了這麼多步沒有人在開，再坐上來照現在的速度接 */
const GAP = 6;

/** 剛坐上來先照現在的速度，不會一接手就停下來或衝出去 @param {any} s */
const bell = s => { if (!s.hand || s.t - s.hand.t > GAP) s.hand = { t: s.t, order: clamp(s.speed / s.K.move.maxSpeed, -1, 1) }; return s.hand; };
/** @param {any} s @param {{ held: Record<string, any>, edges: readonly { a: string, v?: any, up?: true }[] }} x */
export function byHand(s, { held, edges }) {
  const h = bell(s); h.t = s.t; for (const e of edges) if (!e.up) { if (e.a in BELL) h.order = BELL[e.a]; else if ((e.a === 'power.up' || e.a === 'power.down') && typeof e.v === 'number') h.order = clamp(e.v, 0, 1); }
  return { move: { throttle: h.order, rudder: clamp((held.steer?.x ?? 0) / 127, -1, 1) }, aim: [], fire: [] };
}
/** 哪一檔亮著；沒有動力、舵卡住要說 @param {any} s @param {string} a @param {any} out */
export function lamp(s, a, out) {
  if (!ACTIONS.includes(a)) { out.why = 'none'; return; } out.why = a === 'steer' ? (s.jam === null ? '' : 'damaged') : s.power ? '' : 'no-power'; if (a in BELL) out.on = !!s.hand && s.hand.order === BELL[a];
}
