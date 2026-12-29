// 零戰五二型：先把舵面的修正片併到舵面上（原檔烘在機身上，舵面一轉就脫開），再切五塊（做法見 fa18e.mjs）。
// 主翼與機身是放樣的，照現成的那一圈拆；機首整流罩、尾翼是獨立零件，整個歸一塊。
import { five, moveParts, snap, splitPieces } from './fa18e.mjs';
// 修正片、小拉桿、尾燈：整個落在這個範圍裡的獨立零件（x、y、z 的最小與最大，公尺）
const TABS = {
  ailL: [[-4.0, -3.4], [-0.02, 0.08], [0.23, 0.48]],
  elevL: [[-0.88, -0.26], [0.23, 0.3], [4.58, 4.76]],
  elevR: [[0.26, 0.88], [0.23, 0.3], [4.58, 4.76]],
  rudR: [[-0.023, 0.05], [0.29, 1.53], [4.54, 4.8]],
};
const SLIDE = [-0.58, 0.6]; // 中段的前後界線（z）
export default function (d) {
  const got = moveParts(d, 'airframe', (tris) => Object.keys(TABS).find((n) => tris.every((t) => t.every((v) => v.POSITION.every((x, k) => x >= TABS[n][k][0] && x <= TABS[n][k][1])))) || null);
  if (got.size !== Object.keys(TABS).length) throw new Error(`修正片只找到 ${[...got]}`);
  // 座艙裡頭枕那一片在原檔裡浮空 10 公分，貼回去
  const plate = snap(d, ({ lo, hi }) => Math.abs(hi[0] - lo[0] - 0.2) < 0.02 && Math.abs(hi[1] - lo[1] - 0.17) < 0.02 && hi[2] - lo[2] < 0.07 && lo[1] > 0.6);
  if (plate !== 1) throw new Error(`頭枕要貼 1 片，找到 ${plate}`);
  // 座艙罩只有中段往後滑：風擋和後段是固定的（併回機身），中段的框條跟著滑
  moveParts(d, 'canopy', (tris) => { const z = tris[0].reduce((t, v) => t + v.POSITION[2], 0) / 3; return z < SLIDE[0] || z > SLIDE[1] ? 'airframe' : null; }, false);
  moveParts(d, 'airframe', (tris) => { const p = tris.flat().map((v) => v.POSITION); const z = p.map((q) => q[2]); return Math.min(...z) >= SLIDE[0] && Math.max(...z) <= SLIDE[1] && Math.min(...p.map((q) => q[1])) > 0.5 && Math.max(...z) - Math.min(...z) < 0.1 ? 'canopy' : null; });
  splitPieces(d, { node: 'airframe', boxes: five(1.2, -2.6, 2.2), seam: true, assign: ({ lo, hi, mid, n }) => {
    if (hi[2] < -2.5) return 'nose'; // 整流罩、引擎、槳轂
    if (lo[2] > 2.9) return 'tail';
    if (n < 200) return Math.abs(mid[0]) > 1.2 ? (mid[0] < 0 ? 'wingL' : 'wingR') : mid[2] > 2.2 ? 'tail' : 'body';
    return null;
  } });
}
