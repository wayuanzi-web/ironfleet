// 煙團的明暗圖：載入時用程式堆小球算出幾團立體的「花椰菜」，再從六個方向各照一次光記下來。畫的時候太陽、天光、火光從哪邊來，亮的就是哪一邊。
// 只算一次、每次都一樣、不下載。純計算，不碰畫面。
import { stream } from '../rand.js';
/** 幾團、排成幾行幾列、每團多寬（點）、多深（層） */
export const TILES = 8, COLS = 4, LINES = 2, SIDE = 128, DEEP = 64;
export const WIDE = COLS * SIDE, HIGH = LINES * SIDE;
/** 厚度存成 0–255 時，255 是多厚 */
export const THICK = 6;
const { exp, floor, max, min, round, sqrt } = Math;

/** 一團：大球上長小球，小球上再長更小的。每格記多濃（0–255） @param {number} seed @param {Uint8Array} den */
function clump(seed, den) {
  const r = stream(seed), H = SIDE / 2; den.fill(0);
  /** @param {number} x @param {number} y @param {number} z @param {number} R @param {number} most */
  const put = (x, y, z, R, most) => {
    const cx = (x + 1) * H, cy = (y + 1) * H, cz = (z + 1) * DEEP / 2, rr = R * H, rz = R * DEEP / 2;
    for (let k = max(1, floor(cz - rz)); k <= min(DEEP - 2, cz + rz); k++) for (let j = max(1, floor(cy - rr)); j <= min(SIDE - 2, cy + rr); j++) {
      const dz = (k - cz) / rz, dy = (j - cy) / rr, q = 1 - dz * dz - dy * dy; if (q <= 0) continue; const half = sqrt(q) * rr;
      for (let i = max(1, floor(cx - half)), o = (k * SIDE + j) * SIDE + i, e = min(SIDE - 2, cx + half); i <= e; i++, o++) { const dx = (i - cx) / rr, d = q - dx * dx, v = d <= 0 ? 0 : min(1, d * 2.6) * most; if (v > den[o]) den[o] = v; }
    }
  };
  /** 往外長一圈小的 @param {number} x @param {number} y @param {number} z @param {number} R @param {number} left */
  const grow = (x, y, z, R, left) => {
    put(x, y, z, R, 150 + 105 * r()); if (!left) return; const n = left > 1 ? 11 : 9;
    for (let i = 0; i < n; i++) {
      const c = r() * 2 - 1, a = r() * 6.2832, s = sqrt(1 - c * c), k = R * (0.72 + 0.2 * r()), q = R * (0.34 + 0.22 * r()), X = x + Math.cos(a) * s * k, Y = y + Math.sin(a) * s * k, Z = z + c * k, l = sqrt(X * X + Y * Y + Z * Z); if (l + q > 0.95) continue;
      grow(X, Y, Z, q, left - 1);
    }
  };
  for (let i = 0; i < 7; i++) { const a = (i + r() * 0.8) / 7 * 6.2832, k = i ? 0.26 + 0.2 * r() : 0, R = 0.3 + 0.15 * r(); grow(Math.cos(a) * k, Math.sin(a) * k, (r() - 0.5) * 0.5, min(R, 0.93 - k), 2); }
}

/** 光穿過一格剩多少：一條直直進來的，一條在裡面彈來彈去、走得比較遠的 */
const STEP = 0.16, TO = 1 / 255, LUT = Array.from({ length: 256 }, (_, d) => [exp(-d * TO * STEP), exp(-d * TO * STEP * 0.22)]);
/** 兩張圖的位元組。A：光從右、上、前面來各有多亮，厚度；B：從左、下、後面來，和「縫有多深」（火從縫裡透出來） @returns {{ a: Uint8Array, b: Uint8Array }} */
export function bake() {
  const a = new Uint8Array(WIDE * HIGH * 4), b = new Uint8Array(WIDE * HIGH * 4), N = SIDE * SIDE, den = new Uint8Array(N * DEEP), w = new Float32Array(N * DEEP), T1 = Float32Array.from(LUT, v => v[0]), T2 = Float32Array.from(LUT, v => v[1]), sum = new Float32Array(N), tau = new Float32Array(N), vis = new Float32Array(N), P = new Float32Array(N), Q = new Float32Array(N);
  for (let t = 0; t < TILES; t++) {
    clump(1013 * t + 7, den); tau.fill(0); vis.fill(1); w.fill(0);
    // 從前面看進去，每一格佔多少份
    for (let k = DEEP - 1; k >= 0; k--) for (let i = 0, o = k * N; i < N; i++, o++) { const d = den[o]; if (!d) continue; const v = vis[i]; w[o] = v * (1 - T1[d] ** 2); vis[i] = v * T1[d] ** 2; tau[i] += d * TO * STEP; }
    const ox = t % COLS * SIDE, oy = floor(t / COLS) * SIDE;
    /** 沿一個軸走一遍：`n` 格、一格跳 `go`，另外兩軸由 `at` 給起點 @param {number} n @param {number} go @param {number} cu @param {number} su @param {number} cv @param {number} sv @param {number} base */
    const sweep = (n, go, cu, su, cv, sv, base) => {
      sum.fill(0);
      for (let v = 0; v < cv; v++) for (let u = 0; u < cu; u++) { let o = base + u * su + v * sv, p = 1, q = 1; for (let i = 0; i < n; i++, o += go) { const d = den[o]; if (!d) continue; p *= T1[d]; q *= T2[d]; const s = w[o]; if (s > 0.002) sum[o % N] += s * (0.68 * p + 0.32 * q); } }
    };
    /** @param {Uint8Array} out @param {number} ch */
    const save = (out, ch) => {
      P.fill(0); for (let i = 0; i < N; i++) { const s = 1 - vis[i]; P[i] = s > 0.02 ? sum[i] / s : -1; }
      // 沒有煙的地方抄旁邊的，放大時邊上才不會有一圈黑
      for (let pass = 0; pass < 6; pass++) { Q.set(P); for (let i = SIDE + 1; i < N - SIDE - 1; i++) if (P[i] < 0) { let s = 0, n = 0; for (const d of [-1, 1, -SIDE, SIDE]) if (P[i + d] >= 0) { s += P[i + d]; n++; } if (n) Q[i] = s / n; } P.set(Q); }
      for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const v = P[j * SIDE + i]; out[((oy + j) * WIDE + ox + i) * 4 + ch] = round(255 * min(1, v < 0 ? 0.6 : v)); }
    };
    const Z = N, Y = SIDE, X = 1;
    sweep(SIDE, -X, SIDE, Y, DEEP, Z, SIDE - 1); save(a, 0); sweep(SIDE, -Y, SIDE, X, DEEP, Z, (SIDE - 1) * Y); save(a, 1); sweep(DEEP, -Z, SIDE, X, SIDE, Y, (DEEP - 1) * Z); save(a, 2); const front = P.slice();
    sweep(SIDE, X, SIDE, Y, DEEP, Z, 0); save(b, 0); sweep(SIDE, Y, SIDE, X, DEEP, Z, 0); save(b, 1); sweep(DEEP, Z, SIDE, X, SIDE, Y, 0); save(b, 2);
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const o = ((oy + j) * WIDE + ox + i) * 4, p = j * SIDE + i, side = (a[o] + a[o + 1] + b[o] + b[o + 1]) / 1020; a[o + 3] = round(255 * sqrt(min(1, tau[p] / THICK))); b[o + 3] = round(255 * max(0, min(1, 1.45 - 0.75 * max(0, front[p]) - 0.9 * side))); }
  }
  return { a, b };
}
