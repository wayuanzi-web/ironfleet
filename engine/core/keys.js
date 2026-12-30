// 每一個動作現在的樣子：能不能用、為什麼、剩幾發。由行為模組填，按鍵零件照畫。每 6 步更新一次。
/** @typedef {import('./battle.js').Sim} Sim */
const CLOSING = ['tmp.return', 'tmp.result', 'tmp.retry', 'tmp.skip'], TARGET = ['target.next', 'target.main'];
/** 動作清單裡的開關與它的兩個值，前面是開著；不在這裡的不是開關，核心不補（`test/core/keys.test.js` 和清單對） */
const OTHER = /** @type {Record<string, [string, string]>} */ ({ ...Object.fromEntries(['power.auto', 'power.pace', 'power.strafe', 'cruise', 'flap', 'brake.air', 'brake.dive', 'lead.auto', 'aim.hold', 'aim.follow', 'sea-skim', 'steady', 'link.join'].map(a => [a, ['on', 'off']])), bay: ['open', 'shut'], 'sys.map': ['open', 'shut'], gear: ['down', 'up'], hook: ['down', 'up'] });
/** 開關只填 `on` 的，補上按下去會換成哪一個。其他的由行為模組自己填 @param {string} a @param {any} k */
export function flip(a, k) { if (k.on !== undefined && k.next === undefined && OTHER[a]) k.next = OTHER[a][k.on ? 1 : 0]; }
/** @param {Sim} sim @param {Record<string, any>} keys 換裡面的值，不換物件 */
export function sayKeys(sim, keys) {
  const { S, act } = sim, me = S.me; if (keys.step === S.step || (keys.step !== undefined && S.step - keys.step < 6 && keys.seat === (me.seated ? me.unit : 0))) return;
  if (!('step' in keys)) for (const k of ['step', 'seat']) Object.defineProperty(keys, k, { value: -1, writable: true, enumerable: false });
  keys.step = S.step; keys.seat = me.seated ? me.unit : 0;
  const mine = me.seated ? act[me.unit - 1] : null, list = [...CLOSING, ...(mine ? [...TARGET, ...(mine.actions ?? [])] : [])];
  for (const a of Object.keys(keys)) if (!list.includes(a)) delete keys[a];
  for (const a of list) { const k = keys[a] ??= { why: '' }; for (const f of Object.keys(k)) delete k[f]; if (mine && !CLOSING.includes(a) && !TARGET.includes(a)) mine.keys?.(sim.R.by(me.unit).mind, a, k); const w = k.store; if (w) { rounds(sim, k, w); delete k.store; } delete k.contact; if (a === 'auto' || a.startsWith('auto:')) { k.on = a === 'auto' ? !!me.pilot : me.pilot === a.slice(5); if (k.on) k.next = 'off'; } else flip(a, k); k.why = sim.why(a); const args = k.why ? k.args ?? number(sim.spec['#' + w], k.why) : null; if (args) k.args = args; else delete k.args; }
}
/** 太近、太遠是幾公尺：武器表寫的。其他原因的數字由行為模組填 `out.args` @param {any} w @param {string} why */
function number(w, why) { const min = w?.release?.minRangeM ?? w?.minM, max = w?.release?.maxRangeM ?? w?.maxM; return why === 'too-close' && min > 0 ? { min } : why === 'too-far' && max > 0 ? { max } : null; }
/** 剩幾發、還要多久：彈在核心手上，所以由核心填 @param {Sim} sim @param {any} k @param {string} w */
function rounds(sim, k, w) {
  const { S, spec } = sim, u = sim.R.by(S.me.unit), arm = spec['#' + w], wait = (u.cool[w] ?? 0) - S.step, full = Math.max(1, (arm?.reloadSec ?? 0) * 60), refill = S.me.refill[w], inf = sim.ctx.setup.rampage?.refillSec[w];
  k.sub = { n: u.body.ammo[w] ?? 0, of: u.carried[w] ?? 0, ...(inf === undefined && u.carried[w] !== Infinity ? {} : { inf: true }), ...(refill === undefined ? {} : { sec: Math.max(0, (refill - S.step) / 60) }) }; k.reload = wait > 0 ? Math.max(0, 1 - wait / full) : 1;
}
/**
 * 一定要填的格有沒有填：字跟著 `at`、`pick` 走的，和開關的 `on`；`next` 有填的，要是清單裡的值。寫行為模組時拿快照的 `player.keys` 和動作清單（`engine/schema/pad/actions.json`）來問；輪不到的不用填
 * @param {Record<string, any>} keys @param {readonly { id: string, text?: string, input?: string, values?: readonly string[] }[]} defs @returns {string[]} 空的＝都填了
 */
export function lacks(keys, defs) {
  return Object.entries(keys).flatMap(([ref, k]) => {
    const d = defs.find(x => x.id === ref.split(':', 1)[0]); if (!d) return [`${ref} 不在動作清單`]; if (k.why === 'none') return [];
    const all = d.values ?? (d.input === 'toggle' ? ['on', 'off'] : null), odd = k.next !== undefined && all && !all.includes(k.next) ? [`${ref} 的 next 是 ${k.next}，不在清單`] : [];
    return [...(d.text && !k[d.text] ? [d.text] : []), ...(d.input === 'toggle' && k.on === undefined ? ['on'] : [])].map(f => `${ref} 少 ${f}`).concat(odd);
  });
}
