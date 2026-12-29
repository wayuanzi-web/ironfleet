// 機體：力學與飛行控制。操縱量＋步長 → 新的狀態；電腦與玩家同一份，不知道是誰在開。數字從兵器表來。
// 座標照核心：x 東、y 上、z 南；機身自己的 x 右、y 上、z 後。坡度右傾為正，俯仰抬頭為正。
import { clamp, quat, turn, unturn, wrap } from '../core/geom.js';
/** @typedef {ReturnType<typeof open>} Body 一架的狀態：純資料，存檔照抄 */
/**
 * 操縱量。`mode`：`bank`＝坡度＋G（電腦與輔助操控）、`roll`＝滾到累計角度 `turn`＋G（特技）、`direct`＝滾轉與俯仰的桿量。
 * `push`＝急轉加成 −1–1，0 就完全照物理；`pullup`＝快撞地時准不准自動拉起；`again`＝下一小步由手感重算
 * @typedef {{ mode: 'bank' | 'roll' | 'direct', bank: number, n: number, turn: number, rollRate: number, rollFirst: boolean, nMin: number, urgent: boolean,
 *   roll: number, pitch: number, yaw: number, push: number, throttle: number, brake: boolean, pullup: boolean, again: boolean }} Move
 */
export const G0 = 9.81;
export const lerpTo = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 兵器表沒寫的，用這些〔預設值〕 */
const USUAL = { clSlope: 3.6, cd0: 0.023, inducedK: 0.15, waveDrag: 0.045, gearDrag: 0.025, flapDrag: 0.045, brakeDrag: 0.12, minG: -3, pitchTau: 0.12, rollTau: 0.18, spoolSec: 0.8, alphaMaxRad: 0.49, flapLift: 0.75 };
/** 急轉加成的大小：多給幾倍的水平轉彎力、誘導阻力剩幾成、低於多快自動開後燃。`push` 是 0 就全部沒有 */
const HARD = { turn: 1.15, drag: 0.45, burnBelow: 190 };
/** 放下起落架時自動油門要維持的攻角，弧度 */
const ON_SPEED = 0.141;

/** 兵器表的動法參數補上預設 @param {any} spec */
export function numbers(spec) {
  const p = spec.move[0].params, a = spec.assist ?? {};
  return { ...USUAL, ...p, turn: a.pushTurn ?? HARD.turn, drag: a.pushDrag ?? HARD.drag, burnBelow: a.pushBurnBelow ?? HARD.burnBelow };
}
/** @param {{ spec: any, at: readonly number[], hdg: number, speed: number, load?: { kg: number, cd: number } }} d */
export function open(d) {
  const k = numbers(d.spec), v = Math.max(1, d.speed);
  const s = {
    k, pos: [...d.at], vel: [Math.sin(d.hdg) * v, 0, -Math.cos(d.hdg) * v], rot: [0, 0, 0, 1], /** 角速度，機身座標 */ w: [0, 0, 0], acc: [0, 0, 0],
    /** 這一架自己的鐘 */ t: 0, thr: 0, /** 引擎跟上來的 */ eng: 0, /** 急轉時自動加上去的後燃 */ burn: 0, brake: false, gear: false, flaps: false, hook: false, power: true,
    load: { kg: d.load?.kg ?? 0, cd: d.load?.cd ?? 0 }, g: 1, alpha: 0, mach: 0, gamma: 0, /** 航跡角每秒變多少 */ gdot: 0, /** 從開場起滾了幾弧度，不歸零 */ turned: 0,
    /** 滾轉率指令、上次用它的時刻；G 指令、上次用它的時刻 */ pc: 0, pcT: -1, nC: 1, nCT: -1,
  };
  const e = look(s, E), a = clamp((e.W / e.qS) / k.clSlope, -0.05, k.alphaMaxRad); quat(d.hdg, a, 0, s.rot); s.alpha = a;
  const cl = lift(k, a), need = e.qS * (k.cd0 + k.inducedK * cl * cl + s.load.cd) / (k.thrustMilN * Math.pow(e.rho / 1.225, 0.65)); s.thr = s.eng = clamp(0.85 * Math.pow(Math.max(0, (need - 0.04) / 0.96), 1 / 1.8), 0, 1);
  return s;
}
const lift = (/** @type {any} */ k, /** @type {number} */ a) => { const s = lerpTo(0.5, 0.95, Math.abs(a)); return k.clSlope * a * (1 - s) + Math.sin(2 * a) * s; };

