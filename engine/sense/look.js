// 一個感測器看一個東西，看得到多遠：`rangeM × 目標的 signature × 姿態 × 海況 × 亮度`。能見度、雲、雨、煙、地形由世界的 `sight()` 算，兩邊同一個答案。
/** @typedef {import('./index.js').Look} Look */
/** @typedef {import('./index.js').Sensor} Sensor */
/** @typedef {import('../core/roster.js').Unit} Unit */
/** 露出水面不到這麼高的算小目標（潛望鏡、小艇），浪大就難找：每一級海況少 12% */
const LOW_M = 6, SEA = 0.12;
/** 開火以後幾步以內算 `firing` */
const FLASH = 180;
/** 1 節是幾公尺／秒 */
const KNOT = 0.5144;
/** 肉眼、雷達看它的最高點：行為模組在 `body.aux.top` 說現在最高到哪（桅桿、潛望鏡升起來了沒），沒說就是外框頂 @param {Unit} u */
export const topOf = u => u.body.aux.top ?? u.body.box.hi[1];
/** 聲音從船底出來：水面下幾公尺 @param {Unit} u */
export const wetOf = u => u.body.pos[1] + u.body.box.lo[1];
const wet = (/** @type {Unit} */ u) => (u.cls === 'ship' || u.cls === 'sub') && wetOf(u) < 0;

/** 目標現在在這種感測器前面多顯眼：兵器表的 `signature`，乘上現在符合的每一種姿態（行為模組填 `body.poses`；`firing` 由核心記） @param {any} sig @param {Unit | null} u @param {string} what @param {number} step */
export function shows(sig, u, what, step) {
  let k = sig?.[what] ?? 1; if (!u || !sig?.states) return k; for (const p of u.body.poses) k *= sig.states[p]?.[what] ?? 1;
  return step - u.shotAt <= FLASH ? k * (sig.states.firing?.[what] ?? 1) : k;
}
/** 亮度以外的全部倍率 @param {Look} x @param {Sensor} k @param {Unit} v 看的人 @param {Unit | null} u @param {import('../core/shots.js').Shot | null} s @param {any} [sig] */
export function factor(x, k, v, u, s, sig) {
  if ((k.power ?? k.kind !== 'eye') && !v.body.power) return 0;
  const shown = shows(sig ?? (u && x.spec[u.unit].signature), u, k.kind === 'sonar' ? 'sound' : k.kind, x.step); if (k.kind === 'eye') return shown * (u && low(u) ? Math.max(0, 1 - SEA * x.env.sea) : 1);
  if (k.kind === 'radar') return (u ? u.body.pos[1] + topOf(u) : /** @type {any} */ (s).pos[1]) < (k.minAltM ?? 0) ? 0 : shown;
  if (!wet(v) || (u ? !wet(u) : /** @type {any} */ (s).pos[1] >= 0)) return 0; const quiet = k.selfNoiseKn ? Math.max(0, 1 - Math.abs(v.body.speed) / (k.selfNoiseKn * KNOT)) : 1; return shown * quiet;
}
/** @param {Unit} u */
const low = u => (u.cls === 'ship' || u.cls === 'sub') && u.body.pos[1] + topOf(u) < LOW_M;
/** 目標那裡多亮，肉眼就看得到幾成；自己會發光的不管多暗都有那麼亮。夜視好的看暗處乘 `nightFactor`，但不會比白天遠 @param {import('../public.d.ts').World} world @param {number} px @param {number} py @param {number} pz @param {Sensor} k @param {Unit | null} u @param {any} spec */
export function bright(world, px, py, pz, k, u, spec) { const l = world.light(px, py, pz); return l >= 1 ? 1 : Math.min(1, Math.max(l * (k.nightFactor ?? 1), (u && spec[u.unit].signature?.light) ?? 0)); }
/** 在看得到的扇形裡、不在死角 @param {Sensor} k @param {number} hdg @param {number} dx @param {number} dz */
export function inArc(k, hdg, dx, dz) {
  if ((k.arc === undefined || k.arc >= 2 * Math.PI) && !k.blind?.length) return true; const full = 2 * Math.PI, a = ((Math.atan2(dx, -dz) - hdg) % full + full) % full;
  if (k.arc !== undefined && Math.min(a, full - a) > k.arc / 2) return false; for (const [from, to] of k.blind ?? []) if (from <= to ? a >= from && a <= to : a >= from || a <= to) return false; return true;
}
