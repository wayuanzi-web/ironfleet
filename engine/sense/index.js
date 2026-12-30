// 感測：誰看到誰，記成「這一方的共同情報」。敵我、雙方、每一種感測器同一套算法，差別只在兵器表的 `sensors` 與 `signature`。
// 沒有自己的狀態：每一方看到哪了記在核心保管的 `intel.tracks`，所以存檔、重播不用另外處理。
import { bright, factor, inArc, topOf, wetOf } from './look.js';
import { threatOf } from './threat.js';
/** @typedef {import('../core/roster.js').Unit} Unit */
/** @typedef {import('../core/shots.js').Shot} Shot */
/** @typedef {'eye' | 'radar' | 'sonar'} Kind */
/**
 * 兵器表的一筆〔感測〕，角度已經換成弧度、順時針為正
 * @typedef {{ kind: Kind, mode?: 'passive' | 'active', rangeM: number, arc?: number, blind?: readonly (readonly [number, number])[], updateSec?: number, errM?: number, errRad?: number, minAltM?: number, selfNoiseKn?: number, power?: boolean, nightFactor?: number }} Sensor
 */
/**
 * 一方對一個東西看到哪了。`got`＝看出來幾成（滿 1 就發現）；`at`＝第幾步報上來，還沒是 −1；`q`＝這一輪三種感測器各看得多清楚（看得到的距離 ÷ 距離，大於 1 才算看到）；
 * `best`＝這一輪看得最清楚的是誰、用第幾個感測器；`seen`＝上一次看到是第幾步；`e`＝慢慢變的誤差（沿視線、橫的），−1 到 1；`sure`＝認清楚過，忘到一半也不會改口；`fresh`＝上一次更新位置是第幾步
 * @typedef {{ got: number, at: number, eye: number, radar: number, sonar: number, best: number, sensor: number, react: number, seen: number, fresh: number, e: [number, number], level: number, sure: boolean, faded: number, contact: number }} Track
 */
/** @typedef {Parameters<import('../core/parts.js').Sense['step']>[0]} Look */

/** 每一個看的人隔幾步看一次；一輪這麼多步，每步只輪到十五分之一的人 */
export const ROUND = 15;
const SEC = 60, TURN = ROUND / SEC;
/** 看得到的時候每秒加 `(q − 1) × 2`，看不到每秒退 0.5 */
const GAIN = 2, LOSE = 0.5;
/** 多久沒再看到就刪掉（秒）：照最後一次是哪一種感測器看到的，取最久的 */
export const KEEP = { eye: 10, radar: 20, sonar: 60 };
/** 肉眼要近到看得到距離的幾成，才認得出種類、認得出是誰 */
export const KNOW = { type: 0.6, who: 0.3 };
/** 肉眼估的誤差：距離差 5%，左右差 0.5% */
const EYE = { along: 0.05, across: 0.005 };
/** 警戒低的反應慢幾倍 */
export const SLOW = /** @type {Record<string, number>} */ ({ unaware: 3, suspicious: 1.5, alert: 1 });
/** 誤差每次最多變多少；沒再看到時每秒多大（最後速度的幾成） */
const DRIFT = 0.4, GROW = 0.05;
/** 最多差幾公尺。只從估出來的距離算，不從真的算，不然看 `errM` 就推得回真的多遠 @param {number} r 估出來的距離 @param {number} part 距離差幾成 @param {number} along 固定差幾公尺 @param {number} wide 左右差幾弧度 */
const wrong = (r, part, along, wide) => { const far = part ? r / Math.max(0.2, 1 - part) : r + along; return Math.hypot(part ? far * part : along, far * wide); };
const LEVELS = /** @type {const} */ (['unknown', 'suspect', 'confirmed']), KINDS = /** @type {const} */ (['eye', 'radar', 'sonar']);

/** @returns {Track} */
const track = () => ({ got: 0, at: -1, eye: 0, radar: 0, sonar: 0, best: 0, sensor: -1, react: 1, seen: -1, fresh: -1e9, e: [0, 0], level: 0, sure: false, faded: 0, contact: 0 });
/** 在場、看得到東西的 @param {Unit} u */
const here = u => u.entered && u.left === null && u.presence !== 'decor' && u.body.life !== 'gone';

