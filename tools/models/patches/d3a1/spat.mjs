// 九九艦爆的固定腳：流線的腿罩、水滴形的輪罩、露出下緣的輪子。
// 樣板的輪罩尾端收成一根尖刺，這一型的尾巴是圓的，所以自己做；尺寸還是讀 plan.mjs 的 gear。
import { add, circle, ease, face, grid, lathe, mix, range, smooth, tube } from '../plane/kit.mjs';
const X = [1, 0, 0]; const Y = [0, 1, 0];
const FOIL = [[0, 0], [0.06, 0.55], [0.2, 0.95], [0.4, 1], [0.7, 0.6], [1, 0.02]];

export function spat(P, M, A, W) {
  const g = P.gear; const c = g.axle; const q = g.pant; const p = (m, t, k = 40) => A.pair(m, smooth(t, k));
  // 腿罩：上端插進機翼 5 公分，下端藏進輪罩
  const top = W.point(g.x, W.frac(g.x, g.z), false)[1] + 0.05; const ring = [...FOIL, ...FOIL.slice(1, -1).reverse().map(([a, b]) => [a, -b])];
  p(M.under, grid(range(0, 1, 5).map((k) => { const L = mix(...g.leg.chord, ease(k)); const [x, y, z] = [mix(g.x, c[0], k), mix(top, c[1] + g.tyre * 0.5, k), mix(g.z, c[2], k)]; return ring.map(([a, b]) => [x + b * L * g.leg.thick, y, z + (a - 0.35) * L]); }), { wrap: true }));
  // 輪罩：前面鈍，最粗在四成處，往後慢慢收，最後 q.round 一段收成橢圓的圓頭。下緣切平，露出輪子
  const blunt = 1 - q.round / q.long; const slim = (t) => (t < 0.38 ? Math.sin((t / 0.38) * Math.PI * 0.5) ** 0.6 : 1 - 0.62 * ease((t - 0.38) / (1 - 0.38)) ** 1.15); const fat = (t) => Math.max(0.004, slim(t) * (t > blunt ? Math.sqrt(Math.max(0, 1 - ((t - blunt) / (1 - blunt)) ** 2)) : 1));
  const at = [0, 0.012, 0.05, 0.12, 0.22, 0.34, 0.46, 0.58, 0.7, 0.8, ...range(blunt, 1, 7).map((t, i, l) => mix(blunt, 1, Math.sin(((i / (l.length - 1)) * Math.PI) / 2)))].sort((a, b) => a - b);
  const rows = at.map((t) => { const k = fat(t); const mid = c[1] + mix(0.02, q.tail, t); return circle([0, 0, 0], X, Y, 1, 24).map(([x, y]) => [c[0] + x * q.half * k, Math.max(mid + y * q.high * k, c[1] - g.tyre * 0.62), c[2] - q.fore + t * q.long]); });
  p(M.under, grid(rows, { wrap: true }), 50); for (const [r, w] of [[rows[0], -1], [rows.at(-1), 1]]) p(M.under, face(r, [0, 0, w]));
  // 輪軸與輪子：大半藏在罩子裡，只看得到下緣
  p(M.under, tube([add(c, X, -q.half * 0.94), add(c, X, q.half * 0.94)], 0.03, 10)); const [R, w] = [g.tyre, g.tyreW / 2];
  p(M.rubber, lathe(c, X, [[-w * 0.55, R * 0.62], [-w * 0.92, R * 0.72], [-w, R * 0.82], [-w * 0.86, R * 0.94], [-w * 0.5, R * 0.992], [-w * 0.2, R], [-w * 0.18, R * 0.977], [w * 0.18, R * 0.977], [w * 0.2, R], [w * 0.5, R * 0.992], [w * 0.86, R * 0.94], [w, R * 0.82], [w * 0.92, R * 0.72], [w * 0.55, R * 0.62]], 36), 35);
  for (const s of [-1, 1]) p(M.hub, lathe(c, [s, 0, 0], [[w * 0.55, R * 0.63], [w * 0.75, R * 0.6], [w * 0.5, R * 0.5], [w * 0.55, R * 0.2], [w * 0.8, R * 0.16], [w * 0.82, 0.0001]], 24), 30);
}