/** 這一刻的樣子，算一次大家用；不存 */
const seen = () => ({ fwd: [0, 0, -1], up: [0, 1, 0], right: [1, 0, 0], /** 速度的方向 */ dir: [0, 0, -1], V: 0, rho: 0, qS: 0, W: 0, bank: 0, gamma: 0, track: 0 });
/** @typedef {ReturnType<typeof seen>} Seen */
export const E = seen();
/** @param {Body} s @param {Seen} [e] */
export function look(s, e = E) {
  const q = s.rot, v = s.vel; turn(q, 0, 0, -1, e.fwd); turn(q, 0, 1, 0, e.up); turn(q, 1, 0, 0, e.right);
  const V = e.V = Math.hypot(v[0], v[1], v[2]); for (let i = 0; i < 3; i++) e.dir[i] = V > 1 ? v[i] / V : e.fwd[i];
  e.rho = 1.225 * Math.exp(-s.pos[1] / 8500); const u = Math.max(30, V); e.qS = Math.max(1, 0.5 * e.rho * u * u * s.k.areaM2); e.W = (s.k.massKg + s.load.kg) * G0;
  e.bank = Math.atan2(-e.right[1], e.up[1]); e.gamma = Math.asin(clamp(V > 30 ? e.dir[1] : e.fwd[1], -1, 1)); e.track = Math.atan2(e.dir[0], -e.dir[2]);
  return e;
}
/** 這個速度最多拉得出幾 G @param {Body} s @param {Seen} e */
export const canPull = (s, e) => Math.min(s.k.maxG, 0.5 * e.rho * e.V * e.V * s.k.areaM2 * (s.k.clSlope * s.k.alphaMaxRad + (s.flaps ? s.k.flapLift : 0)) / e.W);
/** 這個坡度要維持航跡（或讓航跡每秒轉 `gdot`）得拉幾 G @param {Seen} e @param {number} [gdot] */
export const holdG = (e, gdot = 0) => (Math.cos(e.gamma) + Math.max(30, e.V) * gdot / G0) / Math.max(0.2, Math.cos(e.bank));

/** 滾到差 `err` 弧度的地方：有加速、快到了就慢下來，不過頭。回傳副翼桿量 @param {Body} s @param {Seen} e @param {number} err @param {number} most @param {number} dt */
function rollBy(s, e, err, most, dt) {
  const rate = -s.w[2], easy = most <= 2.2, brake = easy ? 2.3 : 3, a = Math.abs(err);
  let want = Math.sign(err) * Math.min(most, Math.sqrt(2 * brake * a), (easy ? 3 : 4) * a); if (a < 0.035 && Math.abs(rate) < 0.17) want = err * 4;
  if (!(s.pcT >= s.t - 0.05)) s.pc = rate; s.pcT = s.t;
  const step = (easy ? 3.4 : 5) * dt; s.pc += clamp(want - s.pc, -step, step);
  const q = 0.5 * e.rho * e.V * e.V; return clamp((s.pc + (s.pc - rate)) / (s.k.rollRate * clamp(q / 9000, 0.15, 1)), -1, 1);
}
/** G → 攻角 @param {Body} s @param {Seen} e @param {number} n */
const alphaFor = (s, e, n) => (n * e.W / e.qS - (s.flaps ? s.k.flapLift : 0)) / s.k.clSlope;
const OUT = { roll: 0, alpha: 0 };
/** 飛行控制：坡度＋G → 副翼桿量與攻角。先滾到位才拉滿，G 有建立時間 @param {Body} s @param {Seen} e @param {Move} m @param {number} dt */
function steer(s, e, m, dt) {
  if (m.mode === 'roll') { OUT.roll = rollBy(s, e, m.turn - s.turned, m.rollRate, dt); OUT.alpha = alphaFor(s, e, clamp(m.n, -1.5, s.k.maxG)); return; }
  const err = wrap(m.bank - e.bank), a = Math.abs(err); let n = m.n; OUT.roll = rollBy(s, e, err, m.rollRate, dt);
  if (m.rollFirst) { if (n > 1) { const level = Math.min(n, Math.max(1, holdG(e))); n = Math.max(level, 1 + (n - 1) * clamp(1 - (a - 0.1) / 0.45, 0, 1)); } } else if (n > 0) n = Math.max(Math.min(n, 1), n * Math.cos(Math.max(0, a - 0.15)));
  const low = m.nMin; n = clamp(n, low, s.gear ? 1.4 : s.k.maxG);
  if (m.urgent) s.nC = n;
  else { if (!(s.nCT >= s.t - 0.05)) s.nC = clamp(s.g || 1, Math.min(low, -1.5), s.k.maxG); s.nC += clamp(n - s.nC, -(low < -1.6 ? 16 : 12) * dt, (s.nC < 2 ? 9 : 7) * dt); }
  s.nCT = s.t; OUT.alpha = alphaFor(s, e, s.nC);
}

