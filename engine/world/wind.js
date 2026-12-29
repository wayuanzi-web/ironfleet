// 隨高度變的風。一層＝[高度（公尺）, 風從哪裡吹來（弧度，0＝北，順時針）, 風速（公尺／秒）]，由低到高 1–5 層；空的＝沒有風。
/** @param {readonly (readonly number[])[]} layers @param {number} y @param {{ x: number, y: number, z: number }} out 空氣往哪裡走 */
export function windAt(layers, y, out) {
  out.x = 0; out.y = 0; out.z = 0;
  const n = layers.length; if (!n) return;
  let i = 0; while (i < n && layers[i][0] < y) i++;
  // 兩層之間用向量內插，不用角度，才不會從 350 度繞一大圈到 10 度；最低層以下、最高層以上照最近的一層
  const a = layers[Math.max(0, i - 1)], b = layers[Math.min(n - 1, i)], t = a === b ? 0 : (y - a[0]) / (b[0] - a[0]);
  out.x = -Math.sin(a[1]) * a[2] * (1 - t) - Math.sin(b[1]) * b[2] * t;
  out.z = Math.cos(a[1]) * a[2] * (1 - t) + Math.cos(b[1]) * b[2] * t;
}
