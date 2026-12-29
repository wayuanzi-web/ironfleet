// 每一個動作現在的樣子：能不能用、為什麼、剩幾發。由行為模組填，按鍵零件照畫。每 6 步更新一次。
/** @typedef {import('./battle.js').Sim} Sim */
const CLOSING = ['tmp.return', 'tmp.result', 'tmp.retry', 'tmp.skip'], TARGET = ['target.next', 'target.main'];
/** @param {Sim} sim @param {Record<string, any>} keys 換裡面的值，不換物件 */
export function sayKeys(sim, keys) {
  const { S, act } = sim, me = S.me; if (keys.step === S.step || (keys.step !== undefined && S.step - keys.step < 6 && keys.seat === (me.seated ? me.unit : 0))) return;
  if (!('step' in keys)) for (const k of ['step', 'seat']) Object.defineProperty(keys, k, { value: -1, writable: true, enumerable: false });
  keys.step = S.step; keys.seat = me.seated ? me.unit : 0;
  const mine = me.seated ? act[me.unit - 1] : null, list = [...CLOSING, ...(mine ? [...TARGET, ...(mine.actions ?? [])] : [])];
  for (const a of Object.keys(keys)) if (!list.includes(a)) delete keys[a];
  for (const a of list) { const k = keys[a] ??= { why: '' }; for (const f of Object.keys(k)) delete k[f]; if (mine && !CLOSING.includes(a) && !TARGET.includes(a)) mine.keys?.(sim.R.by(me.unit).mind, a, k); const w = k.store; if (w) { rounds(sim, k, w); delete k.store; } k.why = sim.why(a); const args = k.why ? k.args ?? number(sim.spec['#' + w], k.why) : null; if (args) k.args = args; else delete k.args; }
}
/** 太近、太遠是幾公尺：武器表寫的。其他原因的數字由行為模組填 `out.args` @param {any} w @param {string} why */
function number(w, why) { const min = w?.release?.minRangeM ?? w?.minM, max = w?.release?.maxRangeM ?? w?.maxM; return why === 'too-close' && min > 0 ? { min } : why === 'too-far' && max > 0 ? { max } : null; }
/** 剩幾發、還要多久：彈在核心手上，所以由核心填 @param {Sim} sim @param {any} k @param {string} w */
function rounds(sim, k, w) {
  const { S, spec } = sim, u = sim.R.by(S.me.unit), arm = spec['#' + w], wait = (u.cool[w] ?? 0) - S.step, full = Math.max(1, (arm?.reloadSec ?? 0) * 60), refill = S.me.refill[w], inf = sim.ctx.setup.rampage?.refillSec[w];
  k.sub = { n: u.body.ammo[w] ?? 0, of: u.carried[w] ?? 0, ...(inf === undefined && u.carried[w] !== Infinity ? {} : { inf: true }), ...(refill === undefined ? {} : { sec: Math.max(0, (refill - S.step) / 60) }) }; k.reload = wait > 0 ? Math.max(0, 1 - wait / full) : 1;
}
