// 危險方向圈：哪個方向有東西要打到你、幾秒到。30 度以內合併；預設 3 條，「再不處理就會中」的照樣多畫。純計算。
/** @typedef {{ deg: number, sec: number, count: number, kind?: string }} Threat 相對自己的方位：0＝正前方，順時針 */
const JOIN = 30;
/** 幾秒內要到，就是「再不處理就會中」 */
export const NOW_SEC = 3.5;
/** @param {number} a */
const around = (a) => a - 360 * Math.round(a / 360);
/** @param {readonly Threat[]} list @param {number} [max] @returns {(Threat & {now: boolean})[]} 最急的在前 */
export function dangers(list, max = 3) {
  /** @type {(Threat & {now: boolean})[]} */
  const out = [];
  for (const a of [...list].sort((x, y) => x.sec - y.sec)) {
    const near = out.find((o) => Math.abs(around(o.deg - a.deg)) <= JOIN && (o.kind === a.kind || !a.kind || !o.kind || o.now === a.sec <= NOW_SEC));
    if (near) near.count += a.count; // 方向與秒數用最先到的那一個
    else out.push({ ...a, deg: around(a.deg), now: a.sec <= NOW_SEC });
  }
  return out.filter((o, i) => i < max || o.now);
}
/** 從 `from` 看 `to` 在哪個方位（相對自己的航向 yaw，弧度） @param {readonly number[]} from @param {readonly number[]} to @param {number} yaw @returns {number} 度 */
export const bearing = (from, to, yaw) => around(((Math.atan2(to[0] - from[0], -(to[2] - from[2])) - yaw) * 180) / Math.PI);
