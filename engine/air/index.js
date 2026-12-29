// 定翼機的行為模組：把機體、玩家的手、電腦駕駛、自動拉起接成核心要的那一種零件。用法看同資料夾的 README.md。
// 沒有內部狀態：一架一包純資料，由 `create` 配齊，存檔照抄。
import { clamp, STEP, turn } from '../core/geom.js';
import { autoThrottle, fly, look, move, open } from './body.js';
import * as hand from './assist/hand.js';
import { startStunt, whyStunt } from './assist/stunt.js';
import { drive, openPilot, plan } from './pilot.js';
import { floor, openPull, pullUp } from './pullup.js';
import RATES from '../core/rates.json' with { type: 'json' };
/** @typedef {import('../core/parts.js').Behavior} Behavior */
/** @typedef {ReturnType<typeof create>} State */

/** 有人坐著時，手感每一小步都重算（和力學同一個節奏）；剛坐下的第一秒核心在漸變，照核心給的，不重算 */
const FINE = STEP / RATES.sub, SETTLE = 1;
const quick = (/** @type {State} */ s) => s.fine && s.body.t - s.hand.since > SETTLE - FINE;
/** 機身離海面或地面這麼近就算撞上，公尺 */
const TOUCH = 1.5;
const NOSE = [0, 0, 0];
/** 掉下去時每秒滾幾弧度 */
const TUMBLE = 1.4;

/** 開場掛著的東西多重 @param {any} spec @param {any} d */
function load(spec, d) {
  const l = spec.loadouts?.[d.initial.loadout ?? 'default'], arms = d.tables?.weapons ?? {}, out = { kg: 0, cd: 0 };
  for (const x of Array.isArray(l) ? l : l?.stores ?? []) { const w = arms[x.store]; out.kg += (w?.massKg ?? 0) * x.count; }
  return out;
}
/** @param {Parameters<Behavior['create']>[0]} d */
function create(d) {
  const spec = d.spec, body = open({ spec, at: d.at, hdg: d.hdg, speed: d.speed, load: load(spec, d) });
  if (d.initial.gear !== undefined) body.gear = !!d.initial.gear; if (d.initial.flaps !== undefined) body.flaps = !!d.initial.flaps;
  body.power = d.initial.power !== 'off';
  return {
    body, pull: openPull(), hand: hand.openHand(spec), pilot: openPilot(d.hdg, d.at[1], d.speed), /** 電腦的急轉加成最多填多少 */ push: spec.ai?.push ?? 0,
    /** 有沒有人坐著 */ fine: false, /** 第幾步，沒人坐的隔幾步才看一次會不會撞地 */ n: 0, height: d.at[1], fuel: d.initial.fuel ?? 1,
    /** 挨多少算壞掉；分區等傷害接口接上再用 */ tough: Math.max(1, (spec.zones ?? []).reduce((/** @type {number} */ a, /** @type {any} */ z) => a + z.hp, 0) || 100), hull: 1, life: /** @type {'ok' | 'dying' | 'gone'} */ ('ok'), cause: '', zones: /** @type {any} */ ({ ...d.carried?.zones }),
  };
}

