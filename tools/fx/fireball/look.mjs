// 替火球拍照：從正面一格一格看進去，記下多熱（自己發的光）、多厚，和光從右、左、上、前面來時各有多亮，還有這一刻往哪裡動。
import { DEPTH, THICK, luma } from '../../../engine/fx/draw/roll.js';
const { exp, max, min, sqrt } = Math;
/** 一張照片有幾樣：熱、厚、右、左、上、前、橫動、直動 */
export const SHOTS = 8;
/** 溫度 → 亮度的對照，和遊戲裡著色器用的是同一條 */
const TAB = 1024, BRIGHT = Float32Array.from({ length: TAB + 1 }, (_, i) => luma(i / TAB * DEPTH));
/** 亮度 → 溫度 @param {number} y */
export function heatOf(y) { let a = 0, b = TAB; while (b - a > 1) { const m = (a + b) >> 1; if (BRIGHT[m] < y) a = m; else b = m; } const d = BRIGHT[b] - BRIGHT[a]; return min(1, (a + (d > 0 ? min(1, max(0, (y - BRIGHT[a]) / d)) : 0)) / TAB); }

/** @param {SharedArrayBuffer} mem @param {{ N: number, f: Float32Array[], at: (n: string) => Float32Array }} g */
export function lookKernels(mem, { N, f, at }) {
  const N2 = N * N, [u, v, w, T, , D] = f, see = at('dx'), glow = at('glow'), out = new Float32Array(mem, mem.byteLength - SHOTS * N2 * 4, SHOTS * N2);
  const run = (/** @type {Float32Array} */ q, /** @type {number} */ o, /** @type {number} */ go, /** @type {number} */ keep) => { let s = 0; const back = new Float32Array(N); for (let i = N - 1, p = o + go * i; i >= 0; i--, p -= go) { back[i] = s; s = (s + q[p]) * keep; } s = 0; for (let i = 0, p = o; i < N; i++, p += go) { const c = q[p]; s = s * keep + c; q[p] = (s + back[i]) * (1 - keep) / (1 + keep); } };
  return {
    /** 火自己照亮旁邊的煙：發光的地方往外暈開。a＝暈多遠（格） */
    glow1(k, a) { const keep = exp(-1 / a[0]); for (let o = k * N2, e = o + N2; o < e; o++) glow[o] = D[o] * BRIGHT[min(TAB, max(0, T[o] / DEPTH * TAB)) | 0]; for (let j = 0; j < N; j++) run(glow, (k * N + j) * N, 1, keep); for (let i = 0; i < N; i++) run(glow, k * N2 + i, N, keep); },
    glow2(j, a) { const keep = exp(-1 / a[0]); for (let i = 0; i < N; i++) run(glow, j * N + i, N2, keep); },
    /** 第 `j` 橫排從前面看進去。a＝多濃（整個盒子）、暈光多亮、盒子變大多快（格／秒，邊上）、上升多快、這一格到下一格幾秒 */
    front(j, a) {
      const [K, shine, grow, lift, dt] = a, c = K / N, H = N / 2;
      for (let i = 0; i < N; i++) {
        let t = 0, y = 0, tau = 0, p = 1, q = 1, lit = 0, mx = 0, my = 0, sum = 0;
        for (let k = N - 1, o = (k * N + j) * N + i; k >= 0; k--, o -= N2) {
          const d = D[o] * c; if (d < 1e-6) { see[o] = 0; continue; } const s = exp(-d), e = p * (1 - s); see[o] = e; tau += d; t = T[o] / DEPTH * TAB; const b = t >= TAB ? BRIGHT[TAB] : BRIGHT[t | 0];
          y += e * (b + shine * glow[o]); const l = exp(-tau) * 0.68 + exp(-tau * 0.22) * 0.32; lit += e * l; mx += e * u[o]; my += e * v[o]; sum += e; p *= s;
        }
        const o = j * N + i, z = sum > 1e-4 ? 1 / sum : 0; out[o] = heatOf(y * z); out[N2 + o] = sqrt(min(1, tau / THICK)); out[5 * N2 + o] = lit * z; out[6 * N2 + o] = z ? (mx * z - (i + 0.5 - H) / H * grow) * dt / N : 0; out[7 * N2 + o] = z ? (my * z - (j + 0.5 - H) / H * grow - lift) * dt / N : 0;
      }
    },
    /** 光從右、從左來：第 `j` 橫排 */
    side(j, a) {
      const c = a[0] / N, R = new Float32Array(N), L = new Float32Array(N), S = new Float32Array(N);
      for (let k = 0; k < N; k++) { let r = 0, l = 0; for (let i = 0, o = (k * N + j) * N, e = o + N - 1; i < N; i++, o++, e--) { const m = N - 1 - i; r += D[e] * c; l += D[o] * c; if (see[e] > 0) R[m] += see[e] * (0.68 * exp(-r) + 0.32 * exp(-r * 0.22)); if (see[o] > 0) { L[i] += see[o] * (0.68 * exp(-l) + 0.32 * exp(-l * 0.22)); S[i] += see[o]; } } }
      for (let i = 0; i < N; i++) { const z = S[i] > 1e-4 ? 1 / S[i] : 0; out[2 * N2 + j * N + i] = R[i] * z; out[3 * N2 + j * N + i] = L[i] * z; }
    },
    /** 光從上面來：第 `i` 直排 */
    over(i, a) {
      const c = a[0] / N, U = new Float32Array(N), S = new Float32Array(N);
      for (let k = 0; k < N; k++) { let t = 0; for (let j = N - 1, o = (k * N + j) * N + i; j >= 0; j--, o -= N) { t += D[o] * c; if (see[o] > 0) { U[j] += see[o] * (0.68 * exp(-t) + 0.32 * exp(-t * 0.22)); S[j] += see[o]; } } }
      for (let j = 0; j < N; j++) out[4 * N2 + j * N + i] = S[j] > 1e-4 ? U[j] / S[j] : 0;
    },
  };
}
