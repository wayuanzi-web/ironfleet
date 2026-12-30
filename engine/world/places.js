// 接點換成真的座標。組開場（`buildSetup`）已經把［東, 北］換成［東, 上, 南］，但那時候不知道地面多高，「上」寫的是「離地」；這裡把地面或水面加上去。
/** @typedef {readonly number[]} V3 */
/** 接點，`setup.world.anchors` 裡的一個 @typedef {{ at?: V3, line?: readonly V3[], poly?: readonly V3[], up?: number, snap?: 'ground' | 'water', hdg?: number, [k: string]: any }} Anchor */

/**
 * @param {{ height: (x: number, z: number) => number, tideM: number }} w 地面多高（沒有場景的海面給海底）、這一場的潮位
 * @returns {(a: Anchor) => any} 換好的接點：每一點都是離平均海平面的真座標；其他格照抄
 */
export function makeSpots({ height, tideM }) {
  // 水上的點貼水面，地上的貼地；地面在水面下的，貼水面（不會有人生在海底）
  const base = (/** @type {Anchor} */ a, /** @type {number} */ x, /** @type {number} */ z) => a.snap === 'water' ? tideM : Math.max(tideM, height(x, z));
  /** 走廊的點自己寫了高（和 `up` 不同），那就是離海平面，照它 @param {Anchor} a @param {V3} p */
  const point = (a, p) => { const up = a.up ?? 0; return [p[0], p[1] !== up ? p[1] : base(a, p[0], p[2]) + up, p[2]]; };
  return a => ({ ...a, ...(a.at && { at: point(a, a.at) }), ...(a.line && { line: a.line.map(p => point(a, p)) }), ...(a.poly && { poly: a.poly.map(p => point(a, p)) }) });
}
