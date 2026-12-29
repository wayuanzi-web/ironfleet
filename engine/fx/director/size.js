// 大小算式：從模擬交來的物理量（炸藥、燃料、質量、深度）算出畫面多大、多久。倍數全部在 packs/common/fx/scale.json，這裡不寫死。
/** @typedef {import('./types.js').Scale} Scale */
/** @typedef {import('./types.js').Spec} Spec */
/** @typedef {import('./types.js').Dose} Dose */
/** @typedef {import('./types.js').Size} Size */
const { cbrt, min, max, hypot } = Math;
const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => min(b, max(a, v));

/** 水裡的爆炸：氣泡多大、脹縮一次幾秒、縮比深度落在哪一段 @param {number} kg @param {number} depthM @param {Scale} k */
export function under(kg, depthM, k) {
  const w = k.water, p = max(0, depthM) + w.airM, bubbleM = w.bubbleR * cbrt(kg / p), periodSec = w.bubbleT * cbrt(kg) / p ** (5 / 6), scaled = bubbleM > 0 ? max(0, depthM) / bubbleM : 0;
  return { bubbleM, periodSec, scaled, band: w.bands.find(b => scaled < b.to) ?? w.bands[w.bands.length - 1] };
}
/** 水柱多高、根部多粗 @param {number} kg @param {number} depthM @param {Scale} k @param {boolean} [falling] 從天上掉下來的彈，比較瘦高 */
export function plume(kg, depthM, k, falling = false) {
  const w = k.water, { band, periodSec } = under(kg, depthM, k), shallow = falling && band === w.bands[0], f = !falling ? band : shallow ? k.falling : { h: k.falling.h * band.h, w: k.falling.w * band.w };   // 砲彈自己就瘦高，不再乘最淺那一段
  return { heightM: k.all * w.heightM * (kg / w.refKg) ** w.heightPow * f.h, rootM: k.all * w.rootM * cbrt(kg / w.refKg) * f.w, waitSec: (band.wait ?? 0) * periodSec, band: band.name };
}
/** 沒爆也會濺起水：動能折成幾公斤炸藥 @param {number} massKg @param {number} speed @param {Scale} k */
export const kinetic = (massKg, speed, k) => massKg * speed * speed / 2e6 / k.falling.mjPerKg * k.falling.share;

/** 給玩家加強過的彈：畫面最多比這種彈原來的大幾倍 @param {number} kg @param {number | undefined} ownKg @param {Scale} k */
export const capped = (kg, ownKg, k) => ownKg && ownKg > 0 ? min(kg, ownKg * k.own ** 3) : kg;

/**
 * 一次效果的全部尺寸
 * @param {Spec} spec @param {Dose} q @param {Scale} k @returns {Size}
 */