const AUTO = /** @type {const} */ ({ 'power.auto': 'hold', 'power.strafe': 'strafe' });
/** 開關：給了 `on`、`off` 就照給的，沒給就換一邊 @param {any} v @param {boolean} now */
const toggled = (v, now) => (v === 'on' ? true : v === 'off' ? false : !now);
/** 這一步剛按下的 @param {State} s @param {import('./body.js').Seen} e @param {readonly { a: string, v?: any, up?: true }[]} edges */
function press(s, e, edges) {
  const h = s.hand, b = s.body; let flat = false;
  for (const { a, v, up } of edges) {
    if (up) continue;
    if (a === 'power.up' || a === 'power.down') { if (typeof v === 'number') { b.thr = clamp(v, 0, 1); if (h.auto === 'strafe') b.brake = false; h.auto = ''; } }
    else if (a === 'power.auto' || a === 'power.strafe') { const k = AUTO[a], was = h.auto; h.auto = toggled(v, was === k) ? k : was === k ? '' : was; h.speed = h.auto === 'strafe' ? h.feel.strafe : e.V; if (was === 'strafe' && h.auto !== 'strafe') b.brake = false; }
    else if (a === 'brake.air') b.brake = toggled(v, b.brake);
    else if (a === 'special:stunt' || (a === 'special' && v === 'stunt')) startStunt(b, h, e, s.height, FINE);
    else if (a === 'auto:level' || (a === 'auto' && v === 'level')) flat = true;
  }
  return flat;
}
/** 掃射速度、自動油門：每一步算一次油門 @param {State} s @param {import('./body.js').Seen} e @param {import('./body.js').Move} m @param {number} dt */
function throttle(s, e, m, dt) {
  const h = s.hand, b = s.body; m.throttle = h.auto ? autoThrottle(b, e, h.speed, dt) : b.thr;
  if (h.auto === 'strafe') { const slow = h.speed - e.V; b.brake = slow < -12 ? true : slow > -3 ? false : b.brake; } m.brake = b.brake;
}
/** 玩家這一步的操縱量：先處理剛按下的，再算這一小步 @param {State} s @param {any} x @param {readonly string[]} assists @param {number} dt */
export function byHand(s, x, assists, dt) {
  const h = s.hand, v = x.held.steer, e = look(s.body); h.flat = press(s, e, x.edges) || (x.auto === 'level' && !h.stunt); /* 改平一直開著，特技做到一半不打斷 */ h.real = x.feel === 'real'; h.pullup = assists.includes('pullup.auto');
  h.as = v && typeof v === 'object' ? v.as : ''; h.toX = h.as ? v.x / 127 : 0; h.toY = h.as ? v.y / 127 : 0; if (v?.dir) for (let i = 0; i < 3; i++) h.toDir[i] = v.dir[i];
  return again(s, dt);
}
/** 手沒變，照現在的樣子再算一次 @param {State} s @param {number} dt */
function again(s, dt) {
  const h = s.hand, e = look(s.body), m = hand.fly(s.body, h, e, h.as ? { as: h.as, x: h.toX, y: h.toY, dir: h.toDir } : null, h.real ? 'real' : 'arcade', h.flat, dt); h.flat = false;
  m.pullup &&= h.pullup; throttle(s, e, m, dt); return m;
}
/** 自動拉起 @param {State} s @param {import('./body.js').Move} m @param {any} world @param {number} dt */
export function safe(s, m, world, dt) {
  const was = s.pull.on, h = s.hand, out = pullUp(s.body, s.pull, look(s.body), m, world, s.fine && h.on && h.y > 0.3, dt);
  if (s.pull.on && !was) { h.stunt = ''; if (h.want === 'hold') h.want = 'level'; } return out;
}
/** 掉下去 @param {State} s @param {number} dt */
function fall(s, dt) { s.body.power = false; fly(s.body, move({ mode: 'direct', roll: TUMBLE / s.body.k.rollRate, pitch: -0.4, throttle: 0 }), dt); }

