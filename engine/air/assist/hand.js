// 玩家的手 → 操縱量。只在有人坐著時作用；電腦駕駛不走這裡。上下一律「抬頭為正」，左右一律「往右為正」。
import { clamp, wrap } from '../../core/geom.js';
import { canPull, G0, holdG, lerpTo, move } from '../body.js';
import { stunt } from './stunt.js';
/** @typedef {import('../body.js').Body} Body */ /** @typedef {import('../body.js').Seen} Seen */ /** @typedef {import('../body.js').Move} Move */
/** @typedef {ReturnType<typeof openHand>} Hand 手感要記住的事 */
/** 這一步手在哪；沒碰是 null @typedef {{ as: string, x: number, y: number, dir?: readonly number[] } | null} Stick */
const D = Math.PI / 180;
/** 兵器表 `assist` 沒寫的用這些〔預設值〕。角度是度 */
const USUAL = { turnG: 7.3, turnCurve: 2.3, bankDeg: 81.933, rollDeg: 45, rollPushDeg: 55, track: 0.85, realBankDeg: 75.057, realRollDeg: 55, realRollPushDeg: 65, stickRollDeg: 148.97, strafeSpeed: 180 };

/** 兩種轉向手感。`g` 是 0＝推多少就壓多少坡度、只拉到維持高度；不是 0＝推多少就要多少 G @param {any} spec */
export function feels(spec) {
  const a = { ...USUAL, ...spec.assist };
  return { arcade: { g: a.turnG, curve: a.turnCurve, bank: a.bankDeg * D, roll: a.rollDeg * D, rollPush: a.rollPushDeg * D, track: a.track, push: 1 }, real: { g: 0, curve: 1, bank: a.realBankDeg * D, roll: a.realRollDeg * D, rollPush: a.realRollPushDeg * D, track: 0, push: 0 }, stickRoll: a.stickRollDeg * D, strafe: a.strafeSpeed };
}
/** @param {any} spec */
export const openHand = spec => ({
  feel: feels(spec), /** 手上的東西，每一步核心給：搖桿是哪一種（沒碰是空的）、推到哪、有沒有按改平、哪一種手感、准不准自動拉起 */ as: '', toX: 0, toY: 0, toDir: [0, 0, -1], flat: false, real: false, pullup: true, /** 什麼時候坐下的 */ since: -1,
  /** 沒碰搖桿時做什麼：改平、保持坡度、飛向指向圈 */ want: /** @type {'level' | 'hold' | 'aim'} */ ('level'), bank: 0, aim: [0, 0, -1], /** 現在的推桿量 */ on: false, x: 0, y: 0,
  /** 直接搖桿的俯仰、體感，都慢慢跟上 */ pitch: 0, tiltX: 0, tiltY: 0, /** 連續推負 G 幾秒 */ neg: 0,
  /** 自動油門：''、'hold'、'strafe' */ auto: /** @type {'' | 'hold' | 'strafe'} */ (''), speed: 0,
  /** 特技：''、'roll'、'split' */ stunt: /** @type {'' | 'roll' | 'split'} */ (''), dir: 1, phase: 0, from: 0, ready: 0,
  /** 前面附近的敵機（情報裡的），沒有是 -1 */ nearAt: -1, near: [0, 0, 0], nearVel: [0, 0, 0],
});

