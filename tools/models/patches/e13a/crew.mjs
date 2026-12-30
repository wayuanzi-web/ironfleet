// 三人座的中間那一個位子（偵察員，朝前坐）：座椅、圖板、方位儀、無線電；從外面看的一份加一個人。前座與後座照樣板。
import { box, circle, grid, lathe, plate, range, smooth, tube } from '../plane/kit.mjs';
import { cockpit, outside } from '../plane/seat.mjs';
const [X, Y, Z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

function seat(P, F, p, M) {
  const z = P.middle.z; const y = 0.16; const floor = P.cockpit.floor + 0.02; const wall = (q, h) => F.halfAt(q, h) - 0.012;
  const back = [[-0.19, y, z + 0.2], [0.19, y, z + 0.2], [0.18, y + 0.4, z + 0.27], [0.12, y + 0.47, z + 0.285], [-0.12, y + 0.47, z + 0.285], [-0.18, y + 0.4, z + 0.27]]; p(M.cabin, plate(back, [0, 0.15, -1], 0.005, [circle([0, y + 0.3, z + 0.253], X, [0, 0.985, 0.172], 0.05, 12)])); p(M.cabin, box([0, y - 0.01, z], [0.39, 0.012, 0.4], { bevel: 0.004 })); p(M.leather, box([0, y + 0.03, z - 0.01], [0.35, 0.055, 0.36], { bevel: 0.022 }));
  for (const s of [-1, 1]) { p(M.cabin, tube([[s * 0.16, floor, z - 0.12], [s * 0.16, y, z + 0.1]], 0.013, 8)); p(M.cabin, tube([[s * 0.16, floor, z + 0.24], [s * 0.16, y, z - 0.1]], 0.013, 8)); const belt = [[s * 0.1, y + 0.44, z + 0.262], [s * 0.095, y + 0.2, z + 0.215], [s * 0.08, y + 0.075, z + 0.13], [s * 0.03, y + 0.066, z - 0.02]]; const strip = grid(belt.map(([a, b, c]) => [[a - 0.02, b, c], [a + 0.02, b, c]])); p(M.canvas, [...strip, ...strip.map(([a, b, c]) => [a, c, b])], 60); }
  // 前面的圖板與夾在上面的紙、左邊的方位儀、右邊的無線電
  const t = z - 0.46; p(M.cabin, box([0, 0.36, t], [0.6, 0.014, 0.26], { bevel: 0.004 })); p(M.white, box([-0.05, 0.369, t + 0.01], [0.3, 0.003, 0.2])); p(M.black, box([0.2, 0.372, t], [0.13, 0.01, 0.018])); for (const s of [-1, 1]) p(M.cabin, box([s * (0.3 + wall(t, 0.36)) / 2, 0.36, t], [wall(t, 0.36) - 0.28, 0.02, 0.05]));
  const dial = -(P.middle.dial ?? 0.36); p(M.black, lathe([dial, 0.5, z - 0.16], Y, [[0, 0.0001], [0, 0.06], [0.03, 0.06], [0.034, 0.05], [0.034, 0.0001]], 20)); p(M.bare, tube([[-wall(z - 0.16, 0.45), 0.45, z - 0.16], [dial, 0.45, z - 0.16], [dial, 0.5, z - 0.16]], 0.009, 7));
  const w = wall(z + 0.05, 0.2); p(M.black, box([w - 0.08, 0.2, z + 0.02], [0.13, 0.26, 0.34], { bevel: 0.012 })); for (const [a, b, r] of [[-0.08, 0.26, 0.022], [0.02, 0.26, 0.022], [0.1, 0.26, 0.014], [-0.04, 0.16, 0.016], [0.07, 0.16, 0.016]]) p(M.gun, lathe([w - 0.146, b, z + 0.02 + a], [-1, 0, 0], [[0, r], [0.016, r * 0.9], [0.019, 0.0001]], 12), 30);
}
function observer(P, p, M) {
  const z = P.middle.z; const y = 0.05; const ball = (c, [a, b, d], n = 14) => lathe([0, 0, 0], Y, range(-1, 1, 9).map((t) => [Math.sin((t * Math.PI) / 2), Math.max(0.0002, Math.cos((t * Math.PI) / 2))]), n).map((t) => t.map((v) => [c[0] + v[0] * a, c[1] + v[1] * b, c[2] + v[2] * d, 0, 0, 0, 0, 0])); const h = [0, y + 0.85, z - 0.04];
  p(M.leather, ball([h[0], h[1] + 0.012, h[2] + 0.012], [0.094, 0.13, 0.112]), 70); p(M.face, ball([h[0], h[1] - 0.025, h[2] - 0.028], [0.07, 0.09, 0.082], 12), 70); for (const s of [-1, 1]) p(M.gun, box([s * 0.034, h[1] + 0.018, h[2] - 0.094], [0.056, 0.044, 0.03], { bevel: 0.012 })); p(M.white, lathe([0, y + 0.7, z - 0.02], Y, [[0, 0.1], [0.025, 0.098], [0.05, 0.075], [0.055, 0.05]], 14), 60);
  p(M.canvas, grid([[0.2, 0.2, 0.13], [0.42, 0.21, 0.135], [0.57, 0.215, 0.12], [0.65, 0.18, 0.1], [0.705, 0.1, 0.075], [0.718, 0.0002, 0.0002]].map(([q, a, b]) => circle([0, 0, 0], X, Z, 1, 14).map((v) => [v[0] * a, y + q, z + 0.03 + v[2] * b])), { wrap: true, flip: true }), 60); for (const s of [-1, 1]) p(M.canvas, tube([[s * 0.19, y + 0.6, z + 0.03], [s * 0.26, y + 0.43, z - 0.06], [s * 0.2, y + 0.36, z - 0.24], [s * 0.1, y + 0.36, z - 0.38]], [0.06, 0.055, 0.045, 0.035], 10), 60); p(M.canvas, box([0, y + 0.17, z - 0.14], [0.36, 0.14, 0.5], { bevel: 0.05 }), 50);
}
export function cockpit3(P, M, A, F) { cockpit(P, M, A, F); const part = A.node('cockpit'); seat(P, F, (m, t, k = 38) => part.put(m, smooth(t, k)), M); }
export function outside3(P, M, A, F) { outside(P, M, A, F); const part = A.node('fine'); observer(P, (m, t, k = 38) => part.put(m, smooth(t, k)), M); }