/** 組出感測這個零件，交給核心的 `parts.sense` @returns {import('../core/parts.js').Sense} */
export function makeSense() {
  /** 這一個人看這一輪輪到他的 @param {Look} x @param {Unit} v */
  function look(x, v) {
    const list = /** @type {readonly Sensor[]} */ (x.spec[v.unit].sensors ?? []), T = x.intel.tracks; if (!list.length || v.body.life === 'dying') return;
    const slow = SLOW[x.alertOf(v)] ?? 1;
    for (const u of x.units) { if (u === v || !here(u) || known(x, u.side)) continue; watch(x, v, list, slow, T, u.id, u, null); }
    // 水裡的魚雷、天上的飛彈也看得到：兵器表 `fuzeSpec.signature` 有寫才算
    for (const s of x.shots) { if (!s.on || s.side === x.side || known(x, s.side)) continue; const sig = x.spec['#' + s.weapon]?.fuzeSpec?.signature; if (sig) watch(x, v, list, slow, T, -s.id, null, s, sig); }
  }
  /** 一對：先用距離篩掉，這一輪已經有人看得更清楚的也不用再看，最後才算視線 @param {Look} x @param {Unit} v @param {readonly Sensor[]} list @param {number} slow @param {Record<number, Track>} T @param {number} key 單位是正的，彈是負的 @param {Unit | null} u @param {Shot | null} s @param {any} [sig] */
  function watch(x, v, list, slow, T, key, u, s, sig) {
    const a = v.body.pos, b = u ? u.body.pos : /** @type {Shot} */ (s).pos, dx = b[0] - a[0], dz = b[2] - a[2], ay = a[1] + topOf(v), by = b[1] + (u ? topOf(u) : 0), d = Math.max(1, Math.sqrt(dx * dx + dz * dz + (by - ay) * (by - ay)));
    let t = T[key];
    for (let i = 0; i < list.length; i++) {
      const k = list[i], far = k.rangeM * factor(x, k, v, u, s, sig); if (far <= d || (t && far / d <= t[k.kind]) || !inArc(k, v.body.hdg, dx, dz)) continue;
      let q = far / d; if (k.kind === 'eye') { q *= bright(x.world, b[0], by, b[2], k, u, x.spec); if (q <= 1 || (t && q <= t.eye)) continue; }
      A[0] = a[0]; A[1] = ay; A[2] = a[2]; B[0] = b[0]; B[1] = by; B[2] = b[2]; if (k.kind === 'sonar') { A[1] = Math.min(ay, wetOf(v)); B[1] = u ? Math.min(by, wetOf(u)) : by; }
      q *= x.world.sight(A, B, k.kind === 'sonar' ? 'sound' : k.kind); if (q <= 1) continue;
      t ??= T[key] = track(); if (q <= t[k.kind]) continue; const top = Math.max(t.eye, t.radar, t.sonar); t[k.kind] = q; t.react = Math.min(t.react > 0 && top > 1 ? t.react : Infinity, slow);
      // 位置照最準的那一種：肉眼、雷達、聲納
      const was = t.sensor < 0 ? 9 : KINDS.indexOf(kindOf(x, t)); if (KINDS.indexOf(k.kind) <= was) { t.best = v.id; t.sensor = i; }
    }
  }
  /** 一輪看完：看出來幾成、報上來、更新、過期 @param {Look} x */
  function settle(x) {
    const T = x.intel.tracks, n = x.step;
    for (const key of inOrder(x)) {
      const t = T[key], id = key; if (id > 0 && known(x, x.unit(id).side)) continue; const u = id > 0 ? x.unit(id) : null, s = id < 0 ? x.shots.find(k => k.id === -id && k.on) ?? null : null, q = Math.max(t.eye, t.radar, t.sonar);
      const on = q > 1 && (u ? here(u) : !!s);
      if (on) { t.got = Math.min(1, t.got + (q - 1) * TURN * GAIN); if (t.got >= 1 && t.at < 0) t.at = n + Math.round((s ? 0 : x.skill.reactSec) * t.react * SEC); } else { t.got = Math.max(0, t.got - LOSE * TURN); if (!t.contact) t.at = -1; }
      let c = t.contact ? x.intel.list.find(k => k.id === t.contact) ?? null : null;
      if (on && !c && t.at >= 0 && n >= t.at) { c = { id: x.intel.next++, type: '', level: 'unknown', iff: 'unknown', pos: [0, 0, 0], vel: [0, 0, 0], errM: 0, ageSec: 0, bearingOnly: false, by: [], count: 1, step: n }; t.contact = c.id; t.level = 0; t.fresh = -1e9; x.intel.list.push(c); x.intel.who[c.id] = { uid: u?.id ?? 0, shot: s?.id ?? 0, eye: false, told: '' }; }
      if (c) { if (on) { t.seen = n; t.faded = 0; refresh(x, t, c, u, s); } else if (!fade(x, t, c, !u && !s, !!u && !here(u))) c = null; if (c) x.intel.who[c.id].eye = on && t.eye > 1; }
      if (!c && t.got <= 0 && !on) delete T[key]; else { t.eye = t.radar = t.sonar = 0; t.sensor = -1; t.react = 0; }
    }
  }
  /** 看到了：認到哪一級、估在哪裡 @param {Look} x @param {Track} t @param {any} c @param {Unit | null} u @param {Shot | null} s */
  function refresh(x, t, c, u, s) {
    const v = /** @type {Unit} */ (x.unit(t.best)), k = /** @type {Sensor} */ (x.spec[v.unit].sensors[t.sensor]), kinds = KINDS.filter(i => t[i] > 1);
    const level = s ? 2 : t.eye >= 1 / KNOW.who ? 2 : t.eye >= 1 / KNOW.type || kinds.length > 1 ? 1 : 0; t.level = Math.max(t.level, level); c.by = kinds; name(x, t, c, u, s);
    if (x.step - t.fresh < (k.updateSec ?? 0) * SEC) return; t.fresh = x.step; c.step = x.step; c.ageSec = 0;
    for (const i of /** @type {const} */ ([0, 1])) t.e[i] = Math.max(-1, Math.min(1, t.e[i] + (x.dice() - 0.5) * DRIFT));
    const p = u ? u.body.pos : /** @type {Shot} */ (s).pos, vel = u ? u.body.vel : /** @type {Shot} */ (s).vel, a = v.body.pos, dx = p[0] - a[0], dz = p[2] - a[2], d = Math.hypot(dx, dz) || 1, blind = k.kind === 'sonar' && k.mode !== 'active', err = x.skill.intelErr;
    // 被動聲納只有方位：距離一律猜在聽得到的一半，不會洩漏真的多遠
    const guess = blind ? k.rangeM / 2 : d, rough = k.kind === 'eye' && k.errM === undefined, wide = (k.errRad ?? (k.kind === 'eye' ? EYE.across : 0)) * err, along = blind ? 0 : rough ? d * EYE.along * err : (k.errM ?? 0) * err, across = guess * wide, r = guess + t.e[0] * along, w = t.e[1] * across;
    c.pos = [a[0] + (dx * r - dz * w) / d, blind ? 0 : p[1], a[2] + (dz * r + dx * w) / d]; c.vel = blind ? [0, 0, 0] : [...vel]; c.errM = blind ? k.rangeM / 2 : wrong(r, rough ? EYE.along * err : 0, along, wide); c.bearingOnly = blind;
    const th = threatOf(x, c, s); if (th) c.threat = th; else delete c.threat;
  }
  /** 這一方以為它是什麼、是哪一邊：只看認到哪一級，沒認清楚以前不會照真的填 @param {Look} x @param {Track} t @param {any} c @param {Unit | null} u @param {Shot | null} s */
  function name(x, t, c, u, s) {
    c.level = LEVELS[t.level]; if (s) { c.type = s.cls; c.iff = IFF[x.hostile(x.side, s.side)]; return; } if (!u) return;
    if (t.level === 2) t.sure = true; else if (t.sure) return;                     // 認清楚過的不改口
    if (t.level === 0) { c.type = c.by.includes('eye') || c.type ? u.cls : ''; c.iff = 'unknown'; return; }
    const looks = t.level === 2 ? u.unit : x.spec[u.unit].mistakenFor ?? u.unit; c.type = looks;
    c.iff = t.level === 2 ? IFF[x.hostile(x.side, u.side)] : guessed(x, looks);
  }
  /** 沒再看到：照最後的速度往前推，越來越不準；過一半降一級，到了就刪掉。剛剛還看著它炸了、沉下去、回到船上的，當場就刪 @param {Look} x @param {Track} t @param {any} c @param {boolean} burst @param {boolean} sunk @returns {boolean} 還留著嗎 */
  function fade(x, t, c, burst, sunk) {
    const age = (x.step - t.seen) / SEC; c.step = x.step; let keep = 0; for (const k of c.by) keep = Math.max(keep, KEEP[/** @type {Kind} */ (k)]); c.ageSec = age;
    if (age > keep || ((burst || sunk) && age <= 1)) { x.intel.list.splice(x.intel.list.indexOf(c), 1); t.contact = 0; t.at = -1; t.level = 0; t.sure = false; t.got = 0; return false; }
    for (let i = 0; i < 3; i++) c.pos[i] += c.vel[i] * TURN; c.errM += GROW * Math.hypot(c.vel[0], c.vel[1], c.vel[2]) * TURN; if (c.threat) c.threat = { ...c.threat, etaSec: Math.max(0, c.threat.etaSec - TURN) };
    if (!t.faded && age > keep / 2) { t.faded = 1; if (x.intel.who[c.id].uid && t.level > 0) { x.intel.who[c.id].was = t.sure || c.type; t.level--; c.level = LEVELS[t.level]; if (!t.level) { t.sure = false; c.iff = 'unknown'; c.type = ''; } } }
    return true;
  }
  /** 自己這一方（與盟友）不用看就知道 @param {Look} x */
  function ours(x) {
    if (x.friendlyId !== 'always') return; const I = x.intel;
    for (const u of x.units) {
      if (!known(x, u.side)) continue; const key = u.id; let t = I.tracks[key], c = t?.contact ? I.list.find(k => k.id === t.contact) : null;
      if (!here(u)) { if (c) I.list.splice(I.list.indexOf(c), 1); delete I.tracks[key]; continue; }
      if (!t) t = I.tracks[key] = track(); if (!c) { c = { id: I.next++, type: u.unit, level: 'confirmed', iff: 'friend', pos: [0, 0, 0], vel: [0, 0, 0], errM: 0, ageSec: 0, bearingOnly: false, by: ['eye'], count: 1, step: 0 }; t.contact = c.id; I.list.push(c); I.who[c.id] = { uid: u.id, shot: 0, eye: true, told: '' }; }
      for (let i = 0; i < 3; i++) { c.pos[i] = u.body.pos[i]; c.vel[i] = u.body.vel[i]; } c.step = x.step;
    }
  }
  return {
    step(x) {
      const n = x.step; for (const v of x.units) if (v.side === x.side && (n + v.index) % ROUND === 0 && here(v)) look(x, v);
      if ((n + x.index) % ROUND === 0) { ours(x); settle(x); }
    },
  };
}
const A = /** @type {[number, number, number]} */ ([0, 0, 0]), B = /** @type {[number, number, number]} */ ([0, 0, 0]), IFF = /** @type {const} */ ({ ally: 'friend', enemy: 'enemy', neutral: 'neutral' });
/** @param {Look} x @param {Track} t @returns {Kind} */
const kindOf = (x, t) => x.spec[/** @type {Unit} */ (x.unit(t.best)).unit].sensors[t.sensor].kind;
/** 先後只看情報裡的先後與在哪裡，不看單位編號：不然新光點的編號、誤差會洩漏誰是誰 @param {Look} x @returns {number[]} */
function inOrder(x) {
  const T = x.intel.tracks, at = /** @type {Map<number, number>} */ (new Map(x.intel.list.map((c, i) => [c.id, i]))), pos = (/** @type {number} */ k) => (k > 0 ? x.unit(k).body.pos : x.shots.find(s => s.id === -k)?.pos ?? A), l = Object.keys(T).map(Number);
  return l.sort((a, b) => { const i = at.get(T[a].contact) ?? Infinity, j = at.get(T[b].contact) ?? Infinity; if (i !== j) return i < j ? -1 : 1; const p = pos(a), q = pos(b); return p[0] - q[0] || p[2] - q[2] || p[1] - q[1] || a - b; });
}
/** 不用感測就知道的那幾方 @param {Look} x @param {string} side */
const known = (x, side) => x.friendlyId === 'always' && x.hostile(x.side, side) === 'ally';
/** 只看種類猜哪一邊：這一場用這種兵器的都是同一邊，就當它是那一邊；兩邊都有的說不出來。還沒進場的也數，等於開打前的簡報，答案一場裡不會變 @param {Look} x @param {string} looks */
function guessed(x, looks) {
  let out = ''; for (const u of x.units) if (u.unit === looks) { const i = IFF[x.hostile(x.side, u.side)]; if (out && out !== i) return 'unknown'; out = i; } return out || 'unknown';
}
