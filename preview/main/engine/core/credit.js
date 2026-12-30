// 功勞歸屬：誰打的（`by`）、算誰的功勞（`credit`）、為什麼（`cause`）。只有這裡決定；事件、條件、結算、連殺都讀同一筆。
// 一筆歸屬＝`{ step, by, credit, mine, hand, rel, ext, weapon, cls, how }`，記在單位上：`last` 最後打到它的、`foe` 最後打傷它的敵人（自己人打的跳過）、`doom` 讓它沒救的、`lit` 每一區是誰點著的、`press` 正在逼它的、`ram` 最後撞到它的那一下算誰的、`shot` 每一個打中過它的人最後那一下的距離與角度。
/** @typedef {import('./roster.js').Unit} Unit */
/** @typedef {import('./shots.js').Shot} Shot */
/** @typedef {{ step: number, by: number, credit: number, mine: boolean, hand: boolean, rel: Shot['rel'] | null, ext: Shot['ext'] | null, weapon: string, cls: string, how: string, target: number }} Blame */
/** 打人的那一邊：一枚彈，或不是彈的（誘爆、時間表） @typedef {{ by: number, side: string, credit: number, mine: boolean, hand: boolean, rel: Shot['rel'] | null, ext: Shot['ext'] | null, weapon: string, cls: string, target: number, near: number }} Source */

/** 被逼多久以內的還算（步） */
export const PRESS_STEPS = 600;
/** 燒起來以後才發生的 */
export const BURN = new Set(['cookoff-start', 'cookoff-cancel', 'chain', 'blast']);
/** 被什麼逼的 */
const PRESSED = /** @type {Record<string, string>} */ ({ torpedo: 'torpedo-in-water', bomb: 'bombed', missile: 'missile-inbound', rocket: 'under-fire', depth: 'depth-charged' });
/** 被打出來的死法；其他寫在 `body.cause` 的（擱淺、墜毀、失速…）都算它自己出事 */
const HURT = new Set(['fire', 'burn', 'cook-off', 'magazine', 'track', 'flood', 'capsize', 'break']);
/** 燒出來的：算最早點火的 */
const FIRE = new Set(['fire', 'burn', 'cook-off']);
/** 它自己出事，不是被打沉、燒沉的：行為模組寫了原因，又不是最後打到它的那一種 @param {Unit} u */
const slipped = u => { const how = u.body.cause; return !!how && !HURT.has(how) && how !== u.last?.how && how !== u.last?.cls; };
/** 沒有人打的，`by` 寫它自己，沒有功勞 @param {Unit} u @param {number} step @param {string} how @returns {Blame} */
const own = (u, step, how) => ({ step, by: u.id, credit: 0, mine: false, hand: false, rel: null, ext: null, weapon: '', cls: '', how, target: 0 });

/** 記一筆 @param {Source} s @param {number} step @param {string} how @returns {Blame} */
export const mark = (s, step, how) => ({ step, by: s.by, credit: s.credit, mine: s.mine, hand: s.hand, rel: s.rel && { ...s.rel }, ext: s.ext && { ...s.ext }, weapon: s.weapon, cls: s.cls, how, target: s.target });
/** 已經有的一筆當來源（誘爆波及別人：算點火的那一個的） @param {Blame} b @param {string} side @returns {Source} */
export const again = (b, side) => ({ by: b.by, side, credit: b.credit, mine: b.mine, hand: b.hand, rel: b.rel, ext: b.ext, weapon: b.weapon, cls: b.cls, target: 0, near: Infinity });

/** 記下這一下：誰打中過它、最後那一下多遠、什麼角度。「最後打傷它的敵人」只有這裡在記；沒有人功勞的（敵艦自己爆炸波及的）不算，也不蓋掉以前的 @param {Unit} u @param {Blame} b @param {boolean} foe 拿功勞的是不是它的敵人 */
export function wound(u, b, foe) { u.last = b; if (foe && b.credit) u.foe = b; if (b.rel && b.credit) u.shot[b.credit] = { rel: b.rel, ext: b.ext }; }
/** 還在逼它的；太久了就不算 @param {Unit} u @param {number} step */
const pressing = (u, step) => u.press && step - u.press.step <= PRESS_STEPS ? u.press : null;
/**
 * 同一方互撞算誰的：先給正在逼它們的（被撞的先看，再看撞它的），沒有才給最後打傷被撞那一艘的敵人；都沒有回 `null`，算撞的那一個。
 * 逼它的與打傷它的一定是敵人，也一定有人拿功勞（沒有的 `press()`、`wound()` 不會記）。同一步的撞擊要全部先問完，再扣傷害，才不會跟著單位的先後變。
 * @param {Unit} u 撞的 @param {Unit} to 被撞的 @param {number} step @param {(id: number) => string} sideOf @returns {Source | null}
 */
export function pushed(u, to, step, sideOf) {
  const p = pressing(to, step) ?? pressing(u, step) ?? to.foe; if (!p) return null;
  return { by: u.id, side: sideOf(p.credit), credit: p.credit, mine: p.mine, hand: p.hand, ...farOf(to, p.credit), weapon: p.weapon, cls: p.cls, target: to.id, near: Infinity };
}
/** 拿功勞的那一個自己打中過它，就留著他最後那一下的距離、高度、角度；只是逼它的是 `null` @param {Unit} u @param {number} credit @returns {{ rel: Shot['rel'] | null, ext: Shot['ext'] | null }} */
const farOf = (u, credit) => u.shot[credit] ?? { rel: null, ext: null };