/** @type {Behavior} */
export const fixedWing = {
  actions: ['steer', 'power.up', 'power.down', 'power.auto', 'power.strafe', 'brake.air', 'special:stunt', 'auto:level'],
  create,
  think(s, q, intel, world) {
    const b = s.body, e = look(b), h = s.hand; s.height = b.pos[1] - floor(world, b.pos[0], b.pos[2]); h.nearAt = -1; let best = 0.45;
    if (s.fine) for (const c of intel) { if (c.iff !== 'enemy' || c.bearingOnly || c.pos[1] < 30) continue; const x = c.pos[0] - b.pos[0], y = c.pos[1] - b.pos[1], z = c.pos[2] - b.pos[2], off = Math.acos(clamp((x * e.fwd[0] + y * e.fwd[1] + z * e.fwd[2]) / (Math.hypot(x, y, z) || 1), -1, 1)); if (off < best) { best = off; h.nearAt = b.t; for (let i = 0; i < 3; i++) { h.near[i] = c.pos[i]; h.nearVel[i] = c.vel?.[i] ?? 0; } } }
    return plan(b, s.pilot, e, q, world);
  },
  control(s, p) { return { move: drive(s.body, look(s.body), p, s.push, STEP), aim: [], fire: [] }; },
  fromActions(s, x, assists) { const m = byHand(s, x, assists, quick(s) ? FINE : STEP); m.again = quick(s); return { move: m, aim: [], fire: [] }; },
  guard(s, c, world) { s.n++; if (s.life !== 'ok' || (!s.fine && !s.pull.on && s.n % 6)) return c; const m = safe(s, c.move, world, c.move.again ? FINE : STEP); m.again = c.move.again; return m === c.move ? c : { ...c, move: m }; },
  step(s, c, world, sub, subs) {
    if (s.life === 'gone') return; const dt = STEP / subs, b = s.body; if (s.life === 'dying') fall(s, dt); else fly(b, sub && c.move.again ? safe(s, again(s, dt), world, dt) : c.move, dt);
    if (b.pos[1] >= floor(world, b.pos[0], b.pos[2]) + TOUCH) return;
    s.life = 'gone'; s.hull = 0; s.cause ||= 'crash'; b.vel.fill(0); b.w.fill(0);
  },
  // 暫時的：不分部位，挨夠了就掉下去。分區、著火、斷翼等傷害接口進主線再接
  hurt(s, d) {
    if (s.life !== 'ok' || !(d.power > 0)) return { result: 'no-pen', killed: false, cause: d.cause, zones: [] };
    s.hull = Math.max(0, s.hull - d.power / s.tough); if (s.hull <= 0) { s.life = 'dying'; s.cause = 'shot-down'; } return { result: 'burst', killed: s.life === 'dying', cause: d.cause, zones: [] };
  },
  pose(s, o) {
    const b = s.body, gone = s.life === 'gone'; for (let i = 0; i < 3; i++) { o.pos[i] = b.pos[i]; o.vel[i] = b.vel[i]; } for (let i = 0; i < 4; i++) o.rot[i] = b.rot[i];
    o.speed = Math.hypot(b.vel[0], b.vel[1], b.vel[2]); if (!gone) { turn(b.rot, 0, 0, -1, NOSE); o.hdg = Math.atan2(NOSE[0], -NOSE[2]); } o.life = s.life; o.hull = s.hull; o.fuel = s.fuel; o.power = b.power; o.zones = s.zones; if (s.cause) o.cause = s.cause;
    const a = o.aux; a.throttle = b.thr; a.thrust = b.eng + (1 - b.eng) * b.burn; a.g = b.g; a.mach = b.mach; a.alpha = b.alpha; a.brake = +b.brake; a.gear = +b.gear; a.flaps = +b.flaps; a.pullup = +s.pull.on;
  },
  toFine(s) { s.fine = true; Object.assign(s.hand, { since: s.body.t, want: 'level', on: false, x: 0, y: 0, pitch: 0, tiltX: 0, tiltY: 0, neg: 0, auto: '', stunt: '' }); },
  toCoarse(s) { s.fine = false; s.hand.on = false; s.hand.auto = ''; s.hand.stunt = ''; s.pilot.kind = ''; },
  set(s, what, v) { if (what === 'power') s.body.power = v === 'on'; },
  keys(s, a, out) {
    out.why = ''; const h = s.hand, say = (/** @type {boolean} */ on) => { out.on = on; out.next = on ? 'off' : 'on'; };
    if (a === 'power.auto') say(h.auto === 'hold'); else if (a === 'power.strafe') say(h.auto === 'strafe'); else if (a === 'brake.air') say(s.body.brake); else if (a === 'special:stunt') out.why = whyStunt(s.body, h, look(s.body), s.height);
  },
};
