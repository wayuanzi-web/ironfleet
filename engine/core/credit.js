// 功勞歸屬：誰打的（`by`）、算誰的功勞（`credit`）、為什麼（`cause`）。只有這裡決定；事件、條件、結算、連殺都讀同一筆。
// 一筆歸屬＝`{ step, by, credit, mine, hand, rel, ext, weapon, cls, how }`，記在單位上：`last` 最後打到它的、`doom` 讓它沒救的、`lit` 每一區是誰點著的、`press` 正在逼它的。
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./shots.js').Shot} Shot */
/** @typedef {{ step: number, by: number, credit: number, mine: boolean, hand: boolean, rel: Shot['rel'] | null, ext: Shot['ext'] | null, weapon: string, cls: string, how: string, target: number }} Blame */
/** 打人的那一邊：一枚彈，或不是彈的（誘爆、時間表） @typedef {{ by: number, side: string, credit: number, mine: boolean, hand: boolean, rel: Shot['rel'] | null, ext: Shot['ext'] | null, weapon: string, cls: string, target: number, near: number }} Source */

/** 被逼多久以內的還算（步） */
export const PRESS_STEPS = 600;
/** 燒起來以後才發生的 */
const BURN = new Set(['cookoff-start', 'cookoff-cancel', 'chain', 'blast']);
/** 被什麼逼的 */
const PRESSED = /** @type {Record<string, string>} */ ({ torpedo: 'torpedo-in-water', bomb: 'bombed', missile: 'missile-inbound', rocket: 'under-fire', depth: 'depth-charged' });
/** 沒有人打的，`by` 寫它自己，沒有功勞 @param {Unit} u @param {number} step @param {string} how @returns {Blame} */
const own = (u, step, how) => ({ step, by: u.id, credit: 0, mine: false, hand: false, rel: null, ext: null, weapon: '', cls: '', how, target: 0 });

/** 記一筆 @param {Source} s @param {number} step @param {string} how @returns {Blame} */
export const mark = (s, step, how) => ({ step, by: s.by, credit: s.credit, mine: s.mine, hand: s.hand, rel: s.rel && { ...s.rel }, ext: s.ext && { ...s.ext }, weapon: s.weapon, cls: s.cls, how, target: s.target });
/** 已經有的一筆當來源（誘爆波及別人：算點火的那一個的） @param {Blame} b @param {string} side @returns {Source} */
export const again = (b, side) => ({ by: b.by, side, credit: b.credit, mine: b.mine, hand: b.hand, rel: b.rel, ext: b.ext, weapon: b.weapon, cls: b.cls, target: 0, near: Infinity });

/**
 * 分區變了算誰的：這一步剛打到的 → 時間表改的 → 正在燒，算點火的 → 最後打到它的 → 它自己
 * @param {Unit} u @param {number} step @param {string} [zone] @returns {Blame}
 */
export function zoneBlame(u, step, zone) {
  if (u.last?.step === step) return u.last; if (u.script === step) return own(u, step, 'timeline');
  return (zone && u.lit[zone]) || u.last || own(u, step, u.body.cause || 'self');
}
/**
 * 沒了、沒救了、沉法定了，算誰的：讓它沒救的那一個先，之後再補的不搶；否則這一步剛打到的 → 燒死的算最早點火的 → 最後打到它的 → 正在逼它的（逼到自己撞下去） → 它自己
 * @param {Unit} u @param {number} step @returns {Blame}
 */
export function lifeBlame(u, step) {
  if (u.doom) return u.doom; if (u.last?.step === step) return u.last; if (u.script === step) return own(u, step, 'timeline');
  const how = u.body.cause; if (how === 'fire' || how === 'cook-off') { let b = /** @type {Blame | null} */ (null); for (const z in u.lit) if (!b || u.lit[z].step < b.step) b = u.lit[z]; if (b) return { ...b, how }; }
  if (u.last) return u.last; const p = u.press; if (p && step - p.step <= PRESS_STEPS) return { ...own(u, step, how || 'pressed'), credit: p.credit, mine: p.mine, hand: p.hand, weapon: p.weapon, cls: p.cls };
  return own(u, step, how || 'self');
}
/** 行為模組報的那幾種事算誰的 @param {Unit} u @param {number} step @param {string} kind @param {string} [zone] */
export const newsBlame = (u, step, kind, zone) => BURN.has(kind) ? zoneBlame(u, step, zone) : lifeBlame(u, step);
/** 事件的共同欄位 @param {Unit} u @param {Blame} b */
export const tagOf = (u, b) => ({ who: u.id, target: u.id, by: b.by, cause: b.how, ...(b.credit ? { credit: b.credit } : {}), ...(b.weapon ? { weapon: b.weapon } : {}), ...(b.hand ? { hand: /** @type {const} */ (true) } : {}) });

/** 記下正在逼它的。水裡的魚雷最急，後來的機槍不會蓋掉它 @param {Unit} u @param {Source} s @param {number} step */
export function press(u, s, step) {
  const p = u.press, on = p && step - p.step <= PRESS_STEPS; if (on && p.cls === 'torpedo' && s.cls !== 'torpedo') { p.helped ||= s.mine; return; }
  // `hdg`＝開始被逼的時候朝哪；`drawn`＝轉過來打玩家了；`helped`＝玩家也有份
  u.press = { step, by: s.by, credit: s.credit, mine: s.mine, hand: s.hand, weapon: s.weapon, cls: s.cls, hdg: on ? p.hdg : u.body.hdg, drawn: on ? p.drawn : false, helped: s.mine || (on && p.helped) };
}
/** 被逼的那幾種事件（轉向、丟彈、離場）的共同欄位 @param {Unit} u @param {number} step */
export function pressTag(u, step) { const p = u.press; return p && step - p.step <= PRESS_STEPS ? { by: p.by, credit: p.credit, cause: PRESSED[p.cls] ?? 'under-fire', ...(p.weapon ? { weapon: p.weapon } : {}), ...(p.hand ? { hand: /** @type {const} */ (true) } : {}) } : null; }
/** 魚雷照現在的方向走下去，離它最近幾公尺；正在走遠的是無限遠 @param {Shot} s @param {Unit} u */
export function passBy(s, u) { const b = u.body, x = b.pos[0] - s.pos[0], z = b.pos[2] - s.pos[2], vx = b.vel[0] - s.vel[0], vz = b.vel[2] - s.vel[2], v = vx * vx + vz * vz, t = v ? -(x * vx + z * vz) / v : 0; return t <= 0 ? Infinity : Math.max(0, Math.hypot(x + vx * t, z + vz * t) - b.box.hi[2] * 0.5); }