/**
 * 分區變了算誰的：這一步剛打到的 → 時間表改的 → 正在燒，算點火的 → 最後打到它的 → 它自己
 * @param {Unit} u @param {number} step @param {string} [zone] @returns {Blame}
 */
export function zoneBlame(u, step, zone) {
  if (u.last?.step === step) return u.last; if (u.script === step) return own(u, step, 'timeline');
  return (zone && u.lit[zone]) || u.last || own(u, step, u.body.cause || 'self');
}
/**
 * 沒了、沒救了、沉法定了，算誰的：讓它沒救的那一個先，之後再補的不搶。
 * 撞沉的：撞上那一刻已經定了。寫 `ram` 的整筆照抄；寫 `collision` 的 `by` 是它自己，功勞照那一筆。
 * 自己出事的（擱淺、墜毀、失速、沒報過撞擊的 `collision`）：`by` 是它自己、原因是行為模組寫的那個，功勞先給正在逼它的，沒有才給最後打傷它的敵人；只有自己人打傷過，才算那個自己人的。
 * 其他：這一步剛打到的 → 燒死的算最早點火的 → 最後打到它的 → 正在逼它的 → 它自己
 * @param {Unit} u @param {number} step @returns {Blame}
 */
export function lifeBlame(u, step) {
  if (u.doom) return u.doom; const how = u.body.cause, p = pressing(u, step);
  if (u.script !== step && u.ram && how === 'ram') return u.ram; if (u.script !== step && u.ram && how === 'collision') return blamed(u, step, how, u.ram);
  if (u.script !== step && slipped(u)) return blamed(u, step, how, p ?? u.foe ?? u.last);
  if (u.last?.step === step) return u.last; if (u.script === step) return own(u, step, 'timeline');
  if (FIRE.has(how)) { let b = /** @type {Blame | null} */ (null); for (const z in u.lit) if (!b || u.lit[z].step < b.step) b = u.lit[z]; if (b) return { ...b, how }; }
  return u.last ?? blamed(u, step, how || (p ? 'pressed' : 'self'), p);
}
/** 自己出的事，功勞給 `p`（他打中過它的，連那一下的距離與角度）；沒有就不算任何人 @param {Unit} u @param {number} step @param {string} how @param {{ credit: number, mine: boolean, hand: boolean, weapon: string, cls: string } | null} p @returns {Blame} */
const blamed = (u, step, how, p) => ({ ...own(u, step, how), ...(p ? { credit: p.credit, mine: p.mine, hand: p.hand, weapon: p.weapon, cls: p.cls, ...farOf(u, p.credit) } : {}) });
/** 行為模組報的那幾種事算誰的 @param {Unit} u @param {number} step @param {string} kind @param {string} [zone] */
export const newsBlame = (u, step, kind, zone) => BURN.has(kind) ? zoneBlame(u, step, zone) : lifeBlame(u, step);
/** 事件的共同欄位 @param {Unit} u @param {Blame} b */
export const tagOf = (u, b) => ({ who: u.id, target: u.id, by: b.by, cause: b.how, ...(b.credit ? { credit: b.credit } : {}), ...(b.weapon ? { weapon: b.weapon } : {}), ...(b.hand ? { hand: /** @type {const} */ (true) } : {}) });

/** 記下正在逼它的；沒有人功勞的不算在逼。水裡的魚雷最急，後來的機槍不會蓋掉它 @param {Unit} u @param {Source} s @param {number} step */
export function press(u, s, step) {
  if (!s.credit) return;
  const p = u.press, on = p && step - p.step <= PRESS_STEPS; if (on && p.cls === 'torpedo' && s.cls !== 'torpedo') { p.helped ||= s.mine; return; }
  // `hdg`＝開始被逼的時候朝哪；`drawn`＝轉過來打玩家了；`helped`＝玩家也有份
  u.press = { step, by: s.by, credit: s.credit, mine: s.mine, hand: s.hand, weapon: s.weapon, cls: s.cls, hdg: on ? p.hdg : u.body.hdg, drawn: on ? p.drawn : false, helped: s.mine || (on && p.helped) };
}
/** 被逼的那幾種事件（轉向、丟彈、離場）的共同欄位 @param {Unit} u @param {number} step */
export function pressTag(u, step) { const p = u.press; return p && step - p.step <= PRESS_STEPS ? { by: p.by, credit: p.credit, cause: PRESSED[p.cls] ?? 'under-fire', ...(p.weapon ? { weapon: p.weapon } : {}), ...(p.hand ? { hand: /** @type {const} */ (true) } : {}) } : null; }
/** 魚雷照現在的方向走下去，幾秒後離它最近 @param {Shot} s @param {Unit} u */
export function passIn(s, u) { const b = u.body, x = b.pos[0] - s.pos[0], z = b.pos[2] - s.pos[2], vx = b.vel[0] - s.vel[0], vz = b.vel[2] - s.vel[2], v = vx * vx + vz * vz; return v ? -(x * vx + z * vz) / v : 0; }
/** 那時離它幾公尺；正在走遠的是無限遠 @param {Shot} s @param {Unit} u */
export function passBy(s, u) { const b = u.body, x = b.pos[0] - s.pos[0], z = b.pos[2] - s.pos[2], vx = b.vel[0] - s.vel[0], vz = b.vel[2] - s.vel[2], t = passIn(s, u); return t <= 0 ? Infinity : Math.max(0, Math.hypot(x + vx * t, z + vz * t) - b.box.hi[2] * 0.5); }
