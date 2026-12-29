// 特技：按了才做，一般推桿永遠不會翻過去。滾一圈；或往下推著按，翻背拉下、反向改平。
import { move } from '../body.js';
/** @typedef {import('../body.js').Body} Body */ /** @typedef {import('../body.js').Seen} Seen */ /** @typedef {import('./hand.js').Hand} Hand */
/** 太慢不能做；翻背拉下要多高、最快多少 */
const SLOW = 110, ROOM = 1800, FAST = 330;
/** 做完隔幾秒才能再做 */
const REST = 3;
const down = (/** @type {Hand} */ h) => h.on && h.y < -0.5;
/** 現在能不能做，`""`＝能 @param {Body} s @param {Hand} h @param {Seen} e @param {number} agl 離地幾公尺 */
export function whyStunt(s, h, e, agl) { if (h.stunt || s.t < h.ready || s.gear) return 'stunt-wait'; if (e.V < SLOW) return 'stunt-slow'; return !down(h) ? '' : agl < ROOM ? 'stunt-low' : e.V > FAST ? 'stunt-fast' : ''; }
/** 從這一刻的滾轉開始數 @param {Body} s @param {Hand} h @param {Seen} e @param {number} agl @param {number} dt */
export function startStunt(s, h, e, agl, dt) { if (whyStunt(s, h, e, agl)) return; h.stunt = down(h) ? 'split' : 'roll'; h.dir = Math.sign(h.x) || 1; h.phase = 0; h.from = s.turned + s.w[2] * dt; }
/** 這一步的操縱量；做完了是 null @param {Body} s @param {Hand} h @param {Seen} e */
export function stunt(s, h, e) {
  const done = h.dir * (s.turned - h.from), end = () => { h.stunt = ''; h.want = 'level'; h.ready = s.t + REST; return null; };
  const roll = (/** @type {number} */ angle, /** @type {number} */ rate, /** @type {number} */ n) => move({ mode: 'roll', turn: h.from + h.dir * angle, rollRate: rate, n });
  if (h.stunt === 'roll') return 2 * Math.PI - done < 0.06 ? end() : roll(2 * Math.PI, 3.1, Math.cos(e.bank) * Math.cos(e.gamma) + 0.25);
  if (h.phase === 0) { if (Math.PI - done < 0.08) h.phase = 1; return roll(Math.PI, 2.1, 0.4); }
  if (h.phase === 1 && e.gamma < -1.2) h.phase = 2;
  const n = s.k.maxG * 0.85; if (h.phase === 1) return move({ bank: h.dir * (Math.PI - 0.001), n, rollRate: 1.2 });
  if (e.gamma > -0.12) end();                                                  // 這一步還拉著，下一步才改平
  return e.gamma > -1.05 ? move({ bank: 0, n, rollRate: 1.2 }) : move({ mode: 'roll', turn: s.turned, rollRate: 1, n });
}
