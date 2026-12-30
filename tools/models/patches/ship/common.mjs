// 自製船樣板共用：斜梯、螺旋槳、舵、會開火的點、沉沒資料。重巡（jp-ca.mjs）與商船（merchant.mjs）都從這裡拿。
import { lerp, METAL, Shapes } from './kit.mjs';
const PI = Math.PI;
// 斜梯：兩根側板加踏板，從 [y, z] 到 [y, z]
export const ladder = (S, x, [y0, z0], [y1, z1]) => { const n = Math.max(3, Math.round(Math.abs(y1 - y0) / 0.42)); for (const d of [-0.36, 0.36]) S.cyl('ladder-side', [x + d, y0 - 0.05, z0], [x + d, y1 + 0.02, z1], 0.06, { seg: 4 }); for (let i = 1; i < n; i++) S.box('ladder-step', [x, y0 + ((y1 - y0) * i) / n - 0.02, z0 + ((z1 - z0) * i) / n], [0.74, 0.05, 0.28], { lod: 0 }); };
// 螺旋槳：槳轂加葉片。葉片照等螺距的扭角（葉根陡、葉尖平）、葉尖收圓，用 20 段會收窄的方塊沿半徑接起來，前後緣再各包一條圓邊，蓋住相鄰兩段的小落差。
// 工具還沒有「沿一條線把斷面接起來」的形狀，有了再換成一整片。R 半徑、n 幾葉、hand 1 右旋／−1 左旋、pitch 螺距是直徑的幾倍
const CHORD = [[0.12, 0.44], [0.3, 0.58], [0.5, 0.7], [0.66, 0.74], [0.78, 0.7], [0.87, 0.59], [0.93, 0.45], [0.97, 0.3], [0.99, 0.17], [1, 0.03]]; // [半徑幾成, 弦長是半徑的幾成]
const CUTS = [0.12, 0.16, 0.2, 0.24, 0.28, 0.33, 0.38, 0.43, 0.49, 0.55, 0.61, 0.67, 0.73, 0.79, 0.84, 0.88, 0.915, 0.945, 0.97, 0.988, 1];
export const propeller = (R, n = 3, hand = 1, pitch = 1.1) => {
  const s = new Shapes(); s.cyl('hub', [0, 0, -0.4], [0, 0, 0.35], R * 0.17, { r1: R * 0.15, seg: 14 }, METAL); s.cyl('cone', [0, 0, 0.35], [0, 0, 0.35 + R * 0.3], R * 0.15, { r1: R * 0.03, seg: 14 }, METAL); const chord = lerp(CHORD);
  for (let k = 0; k < n; k++) { const a = PI / 2 + (k * 2 * PI) / n; const c = [Math.cos(a), Math.sin(a), 0]; const v = [-c[1], c[0], 0];
    const along = (r) => { const t = PI / 2 - Math.atan(pitch / (PI * r)); const st = Math.sin(t) * hand; return [v[0] * st, v[1] * st, Math.cos(t)]; }; // 弦的方向
    const rim = (r, d) => c.map((x, i) => (x * r + (along(r)[i] * d * (chord(r) - 0.03)) / 2) * R); const thick = (r) => R * (0.062 - 0.036 * r);
    for (let i = 1; i < CUTS.length; i++) { const [r0, r1] = [CUTS[i - 1], CUTS[i]]; const m = (r0 + r1) / 2; const Z = along(m); for (const d of [-1, 1]) s.cyl('blade-rim', rim(r0, d), rim(r1, d), thick(r0) * 0.62, { r1: thick(r1) * 0.62, seg: 6 }, METAL);
      const out = chord(r1) <= chord(r0); const [from, to] = out ? [r0, r1] : [r1, r0]; const Y = c.map((x) => (out ? x : -x)); const X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]]; // 方塊的高沿半徑，從寬的一頭往窄的一頭收
      s.box('blade', c.map((x) => x * from * R), [thick(m), (r1 - r0) * R, (chord(from) - 0.03) * R], { taper: 1 - (chord(to) - 0.03) / (chord(from) - 0.03), roll: Math.atan2(X[1], Y[1]), pitch: -Math.asin(Z[1]), yaw: Math.atan2(Z[0], Z[2]) }, METAL); } }
  return s.list.map(({ id, ...x }) => (void id, x));
};
// 沉沒資料：砲塔重心照模型的位置（商船沒有砲塔），其他由 plan 給。相通的艙互相登記；左右兩排離中線一樣遠（讓工具自己算會差 1 公分，左右中雷的結果就不一樣）
export function sinkOf(P) {
  const { physics, compartments, ...s } = P.sink; const X = Math.round(P.hull.wl * 5.45) / 10; const L = P.length / 2;
  const rooms = compartments.map((c) => ({ ...c, ...(c.side !== 'C' && { xM: (c.side === 'S' ? 1 : -1) * (c.xM ?? X) }), to: compartments.filter((q) => q !== c && (c.to.includes(q.id) || q.to.includes(c.id))).map((q) => q.id) }));
  return { schema: 1, kind: 'own', draftM: P.draft, ...s, compartments: rooms, turrets: (P.guns || []).map((t) => ({ id: t.id, at: [0, t.y, t.z], tons: P.gunTons, r: t.r || 2.85 })), physics: { ...physics, zhit: L - 3 } };
}
