// 九七艦攻的魚雷架：機腹中線偏右的一根樑，前後各一對止動的斜撐，抵住魚雷兩側。尺寸讀 plan.mjs 的 rack。
import { box, plate, smooth, tube } from '../plane/kit.mjs';
export function rack(P, M, A) {
  const r = P.rack; const [z0, z1] = r.z; const top = r.y + r.r; const put = (m, t, k = 38) => A.air(m, smooth(t, k), 'body');
  const [y0, y1] = [-0.6, top + 0.004]; put(M.under, plate([[r.x, y0, z0 - 0.12], [r.x, y0, z1 + 0.12], [r.x, y1, z1], [r.x, y1, z0]], [1, 0, 0], 0.07)); // 樑，上半埋在機腹裡
  for (const z of [z0 + 0.16, z1 - 0.16]) {
    put(M.gun, box([r.x, y1 + 0.02, z], [0.2, 0.035, 0.07], { bevel: 0.006 }));
    for (const s of [-1, 1]) { const a = 0.95; const [x, y] = [r.x + s * r.r * Math.sin(a), r.y + r.r * Math.cos(a)]; const foot = [r.x + s * r.r * Math.sin(a) * 1.05, y + 0.012, z]; put(M.gun, tube([[r.x + s * 0.09, y1 + 0.02, z], [x * 0.5 + (r.x + s * 0.13) * 0.5 + s * 0.02, (y + y1) / 2 + 0.03, z], foot], 0.013, 8)); put(M.leg, box(foot, [0.03, 0.03, 0.09], { bevel: 0.008 })); }
  }
}
