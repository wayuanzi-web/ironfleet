// 二一型和樣板不一樣的四個零件：下巴的化油器進氣口、每邊一根的集合排氣管、藏在前緣裡的短砲管、座艙罩後段裡的歸航天線環。
import { add, curve, ease, face, grid, lathe, mix, range, smooth, sub, tube, unit } from '../plane/kit.mjs';
import { cowl as cowl0, trim as trim0 } from '../plane/parts.mjs';

// 引擎罩照樣板；下巴另外貼一個往前開口的扁斗，前面平、後面收進罩裡
export function cowl(P, M, A) {
  cowl0(P, { ...M, lining: M.black }, A); const c = P.chin; // 罩子裡面和外面一樣黑
  const R = curve(P.cowl.rows.map((r) => [r[0], r[2]])); const { uv } = P; const deep = (z) => c.drop * (1 - ease((z - mix(c.z0, c.z1, 0.45)) / ((c.z1 - c.z0) * 0.55)));
  // 一圈的下半：x 從左到右，貼著罩子的邊往裡沉 2 公分，中間往下鼓。k 往內縮（開口的內壁）
  const row = (z, k = 0) => range(-1, 1, 16).map((t) => { const x = Math.sin((t * Math.PI) / 2) * (c.half - k); const base = -Math.sqrt(R(z) ** 2 - x * x) + 0.02; const u = Math.abs(x) / (c.half - k); return [x, base - (0.02 + deep(z) - k) * (1 - u ** 3.4) ** (1 / 2.4), z]; });
  const zs = [0.008, 0.02, 0.09, 0.17, 0.25, 0.32, 0.38, 0.44, 0.5].map((d) => c.z0 + d).filter((z) => z < c.z1); const skin = grid([...zs, c.z1].map((z, i) => row(z, i ? 0 : 0.004).map((p) => [...p, ...uv(p[0] >= 0 ? 'fusR' : 'fusL', z, P.under + Math.abs(p[0]) * 0.4)])));
  A.air(M.skin, smooth(skin, 45), 'nose'); A.air(M.black, smooth(grid([[0.008, 0.004], [0, 0.01], [0.006, 0.017], [0.16, 0.02]].map(([d, k]) => row(c.z0 + d, k)), { flip: true }), 60), 'nose'); A.air(M.dark, face(row(c.z0 + 0.15, 0.018), [0, 0, -1]), 'nose');
}

// 集合排氣管：從最下面那片風門底下出來，貼著機身往後，出口斜切
export function stubs(P, M, A, F) {
  const { a, r, from, to } = P.pipe; const on = (z, off) => { const q = Math.max(z, P.front + 0.015); const e = 0.02; const s = F.ring(q, a); const [p, w] = [F.ring(q, a - e), F.ring(q, a + e)]; const n = unit([w[1] - p[1], -(w[0] - p[0]), 0]); return [s[0] + n[0] * off, s[1] + n[1] * off, z]; };
  const L = to - from; const path = [[0, -0.1], [0.28, -0.062], [0.44, -0.012], [0.62, 0.038], [0.8, 0.057], [1, 0.063]].map(([t, off]) => on(from + L * t, off)); A.pair(M.burnt, smooth(tube(path, [r * 0.95, r, r, r, r * 0.98], 16, { caps: false }), 50), 'body');
  const ax = unit(sub(path.at(-1), path.at(-2))); A.pair(M.black, smooth(lathe(path.at(-1), ax.map((x) => -x), [[0, r * 0.98], [0.002, r * 0.86], [0.16, r * 0.84], [0.16, 0.0001]], 16), 40), 'body'); A.pair(M.burnt, smooth(lathe(add(path.at(-1), ax, -0.03), ax, [[0, r * 0.98], [0.006, r * 1.09], [0.02, r * 1.09], [0.026, r * 0.98]], 16), 40), 'body'); // 出口的箍
}

// 機砲：前緣上一個小圓孔，砲管不伸出來；其餘（空速管、燈、天線）照樣板
export function trim(P, M, A, W) {
  trim0({ ...P, guns: { ...P.guns, wing: [] } }, M, A, W); const g = P.guns.wing; const z0 = W.le(g.x);
  A.pair(M.skinPlain, smooth(lathe([g.x, g.y, z0 - 0.006], [0, 0, 1], [[0.05, 0.026], [0.002, 0.027], [0, 0.032], [0.004, 0.037], [0.06, 0.046]], 16), 50)); A.pair(M.gun, smooth(lathe([g.x, g.y, g.z + 0.006], [0, 0, 1], [[0.03, 0.011], [0, 0.0115], [0, 0.019], [0.12, 0.02]], 14), 40)); A.pair(M.black, smooth(lathe([g.x, g.y, g.z + 0.03], [0, 0, -1], [[0, 0.0001], [0, 0.027]], 12), 20));
  const { at, r } = P.loop; const ring = range(0, 2 * Math.PI, 24).map((t) => [0, at[1] + Math.sin(t) * r, at[2] + Math.cos(t) * r]); A.air(M.black, smooth(tube(ring, 0.012, 8, { caps: false }), 60), 'body'); A.air(M.black, smooth(tube([[0, at[1] - r, at[2]], [0, P.cockpit.sill - 0.03, at[2]]], 0.02, 10), 40), 'body');
}