export function measure(spec, q, k) {
  const d = spec.drive ?? { by: 'chargeKg', def: 1 }, speed = q.vel ? hypot(q.vel[0], q.vel[1], q.vel[2]) : 0;
  const lo = d.min ?? 0, hi = d.max ?? Infinity, pick = (/** @type {number | undefined} */ v) => clamp(v && v > 0 ? v : d.def, lo, hi);
  const water = q.medium === 'surface' || q.medium === 'under', fuelKg = max(0, q.fuelKg ?? 0);
  let kg = 0, ballM = 0, ballSec = 0;
  const he = (/** @type {number} */ S) => { ballM = k.ball.radiusS * S; ballSec = min(k.ball.maxSec, k.ball.sec + k.ball.secPerS * S); };
  switch (d.by) {
    case 'chargeKg': kg = capped(pick(q.chargeKg), q.ownKg, k); he(cbrt(kg)); break;
    case 'powder': { kg = pick(q.chargeKg); ballM = k.powder.radiusS * cbrt(kg); ballSec = k.powder.sec; break; }
    case 'fuelKg': { const burnt = pick(q.fuelKg) * k.fuel.burn[d.burn ?? 'air']; ballM = k.fuel.diameter / 2 * cbrt(burnt); ballSec = k.fuel.sec * cbrt(burnt); kg = (ballM / k.ball.radiusS) ** 3; break; }
    case 'massKg': { const m = pick(q.massKg); kg = (q.chargeKg ?? 0) + kinetic(m, speed || (d.speed ?? 100), k); he(cbrt(kg)); break; }
    case 'calMm': { const S = pick(q.calMm) / k.calMmPerS; kg = S ** 3; he(S); break; }
    case 'sizeM': { const m = pick(q.sizeM); ballM = m / 2; ballSec = k.ball.sec + k.ball.secPerS * m; kg = (ballM / k.ball.radiusS) ** 3; break; }
    default: { ballM = d.def; ballSec = k.ball.sec; kg = (ballM / k.ball.radiusS) ** 3; }
  }
  // 剩下的燃料：多一團橘火
  let fuelM = 0;
  if (d.by !== 'fuelKg' && fuelKg > 0) { const burnt = fuelKg * k.fuel.burn.air; fuelM = k.fuel.diameter / 2 * cbrt(burnt); ballM = max(ballM, fuelM); ballSec = max(ballSec, k.fuel.sec * cbrt(burnt)); }
  const S = cbrt(kg), depthM = max(0, q.depthM ?? 0), falling = q.weapon === 'shell' || q.weapon === 'gun';
  // 會濺水的：炸藥加上掉下來的動能
  const splashKg = max(1e-4, falling || d.by === 'massKg' ? (d.by === 'massKg' ? kg : kg + kinetic(q.massKg ?? 0, speed, k)) : kg), wet = under(splashKg, depthM, k), p = plume(splashKg, depthM, k, falling);
  if (water && d.by === 'chargeKg') ballM *= k.medium.surface; else if (q.mat === 'concrete' || q.mat === 'rock') ballM *= k.medium.concrete;
  const a = k.all, wave = k.wave.radiusS * S * a;
  const L = spec.lenM ?? (spec.lenS ?? 8) * S * a;
  return {
    S: S * a, kg, L: max(L, 0.5), ballM: ballM * a, ballSec, fuel: fuelM > 0 ? min(1, fuelM / max(ballM, 1e-3)) : 0,
    waveM: wave, waveSec: clamp(k.wave.sec[0] + S * 0.01, k.wave.sec[0], k.wave.sec[1]), seaM: k.wave.seaS * S * a, craterM: k.crater.widthS * S * a * (depthM > k.crater.buriedM && q.medium === 'ground' ? k.crater.buried : 1),
    topM: k.smokeTopS * S * a, chipM: min(k.chips.maxM, k.chips.rangeS * S) * a, columnM: min(k.powder.columnMaxM, ballM * k.powder.columnR) * a,
    plumeM: p.heightM, rootM: p.rootM, waitSec: p.waitSec, periodSec: wet.periodSec, band: p.band, speed,
  };
}
/** 鏡頭晃多大 0–1：離火球 25 倍半徑以外不晃 @param {number} distM @param {number} ballM @param {Scale} k */
export const shakeOf = (distM, ballM, k) => ballM > 0 ? max(0, 1 - distM / (k.shakeR * ballM)) : 0;
/** 燒多大：0 沒火，1–5 級；`f` 是模擬給的火勢 0–1 @param {number} f */
export const fireLevel = f => f <= 0 ? 0 : f <= 0.15 ? 1 : f <= 0.35 ? 2 : f <= 0.6 ? 3 : f <= 0.85 ? 4 : 5;
/** 火勢 → [火多高（那一點大小的幾倍）, 煙升多高（公尺）, 煙多濃 0–1]；級與級之間連續，不跳 @param {number} f @returns {[number, number, number]} */
export function blaze(f) {
  const T = [[0, 0, 5, 0], [0.15, 0, 20, 0.35], [0.35, 1, 60, 0.6], [0.6, 1.8, 200, 0.85], [0.85, 3, 500, 1], [1, 4, 800, 1]]; let i = 1;
  while (i < T.length - 1 && f > T[i][0]) i++;
  const a = T[i - 1], b = T[i], t = clamp((f - a[0]) / (b[0] - a[0]), 0, 1); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}