const toward = [0, 0, 0], side = [0, 0, 0], lift = [0, 0, 0];
const dot = (/** @type {ArrayLike<number>} */ a, /** @type {ArrayLike<number>} */ b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 跟著附近的敵機：推桿那一側、機頭 26 度內有敵機，就把坡度往它帶一點；放開搖桿就沒有 @param {Body} s @param {Hand} h @param {Seen} e @param {number} bank @param {number} ax @param {number} sign @param {any} f */
function track(s, h, e, bank, ax, sign, f) {
  if (!f.track || ax < 0.06 || s.gear || h.nearAt < 0 || s.t - h.nearAt > 0.5) return bank; const ago = s.t - h.nearAt;
  let l = 0; for (let i = 0; i < 3; i++) { toward[i] = h.near[i] + h.nearVel[i] * ago - s.pos[i]; l += toward[i] ** 2; } l = Math.sqrt(l) || 1; const off = Math.acos(clamp(dot(toward, e.fwd) / l, -1, 1)); if (off > 0.45) return bank;
  l = 0; for (let i = 0; i < 3; i++) { toward[i] += h.nearVel[i] * 0.6; l += toward[i] ** 2; } l = Math.sqrt(l) || 1; for (let i = 0; i < 3; i++) toward[i] /= l;
  const c = clamp(dot(toward, e.dir), -1, 1); for (let i = 0; i < 3; i++) side[i] = toward[i] - e.dir[i] * c; l = Math.hypot(side[0], side[1], side[2]); if (l < 1e-3) return bank; for (let i = 0; i < 3; i++) side[i] /= l;
  if (dot(side, e.right) * sign < -0.2) return bank;                             // 在另一邊：照玩家的意思
  upright(e, lift); const pull = Math.min(0.9 * Math.acos(c) * e.V, s.k.maxG * G0), up = pull * dot(side, lift) + G0 * Math.cos(e.gamma), out = pull * (side[0] * -e.dir[2] + side[2] * e.dir[0]) / (Math.hypot(e.dir[0], e.dir[2]) || 1);
  return bank + (clamp(Math.atan2(out, up), -f.bank, f.bank) - bank) * f.track * clamp(1 - off / 0.45, 0, 1) * lerpTo(0.06, 0.2, ax);
}
/** 垂直於航跡、最接近正上方的方向 @param {Seen} e @param {number[]} out */
function upright(e, out) { const d = e.dir; out[0] = -d[0] * d[1]; out[1] = 1 - d[1] * d[1]; out[2] = -d[2] * d[1]; const l = Math.hypot(out[0], out[1], out[2]); if (l < 1e-3) { for (let i = 0; i < 3; i++) out[i] = e.up[i]; return; } for (let i = 0; i < 3; i++) out[i] /= l; }

/** 簡易搖桿與體感：左右＝坡度、上下＝航跡往上往下。`gain`＝上下推到底每秒轉幾弧度 @param {Body} s @param {Hand} h @param {Seen} e @param {number} x @param {number} y @param {number} gain @param {any} f @param {number} dt @returns {Move} */
function push(s, h, e, x, y, gain, f, dt) {
  const { V, bank, gamma } = e, ax = Math.abs(x), down = -y, arcade = f.g > 0, top = arcade ? f.bank : down < -0.7 ? 1.4 : f.bank, can = canPull(s, e), can85 = can * 0.85;
  let most = Math.min(top, arcade ? Math.acos(1 / Math.max(1.05, can)) : can85 > 1.05 ? Math.acos(1 / can85) : 0.3);
  const dive = down - 0.8 * ax; if (dive > 0.08) most = Math.min(most, top - (top - 0.52) * lerpTo(0.08, 0.35, dive));   // 往下推：先把坡度收小再俯衝，不會從側面翻出去
  let to = Math.sign(x) * Math.min(most, arcade ? Math.max(top * 0.75 * Math.pow(ax, 0.6) * Math.min(1, ax / 0.25), Math.acos(1 / (1 + (f.g - 1) * Math.pow(ax, f.curve)))) : top * Math.pow(ax, 0.6));
  if (arcade && down < 0.08) to = clamp(track(s, h, e, to, ax, Math.sign(x), f), -most, most);
  // 航跡角上限：爬升約 65 度（慢的時候更小，不會拉到失速），俯衝約 65 度；超過就慢慢帶回來
  let rate = y * gain; const hi = 0.35 + 0.78 * lerpTo(85, 170, V), lo = -1.13;
  if (rate > 0) rate *= clamp((hi - gamma) / 0.3, 0, 1); if (gamma > hi) rate = Math.min(rate, (hi - gamma) * 0.7); if (rate < 0) rate *= clamp((gamma - lo) / 0.3, 0, 1); if (gamma < lo) rate = Math.max(rate, (lo - gamma) * 0.7);
  // 推得越多，准的負 G 越大；連推 3 秒後慢慢收回。坡度大時不推負 G
  const k = lerpTo(0.45, 0.95, down); h.neg = k > 0.5 && s.g < -1.3 ? h.neg + dt : Math.max(0, h.neg - dt * 2);
  const least = -1 - 2 * k * (1 - 0.5 * lerpTo(3, 4.5, h.neg)), n = holdG(e, rate - s.gdot * 0.15 + (Math.abs(y) < 0.05 ? -s.gdot * 0.2 : 0));
  return move({ bank: to, n: Math.max(n, least + (0.4 - least) * lerpTo(0.55, 0.8, Math.abs(bank))), rollRate: f.roll + f.rollPush * Math.max(ax, Math.abs(y) * 0.5), rollFirst: true, nMin: Math.min(-1.5, least), push: x * f.push });
}
/** 放開：平順改平 @param {Body} s @param {Seen} e */
export const level = (s, e) => move({ bank: 0, n: Math.max(-0.5 + 0.9 * lerpTo(0.55, 0.8, Math.abs(e.bank)), holdG(e, clamp(-e.gamma * 0.6, -0.14, 0.14) - s.gdot * 0.3)), rollRate: 0.96, rollFirst: true });

const side2 = [0, 0, 0], need = [0, 0, 0];
/** 指向圈：算出要多少轉彎的加速度，加上抵銷重力的升力，換成坡度與 G @param {Body} s @param {Hand} h @param {Seen} e */
function circle(s, h, e) {
  const v = e.dir, a = h.aim, c = clamp(dot(v, a), -1, 1), off = Math.acos(c); let l = 0; for (let i = 0; i < 3; i++) { side2[i] = a[i] - v[i] * c; l += side2[i] ** 2; } l = Math.sqrt(l); for (let i = 0; i < 3; i++) side2[i] = l > 1e-6 ? side2[i] / l : 0;
  const yaw = wrap(Math.atan2(a[0], -a[2]) - Math.atan2(v[0], -v[2]));
  if (off > 1.1 && Math.abs(yaw) > 0.9) { const sd = Math.sign(v[0] * a[2] - v[2] * a[0]) || 1, hl = Math.hypot(v[0], v[2]) || 1; side2[0] = -v[2] * sd / hl; side2[2] = v[0] * sd / hl; side2[1] = clamp((a[1] - v[1]) * 0.6, -0.5, 0.5); l = Math.hypot(side2[0], side2[1], side2[2]); for (let i = 0; i < 3; i++) side2[i] /= l; }
  const pull = Math.min(0.75 * off * Math.max(60, e.V), s.k.maxG * G0); for (let i = 0; i < 3; i++) need[i] = side2[i] * pull - v[i] * G0 * v[1]; need[1] += G0;
  upright(e, lift); const all = Math.hypot(need[0], need[1], need[2]), nReq = all / G0, up = dot(need, lift);
  const rx = v[1] * lift[2] - v[2] * lift[1], ry = v[2] * lift[0] - v[0] * lift[2], rz = v[0] * lift[1] - v[1] * lift[0]; let bank = Math.atan2(need[0] * rx + need[1] * ry + need[2] * rz, up), n = nReq;
  // 目標在下方很多：翻過去拉，不長時間推負 G；小修正不壓大坡度
  const below = a[1] < v[1] - 0.5 && off > 0.5, steep = Math.asin(clamp(a[1], -1, 1)) - Math.asin(clamp(v[1], -1, 1)) < -0.8 && off > 0.8, most = steep ? Math.PI : below ? 2.36 : 1.36, soft = off < 0.8 && Math.abs(v[1]) < 0.26 ? Math.min(1.36, 0.6 + 2 * off) : 9;
  if (Math.abs(bank) > soft && Math.abs(bank) <= most) { bank = Math.sign(bank) * soft; n = clamp(up / G0 / Math.max(0.2, Math.cos(soft)), -1.5, nReq); }
  if (Math.abs(bank) > most) { const other = wrap(bank + Math.PI); if (Math.abs(other) <= most && up < -0.85 * all) { bank = other; n = -Math.min(nReq, 1.5); } else bank = Math.sign(bank) * most; }
  return move({ bank, n, rollRate: 2.6 });
}
/** 直接搖桿：左右＝滾轉率、上下＝攻角。坡度過了 70 度就慢慢不讓再滾，不會翻過去 @param {Body} s @param {Hand} h @param {Seen} e @param {number} x @param {number} y @param {number} dt */
function direct(s, h, e, x, y, dt) {
  h.pitch += (y - h.pitch) * Math.min(1, dt / 0.25); const b = e.bank, a = Math.abs(b); let r = x;
  if (a > 1.22 && Math.sign(r) === Math.sign(b)) r *= clamp((1.48 - a) / 0.26, 0, 1); if (a > 1.48 && e.up[1] > -0.5) r = clamp(r - Math.sign(b) * (a - 1.48) * 3, -1, 1);
  return move({ mode: 'direct', roll: r * h.feel.stickRoll / s.k.rollRate, pitch: h.pitch, yaw: 0, pullup: false });
}

/** 搖桿這一步的樣子 → 操縱量（還沒有油門）。`flat`＝按了改平 @param {Body} s @param {Hand} h @param {Seen} e @param {Stick} st @param {'real' | 'arcade'} feel @param {boolean} flat @param {number} dt @returns {Move} */
export function fly(s, h, e, st, feel, flat, dt) {
  const f = h.feel[feel], was = h.on; h.on = !!st; h.x = st ? st.x : 0; h.y = st ? st.y : 0; const tilt = st?.as === 'tilt';
  if (st?.as !== 'direct') h.pitch = 0; if (!tilt) h.tiltX = h.tiltY = 0;
  if (flat && !st) { h.want = 'level'; h.stunt = ''; }
  if (st?.as === 'direct') { h.want = 'hold'; h.stunt = ''; return direct(s, h, e, st.x, st.y, dt); }
  if (st?.as === 'circle' && st.dir) { h.want = 'aim'; for (let i = 0; i < 3; i++) h.aim[i] = st.dir[i]; } else if (st) h.want = 'level';
  if (was && !st && h.want === 'hold') h.bank = Math.abs(e.bank) < 0.09 ? 0 : clamp(e.bank, -0.52, 0.52);
  if (h.stunt) { const m = stunt(s, h, e); if (m) return m; }
  if (tilt && st) { const k = Math.min(1, dt / 0.12); h.tiltX += (clamp(st.x, -1, 1) - h.tiltX) * k; h.tiltY += (clamp(st.y, -1, 1) - h.tiltY) * k; return push(s, h, e, h.tiltX, h.tiltY, 0.35, f, dt); }
  if (st && st.as !== 'circle') return push(s, h, e, st.x, st.y, 0.55, f, dt);
  if (h.want === 'hold') return move({ bank: h.bank, n: holdG(e, -e.gamma * 0.6) });
  return h.want === 'aim' ? circle(s, h, e) : level(s, e);
}
