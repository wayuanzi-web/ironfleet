// 來襲走廊的算術：多長、到了哪裡算到、第幾秒從入口進場。檢查用原文的座標，開場用引擎的座標，長度一樣，兩邊都用這一份。

/** 一串點每一點離第一點多遠（公尺，算高度）。一點兩個數或三個數都可以 */
export function marksOf(line) {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + Math.hypot(...line[i].map((n, k) => n - (line[i - 1][k] ?? 0))));
  return out;
}
/** 從入口到「算到了」那一點：走廊寫了 arriveM 就是它，沒寫就是整條 */
export const reachOf = (line, arriveM) => arriveM ?? marksOf(line).at(-1);

/** 第一架第幾秒從入口進場：arriveAt 減掉飛到那一點要幾秒。算出來小於 0 就是飛不到 */
export const enterAt = (lane, wave, speed) => wave.arriveAt - reachOf(lane.path, lane.arriveM) / speed;

/** 離入口 m 公尺的那一點在哪裡 */
export function pointAt(line, m) {
  const marks = marksOf(line);
  const n = marks.findIndex((x, k) => k > 0 && x >= m);
  const i = n < 0 ? line.length - 1 : n;
  const [a, b] = [line[i - 1], line[i]];
  const f = Math.min(1, (m - marks[i - 1]) / (marks[i] - marks[i - 1] || 1));
  return a.map((v, k) => v + ((b[k] ?? v) - v) * f);
}