const A = [0, 0, 0], B = [0, 0, 0], F = [0, 0, 0], L = [0, 0, 0];
/** 把 `v` 垂直於 `dir` 的部分變成長度 1 @param {number[]} v @param {number[]} dir @param {number[]} out */
function across(v, dir, out) { const d = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]; for (let i = 0; i < 3; i++) out[i] = v[i] - dir[i] * d; const l = Math.hypot(out[0], out[1], out[2]) || 1; for (let i = 0; i < 3; i++) out[i] /= l; return out; }
const add = (/** @type {number[]} */ a, /** @type {number[]} */ v, /** @type {number} */ k) => { a[0] += v[0] * k; a[1] += v[1] * k; a[2] += v[2] * k; };

/** 往前一小步 @param {Body} s @param {Move} m @param {number} dt 秒 */
export function fly(s, m, dt) {
  s.t += dt; const k = s.k, e = look(s), { V, rho, W } = e, mass = W / G0, qd = 0.5 * rho * V * V, qS = qd * k.areaM2, mach = V / Math.max(295, 340 - 0.004 * s.pos[1]);
  unturn(s.rot, s.vel[0], s.vel[1], s.vel[2], A); const alpha = V > 5 ? Math.atan2(-A[1], -A[2]) : 0, beta = V > 5 ? Math.atan2(A[0], -A[2]) : 0; s.alpha = alpha; s.mach = mach; s.brake = m.brake;
  const direct = m.mode === 'direct'; if (!direct) steer(s, e, m, dt);
  // 推力：油門 0.85 以下軍推，以上後燃
  s.thr = clamp(m.throttle, 0, 1); s.eng += (s.thr - s.eng) * Math.min(1, dt / (k.spoolSec || dt));
  s.burn = clamp(s.burn + (Math.abs(m.push) > 0.6 && V < k.burnBelow && !s.gear && !m.brake ? dt / 0.6 : -dt / 1.2), 0, 1);
  const th = s.eng + (1 - s.eng) * s.burn, ab = (th - 0.85) / 0.15;
  let T = th <= 0.85 ? k.thrustMilN * (0.04 + 0.96 * Math.pow(th / 0.85, 1.8)) : (k.thrustMilN + (k.thrustMaxN - k.thrustMilN) * ab) * (1 + 0.3 * mach * ab); T *= s.power ? Math.pow(rho / 1.225, 0.65) : 0;
  // 升力與阻力
  const flap = s.flaps ? k.flapLift : 0, CL = lift(k, alpha) + flap * Math.cos(alpha), sa = Math.sin(alpha);
  const CD = k.cd0 + k.inducedK * CL * CL + k.waveDrag * lerpTo(0.85, 1.05, mach) * (1 - 0.4 * lerpTo(1.2, 1.8, mach)) + (s.gear ? k.gearDrag : 0) + (s.flaps ? k.flapDrag : 0) + (m.brake ? k.brakeDrag : 0) + 1.7 * sa * sa * lerpTo(0.22, 0.6, Math.abs(alpha)) + s.load.cd + 0.6 * beta * beta;
  F[0] = F[1] = F[2] = 0; if (V > 5) { add(F, across(e.up, e.dir, L), qS * CL); add(F, across(e.right, e.dir, B), -qS * 1.2 * beta); add(F, e.dir, -qS * CD); }
  add(F, e.fwd, T); s.g = (F[0] * e.up[0] + F[1] * e.up[1] + F[2] * e.up[2]) / W;
  // 急轉加成：只補水平的轉彎力，少一點誘導阻力，所以轉得快又不掉速度，也不會邊轉邊爬
  const hard = V > 60 && !s.gear ? lerpTo(0.2, 0.6, Math.abs(m.push)) : 0;
  if (hard > 0) { L[1] = 0; add(F, L, k.turn * hard * Math.max(0, s.g - 1) * W); add(F, e.dir, qS * k.inducedK * CL * CL * (1 - k.drag) * hard * lerpTo(2, 4.5, s.g)); }
  F[1] -= W; for (let i = 0; i < 3; i++) { s.acc[i] = F[i] / mass; s.vel[i] += s.acc[i] * dt; }
  // 轉動：機頭跟著航跡走，再追攻角、側滑、滾轉的指令
  let wx = 0, wy = 0; if (V > 20) { const v = s.vel, a = s.acc, r = 1 / (V * V); unturn(s.rot, (v[1] * a[2] - v[2] * a[1]) * r, (v[2] * a[0] - v[0] * a[2]) * r, (v[0] * a[1] - v[1] * a[0]) * r, A); wx = A[0]; wy = A[1]; }
  const auth = clamp(qd / 2500, 0, 1), cg = Math.hypot(e.dir[0], e.dir[2]), trim = qS > 1 ? clamp((W * cg / qS - flap) / k.clSlope, -0.05, k.alphaMaxRad) : k.alphaMaxRad;
  const hi = Math.max(trim, qS > 1 ? Math.min(k.alphaMaxRad, (k.maxG * W / qS - flap) / k.clSlope) : k.alphaMaxRad), lo = qS > 1 ? Math.max(-0.25, (k.minG * W / qS - flap) / k.clSlope) : -0.25;
  const want = direct ? (m.pitch >= 0 ? trim + m.pitch * (hi - trim) : trim - m.pitch * (lo - trim)) : clamp(OUT.alpha, lo, hi), roll = direct ? m.roll : OUT.roll;
  const tx = wx + clamp((want - alpha) * 5, -1.3, 1.3) * auth - (1 - auth) * alpha * 1.5, ty = wy - clamp(beta * 4, -1, 1) - m.yaw * 0.15 + s.w[2] * Math.tan(clamp(alpha, -0.6, 0.6)), tz = -roll * k.rollRate * clamp(qd / 9000, 0.15, 1);
  const kx = Math.min(1, dt / k.pitchTau); s.w[0] += (tx - s.w[0]) * kx; s.w[1] += (ty - s.w[1]) * kx; s.w[2] += (tz - s.w[2]) * Math.min(1, dt / k.rollTau); spin(s, dt); s.turned -= s.w[2] * dt;
  add(s.pos, s.vel, dt);
  const V2 = Math.hypot(s.vel[0], s.vel[1], s.vel[2]), gamma = V2 > 30 ? Math.asin(clamp(s.vel[1] / V2, -1, 1)) : e.gamma; s.gdot = (gamma - e.gamma) / dt; s.gamma = gamma;
}
/** 照角速度轉一步 @param {Body} s @param {number} dt */
function spin(s, dt) {
  const w = s.w, l = Math.hypot(w[0], w[1], w[2]); if (!(l > 1e-6)) return;
  const h = l * dt / 2, c = Math.cos(h), i = Math.sin(h) / l, x = w[0] * i, y = w[1] * i, z = w[2] * i, q = s.rot, [a, b, d, r] = q;
  q[0] = a * c + r * x + b * z - d * y; q[1] = b * c + r * y + d * x - a * z; q[2] = d * c + r * z + a * y - b * x; q[3] = r * c - a * x - b * y - d * z;
  const n = Math.hypot(q[0], q[1], q[2], q[3]); for (let j = 0; j < 4; j++) q[j] /= n;
}
/** 自動油門：起落架放下時維持進場攻角，收起時維持 `want` 公尺／秒 @param {Body} s @param {Seen} e @param {number} want @param {number} dt */
export function autoThrottle(s, e, want, dt) {
  const along = s.acc[0] * e.dir[0] + s.acc[1] * e.dir[1] + s.acc[2] * e.dir[2];
  if (!s.gear) return clamp(s.thr + ((want - e.V) * 0.03 - along * 0.06) * dt * 3, 0, 1);
  const ref = Math.sqrt(e.W / (0.5 * e.rho * s.k.areaM2 * (s.k.clSlope * ON_SPEED + (s.flaps ? s.k.flapLift : 0)))); return clamp(s.thr + ((ref - e.V) * 0.06 - along * 0.12) * dt, 0, 1);
}
/** 一份空的操縱量：機翼放平、維持平飛 @param {Partial<Move>} [m] @returns {Move} */
export const move = m => ({ mode: 'bank', bank: 0, n: 1, turn: 0, rollRate: 1.75, rollFirst: false, nMin: -1.5, urgent: false, roll: 0, pitch: 0, yaw: 0, push: 0, throttle: 0, brake: false, pullup: true, again: false, ...m });
