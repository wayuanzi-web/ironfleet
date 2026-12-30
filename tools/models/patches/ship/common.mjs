// 自製船樣板共用：斜梯、螺旋槳、舵、會開火的點、沉沒資料。重巡（jp-ca.mjs）與商船（merchant.mjs）都從這裡拿。
import { METAL, Shapes } from './kit.mjs';
const PI = Math.PI;
// 斜梯：兩根側板加踏板，從 [y, z] 到 [y, z]
export const ladder = (S, x, [y0, z0], [y1, z1]) => { const n = Math.max(3, Math.round(Math.abs(y1 - y0) / 0.42)); for (const d of [-0.36, 0.36]) S.cyl('ladder-side', [x + d, y0 - 0.05, z0], [x + d, y1 + 0.02, z1], 0.06, { seg: 4 }); for (let i = 1; i < n; i++) S.box('ladder-step', [x, y0 + ((y1 - y0) * i) / n - 0.02, z0 + ((z1 - z0) * i) / n], [0.74, 0.05, 0.28], { lod: 0 }); };
// 螺旋槳：槳轂加寬葉片。每一葉由四段方塊接成，越靠葉尖越平；R 半徑、n 幾葉、hand 1 右旋／−1 左旋
export const propeller = (R, n = 3, hand = 1) => {
  const s = new Shapes(); s.cyl('hub', [0, 0, -0.4], [0, 0, 0.5], R * 0.17, { r1: R * 0.09, seg: 12 }, METAL); const rows = [[0.12, 0.36, 0.5, 0.95], [0.34, 0.6, 0.72, 0.68], [0.58, 0.82, 0.72, 0.5], [0.8, 1, 0.46, 0.4]]; // [從, 到（半徑幾成）, 弦長（半徑幾成）, 扭角]
  for (let k = 0; k < n; k++) { const a = PI / 2 + (k * 2 * PI) / n; for (const [r0, r1, chord, twist] of rows) { const c = [Math.cos(a), Math.sin(a), 0]; const mid = ((r0 + r1) / 2) * R; const t = 0.05 * R * (1.3 - r1); const u = [0, 0, 1]; const v = [-c[1], c[0], 0]; const [ct, st] = [Math.cos(twist * hand), Math.sin(twist * hand)];
    const Z = u.map((x, i) => x * ct + v[i] * st); const Y = [Z[1] * c[2] - Z[2] * c[1], Z[2] * c[0] - Z[0] * c[2], Z[0] * c[1] - Z[1] * c[0]]; // 葉片的三個方向：c 往外、Y 厚、Z 弦
    const pitch = -Math.asin(Math.max(-1, Math.min(1, Z[1]))); const yaw = Math.atan2(Z[0], Z[2]); const roll = Math.atan2(c[1], Y[1]); s.box('blade', c.map((x, i) => x * mid - (Y[i] * t) / 2), [(r1 - r0) * R, t, chord * R], { roll, pitch, yaw }, METAL); } }
  return s.list.map(({ id, ...x }) => (void id, x));
};
// 沉沒資料：砲塔重心照模型的位置（商船沒有砲塔），其他由 plan 給。相通的艙互相登記；左右兩排離中線一樣遠（讓工具自己算會差 1 公分，左右中雷的結果就不一樣）
export function sinkOf(P) {
  const { physics, compartments, ...s } = P.sink; const X = Math.round(P.hull.wl * 5.45) / 10; const L = P.length / 2;
  const rooms = compartments.map((c) => ({ ...c, ...(c.side !== 'C' && { xM: (c.side === 'S' ? 1 : -1) * (c.xM ?? X) }), to: compartments.filter((q) => q !== c && (c.to.includes(q.id) || q.to.includes(c.id))).map((q) => q.id) }));
  return { schema: 1, kind: 'own', draftM: P.draft, ...s, compartments: rooms, turrets: (P.guns || []).map((t) => ({ id: t.id, at: [0, t.y, t.z], tons: P.gunTons, r: t.r || 2.85 })), physics: { ...physics, zhit: L - 3 } };
}
