// 天：太陽與月亮在哪裡、月亮多圓、這一刻是白天還是夜裡。日期、時刻、經緯度算出來的，不查網路、不讀真實時鐘。
// 時刻一律當「當地平均太陽時」（中午太陽差不多最高），不管當年用哪一種時區。
import { clamp, smooth, table } from './num.js';

const R = Math.PI / 180;
/** 年月日 → 從 2000-01-01 中午算起第幾天（當天零點是 .5） @param {string} date */
export function days(date) {
  const [y, m, d] = date.split('-').map(Number), a = Math.floor((14 - m) / 12), Y = y + 4800 - a, M = m + 12 * a - 3;
  return d + Math.floor((153 * M + 2) / 5) + 365 * Y + Math.floor(Y / 4) - Math.floor(Y / 100) + Math.floor(Y / 400) - 32045 - 2451545.5;
}
/** "05:30" 或 "05:30:15" → 0–24 */
export const hours = (/** @type {string} */ time) => { const [h, m = 0, s = 0] = time.split(':').map(Number); return h + m / 60 + s / 3600; };

/** @typedef {{ dir: number[], alt: number, az: number }} Body `dir` 指向它的單位向量；`alt` 仰角、`az` 方位，弧度 */
/** @typedef {{ sun: Body, moon: Body, lit: number, day: number }} Sky `lit` 月面亮的比例 0–1；`day` 亮度的白天那一份 0–1 */
export const newSky = () => /** @type {Sky} */ ({ sun: { dir: [0, 1, 0], alt: 0, az: 0 }, moon: { dir: [0, -1, 0], alt: 0, az: 0 }, lit: 0, day: 1 });

/** 赤經赤緯 → 天上的位置 @param {number} ra @param {number} dec @param {number} lat @param {number} sid 當地恆星時（弧度） @param {Body} out */
function place(ra, dec, lat, sid, out) {
  const H = sid - ra, sd = Math.sin(dec), cd = Math.cos(dec), sl = Math.sin(lat), cl = Math.cos(lat), ch = Math.cos(H);
  const up = sl * sd + cl * cd * ch, north = sd * cl - cd * ch * sl, east = -cd * Math.sin(H);
  out.dir[0] = east; out.dir[1] = up; out.dir[2] = -north; out.alt = Math.asin(clamp(up, -1, 1)); out.az = Math.atan2(east, north);
}
/** 太陽的亮度：日出後很快到 1，日落後 12 度到底（海上微光的範圍） */
const DAY = [[-12, 0], [-6, .24], [-.8, .68], [5, 1]];

/**
 * 某一刻的天空。改 `out`，不新建東西
 * @param {number} day0 `days(date)` @param {number} hour 當地幾點，可以超過 24 @param {number} lat 度 @param {number} lon 度 @param {Sky} out
 */
export function skyAt(day0, hour, lat, lon, out) {
  const n = day0 + (hour - lon / 15) / 24, T = n / 36525, eps = (23.439 - .0000004 * n) * R;
  // 太陽：平黃經加中心差，誤差約 0.01 度
  const g = (357.528 + .9856003 * n) * R, L = (280.460 + .9856474 * n) * R, sun = L + (1.915 * Math.sin(g) + .020 * Math.sin(2 * g)) * R;
  const sid = ((280.46061837 + 360.98564736629 * n + lon) % 360) * R;
  place(Math.atan2(Math.cos(eps) * Math.sin(sun), Math.cos(sun)), Math.asin(Math.sin(eps) * Math.sin(sun)), lat * R, sid, out.sun);
  // 月亮：天文年曆的低精度式子，黃經約 0.3 度、黃緯約 0.2 度，沒算地面視差（最多差 1 度）
  const s = (/** @type {number} */ a, /** @type {number} */ b) => Math.sin((a + b * T) * R);
  const lam = (218.32 + 481267.881 * T + 6.29 * s(135.0, 477198.87) - 1.27 * s(259.3, -413335.36) + .66 * s(235.7, 890534.22) + .21 * s(269.9, 954397.74) - .19 * s(357.5, 35999.05) - .11 * s(186.5, 966404.03)) * R;
  const beta = (5.13 * s(93.3, 483202.02) + .28 * s(228.2, 960400.89) - .28 * s(318.3, 6003.15) - .17 * s(217.6, -407332.21)) * R;
  const cb = Math.cos(beta), y = cb * Math.sin(lam), z = Math.sin(beta);
  place(Math.atan2(Math.cos(eps) * y - Math.sin(eps) * z, cb * Math.cos(lam)), Math.asin(Math.sin(eps) * y + Math.cos(eps) * z), lat * R, sid, out.moon);
  out.lit = (1 - cb * Math.cos(lam - sun)) / 2;
  out.day = table(DAY, out.sun.alt / R);
  return out;
}

/** 暗夜的亮度。夜裡的亮度＝這個 × 倍率，倍率取最大的一個 */
export const NIGHT = .08;
/** 月光的倍率：滿月晴空 2，沒有月亮 1，雲越多越暗 @param {number} lit @param {number} alt 月亮仰角（弧度） @param {number} cover 雲量 */
export const moonFactor = (lit, alt, cover) => 1 + lit * smooth(-1 * R, 12 * R, alt) * (1 - .8 * cover);
