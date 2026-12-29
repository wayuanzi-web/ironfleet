// 零戰五二型：切五塊（做法見 fa18e.mjs）。主翼與機身是放樣的，照現成的那一圈拆；機首整流罩、尾翼是獨立零件，整個歸一塊。
import { five, splitPieces } from './fa18e.mjs';
export default function (d) {
  splitPieces(d, { node: 'airframe', boxes: five(1.0, -2.6, 2.2), seam: true, assign: ({ lo, hi, mid, n }) => {
    if (hi[2] < -2.5) return 'nose'; // 整流罩、引擎、槳轂
    if (lo[2] > 2.9) return 'tail';
    if (n < 200) return Math.abs(mid[0]) > 1.0 ? (mid[0] < 0 ? 'wingL' : 'wingR') : mid[2] > 2.2 ? 'tail' : 'body';
    return null;
  } });
}
