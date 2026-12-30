// 火球的流體：一個方盒子的氣體，有溫度、燃料、煙，會膨脹、往上浮、捲成一團一團。盒子自己跟著火球變大、往上移，所以每一格都用得到全部的格點。
// 做法是公開的教科書方法：跟著流速往回找（MacCormack 補一次，細節不會糊掉）、多重網格解壓力、渦度補強。離線用，不進遊戲。
import { isMainThread, workerData } from 'node:worker_threads';
import { serve } from './team.mjs';
const { abs, exp, floor, max, min, sqrt } = Math;
/** 欄位：速度三個、溫度、燃料、煙，各有一份暫存；往回找的位移三個；壓力與右手邊；渦度 */
export const FIELD = ['u', 'v', 'w', 'T', 'F', 'D', 'u1', 'v1', 'w1', 'T1', 'F1', 'D1', 'u2', 'v2', 'w2', 'T2', 'F2', 'D2', 'dx', 'dy', 'dz', 'rhs', 'glow', 'tmp'];
const MOVED = 6;
/** 多重網格有幾層、每一層多寬 @param {number} N */
export const levels = N => { const out = [N]; while (out[out.length - 1] % 2 === 0 && out[out.length - 1] > 4) out.push(out[out.length - 1] / 2); return out; };
/** @param {number} N */
export const bytesOf = N => 4 * (N ** 3 * FIELD.length + levels(N).reduce((s, n) => s + 3 * n ** 3, 0));

/** 雜湊與雜訊：整數運算，每台機器都一樣 */
function rough(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 15) >>> 0) / 4294967296; }
const ease = (/** @type {number} */ t) => t * t * t * (t * (t * 6 - 15) + 10);
/** 平滑的雜訊，−1 到 1 */
export function noise(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ s) {
  const i = floor(x), j = floor(y), k = floor(z), a = ease(x - i), b = ease(y - j), c = ease(z - k), g = (/** @type {number} */ p, /** @type {number} */ q, /** @type {number} */ r) => rough(i + p, j + q, k + r, s);
  const l = (/** @type {number} */ p, /** @type {number} */ q, /** @type {number} */ t) => p + (q - p) * t; return 2 * l(l(l(g(0, 0, 0), g(1, 0, 0), a), l(g(0, 1, 0), g(1, 1, 0), a), b), l(l(g(0, 0, 1), g(1, 0, 1), a), l(g(0, 1, 1), g(1, 1, 1), a), b), c) - 1;
}
export function cloud(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ s, /** @type {number} */ oct) { let v = 0, a = 0.55, f = 1; for (let o = 0; o < oct; o++) { v += a * noise(x * f + o * 17.3, y * f + o * 5.1, z * f - o * 9.7, s + o); a *= 0.55; f *= 2.03; } return v; }
/** 沒有源頭的亂流：三個雜訊的旋度 @param {number[]} out */
export function curl(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ s, /** @type {number[]} */ out) {
  const e = 0.08, d = (/** @type {number} */ c, /** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ az) => (noise(x + ax, y + ay, z + az, s + c) - noise(x - ax, y - ay, z - az, s + c)) / (2 * e);
  out[0] = d(2, 0, e, 0) - d(1, 0, 0, e); out[1] = d(0, 0, 0, e) - d(2, e, 0, 0); out[2] = d(1, e, 0, 0) - d(0, 0, e, 0); return out;
}

/** 攪動用的亂流：先算好一塊可以一直重複接下去的，之後查表 */
const WHIRL = 64, TURN = 8; /** @type {Float32Array | null} */ let table = null;
function whirls(/** @type {number} */ s) {
  const M = WHIRL, P = [0, 1, 2].map(c => { const p = new Float32Array(M ** 3), l = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t, q = M / TURN; for (let k = 0; k < M; k++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const I = floor(i / q), J = floor(j / q), K = floor(k / q), a = ease(i / q - I), b = ease(j / q - J), d = ease(k / q - K), g = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => rough((I + x) % TURN, (J + y) % TURN, (K + z) % TURN, s + c); p[(k * M + j) * M + i] = 2 * l(l(l(g(0, 0, 0), g(1, 0, 0), a), l(g(0, 1, 0), g(1, 1, 0), a), b), l(l(g(0, 0, 1), g(1, 0, 1), a), l(g(0, 1, 1), g(1, 1, 1), a), b), d) - 1; } return p; });
  const out = new Float32Array(M ** 3 * 3), at = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => (((k + M) % M) * M + (j + M) % M) * M + (i + M) % M, z = M / TURN / 2;
  for (let k = 0; k < M; k++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const o = at(i, j, k) * 3, d = (/** @type {number} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w) => (P[c][at(i + x, j + y, k + w)] - P[c][at(i - x, j - y, k - w)]) * z; out[o] = d(2, 0, 1, 0) - d(1, 0, 0, 1); out[o + 1] = d(0, 0, 0, 1) - d(2, 1, 0, 0); out[o + 2] = d(1, 1, 0, 0) - d(0, 0, 1, 0); }
  return out;
}

/** 全部的工作。每一件算第 `k` 層 @param {SharedArrayBuffer} mem @param {{ N: number, seed: number }} o */
export function kernels(mem, { N, seed }) {
  const N2 = N * N, N3 = N2 * N, f = FIELD.map((_, i) => new Float32Array(mem, i * N3 * 4, N3)), at = (/** @type {string} */ n) => f[FIELD.indexOf(n)], [u, v, w, T, F, D] = f, dx = at('dx'), dy = at('dy'), dz = at('dz'), rhs = at('rhs'), tmp = at('tmp'), hat = f.slice(MOVED, MOVED * 2), next = f.slice(MOVED * 2, MOVED * 3);
  let off = FIELD.length * N3 * 4; const L = levels(N).map(n => { const c = n ** 3, m = { n, p: new Float32Array(mem, off, c), b: new Float32Array(mem, off + c * 4, c), r: new Float32Array(mem, off + c * 8, c) }; off += c * 12; return m; });
  const top = N - 1.001, V = [0, 0, 0], own = new Float32Array(MOVED);
  /** 六格一起取：回傳左下角的編號，三個方向的份量放在 `G` */
  const G = [0, 0, 0], spot = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => { x = x < 0 ? 0 : x > top ? top : x; y = y < 0 ? 0 : y > top ? top : y; z = z < 0 ? 0 : z > top ? top : z; const i = x | 0, j = y | 0, k = z | 0; G[0] = x - i; G[1] = y - j; G[2] = z - k; return (k * N + j) * N + i; };
  const tri = (/** @type {Float32Array} */ q, /** @type {number} */ o, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c) => { const p = o + N2, x0 = q[o] + (q[o + 1] - q[o]) * a, x1 = q[o + N] + (q[o + N + 1] - q[o + N]) * a, x2 = q[p] + (q[p + 1] - q[p]) * a, x3 = q[p + N] + (q[p + N + 1] - q[p + N]) * a, y0 = x0 + (x1 - x0) * b, y1 = x2 + (x3 - x2) * b; return y0 + (y1 - y0) * c; };
  /** 離中心半個盒子的那一面上，球外面的壓力（合計是 1 的時候） */
  const edge = (/** @type {number} */ s, /** @type {number} */ t) => 1 / (4 * Math.PI * sqrt(N * N / 4 + s * s + t * t));
  const M = WHIRL, whirl = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => {
    const W = table ??= whirls(seed + 200), q = M / TURN; x *= q; y *= q; z *= q; const i = floor(x), j = floor(y), k = floor(z), a = x - i, b = y - j, c = z - k, i0 = i & M - 1, i1 = i + 1 & M - 1, j0 = (j & M - 1) * M, j1 = (j + 1 & M - 1) * M, k0 = (k & M - 1) * M * M, k1 = (k + 1 & M - 1) * M * M;
    for (let e = 0; e < 3; e++) { const g = (/** @type {number} */ I, /** @type {number} */ J, /** @type {number} */ K) => W[(K + J + I) * 3 + e], y0 = (g(i0, j0, k0) * (1 - a) + g(i1, j0, k0) * a) * (1 - b) + (g(i0, j1, k0) * (1 - a) + g(i1, j1, k0) * a) * b, y1 = (g(i0, j0, k1) * (1 - a) + g(i1, j0, k1) * a) * (1 - b) + (g(i0, j1, k1) * (1 - a) + g(i1, j1, k1) * a) * b; V[e] = y0 * (1 - c) + y1 * c; }
  };
  return {
    /** 開場：一團不規則的熱氣。a＝半徑（盒子的幾成）、凹凸多大、凹凸多細、溫度、亂流多快、亂流多細、往上的初速、幾團 */
    seed(k, a) {
      const [R, lump, fine, hot, swirl, eddy, up, blobs, spread] = a;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const o = (k * N + j) * N + i, x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, z = (k + 0.5) / N * 2 - 1; let d = 1e9;
        for (let b = 0; b < blobs; b++) { const s = b ? spread * R : 0, r = b ? R * (0.45 + 0.4 * rough(b, 1, 0, seed)) : R, X = x - s * (rough(b, 2, 0, seed) * 2 - 1), Y = y - s * (rough(b, 3, 0, seed) * 1.6 - 0.8), Z = z - s * (rough(b, 4, 0, seed) * 2 - 1); d = min(d, (sqrt(X * X + Y * Y + Z * Z) - r) / R); }
        const c = cloud(x / R * fine, y / R * fine, z / R * fine, seed, 4), e = d + lump * c, m = min(1, max(0, 0.5 - e * 9)); D[o] = m; T[o] = min(1, max(0, 1.4 - max(0, e) * 5)) * hot * (1 + 0.12 * c); /* 熱的範圍比煙大一圈：一開始表面不會有一層冷皮 */ F[o] = m * min(1, max(0, 0.62 + 0.9 * cloud(x / R * fine * 1.3 + 7, y / R * fine * 1.3, z / R * fine * 1.3, seed + 31, 3)));
        curl(x / R * eddy, y / R * eddy, z / R * eddy, seed + 60, V); const b = exp(-max(0, d) * 3); u[o] = V[0] * swirl * b; v[o] = V[1] * swirl * b + up * m; w[o] = V[2] * swirl * b;
      }
    },
    /** 往回找：每格的氣體是從哪裡來的（單位是格）。中點法。a＝dt／一格多寬、盒子變大的速度（每秒幾格，在邊上）、盒子上升 */
    trace(k, a) {
      const [q, grow, lift] = a, H = N / 2; let most = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const o = (k * N + j) * N + i, gx = (i + 0.5 - H) / H * grow, gy = (j + 0.5 - H) / H * grow + lift, gz = (k + 0.5 - H) / H * grow, X = (u[o] - gx) * q, Y = (v[o] - gy) * q, Z = (w[o] - gz) * q, g = spot(i - X / 2, j - Y / 2, k - Z / 2), [p, r, s] = G;
        dx[o] = (tri(u, g, p, r, s) - gx) * q; dy[o] = (tri(v, g, p, r, s) - gy) * q; dz[o] = (tri(w, g, p, r, s) - gz) * q; most = max(most, abs(X), abs(Y), abs(Z));
      } return most;
    },
    move1(k) { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (k * N + j) * N + i, g = spot(i - dx[o], j - dy[o], k - dz[o]), a = G[0], b = G[1], c = G[2]; for (let q = 0; q < MOVED; q++) hat[q][o] = tri(f[q], g, a, b, c); } },
    /** 補回第一次糊掉的，再夾在旁邊八格的最大最小之間。沒有煙的地方不用補 */
    move2(k) {
      const hD = hat[5], hT = hat[3];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const o = (k * N + j) * N + i, x = i + dx[o], y = j + dy[o], z = k + dz[o];
        if ((hD[o] < 1e-4 && hT[o] < 1e-4 && D[o] < 1e-4) || x <= 0 || x >= top || y <= 0 || y >= top || z <= 0 || z >= top) { for (let q = 0; q < MOVED; q++) next[q][o] = hat[q][o]; continue; }
        const g1 = spot(x, y, z), a = G[0], b = G[1], c = G[2], g = spot(i - dx[o], j - dy[o], k - dz[o]), p = g + N2;
        for (let q = 0; q < MOVED; q++) {
          const src = f[q], h = hat[q], r = h[o] + (q < 3 ? 0.32 : 0.5) * (src[o] - tri(h, g1, a, b, c)); let lo = src[g], hi = lo;
          for (let e = 1; e < 8; e++) { const s = src[(e & 4 ? p : g) + (e & 1) + (e & 2 ? N : 0)]; if (s < lo) lo = s; else if (s > hi) hi = s; }
          next[q][o] = r < lo || r > hi ? h[o] : r;
        }
      }
    },
    keep(k) { for (let q = 0; q < MOVED; q++) f[q].set(next[q].subarray(k * N2, (k + 1) * N2), k * N2); },
    /** 燒、冷、浮、攪、膨脹（寫進 rhs，還沒除格寬）。a＝dt、燒多快、燒出多少熱、冷多快（輻射）、冷多快（一般）、浮力、表面多冷幾倍、膨脹、攪動、攪多細、一格多寬、煙散多快、第幾秒、盒子半寬、盒子高度、重量 */
    burn(k, a) {
      const [dt, rate, heat, rad, cool, lift, skin, push, stir, eddy, , thin, t, half, high, weigh] = a, far = max(2, N / 24 | 0), deep = max(4, N / 8 | 0), D0 = next[5];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const o = (k * N + j) * N + i, d = D[o]; if (d < 1e-4 && T[o] < 1e-4) { rhs[o] = 0; continue; }
        let tt = T[o]; const air = min(1, max(0, (1 - d) * 1.6 + 0.25)), b = min(F[o], F[o] * rate * dt * (tt > 0.12 ? 1 : 0) * air); F[o] -= b; tt += b * heat;
        // 露在外面的冷得快、包在裡面的保溫：看六個方向隔一小段、隔一大段還有沒有煙（一大段＝核心比外緣熱）
        const round = (/** @type {number} */ r) => { const e = N - 1; return max(0, 1 - (D0[o + min(r, e - i)] + D0[o - min(r, i)] + D0[o + min(r, e - j) * N] + D0[o - min(r, j) * N] + D0[o + min(r, e - k) * N2] + D0[o - min(r, k) * N2]) / 6); }, bare = 1 + skin * (0.5 * round(far) ** 1.5 + 0.7 * round(deep) ** 1.5); tt /= (1 + 3 * rad * dt * tt * tt * tt) ** (1 / 3); tt *= exp(-cool * dt * bare); T[o] = tt; D[o] = d * exp(-thin * dt);
        v[o] += dt * (lift * tt - weigh * d); rhs[o] = push * min(1, d * 1.4) * (0.45 + 0.9 * F[o]) + b / dt * 0.25 * (push > 0 ? 1 : 0.4);
        if (stir > 0 && d > 0.02) { const X = ((i + 0.5) / N * 2 - 1) * half * eddy, Y = (((j + 0.5) / N * 2 - 1) * half + high) * eddy, Z = ((k + 0.5) / N * 2 - 1) * half * eddy; whirl(X, Y - t * 0.7, Z + t * 1.3); const s = stir * dt * min(1, d) * min(1, tt * 1.5 + 0.2); u[o] += V[0] * s; v[o] += V[1] * s; w[o] += V[2] * s; }
      }
    },
    /** 只濾掉一格正、一格負的假波（壓力看不到它，不濾會沿著格子長出梳齒）。`next` 還留著剛搬完的速度。a＝多用力 */
    comb(k, a) {
      const e = a[0] / 16; if (k < 2 || k > N - 3) return;
      for (let q = 0; q < 3; q++) { const s = next[q], to = f[q]; for (let j = 2; j < N - 2; j++) for (let i = 2, o = (k * N + j) * N + 2; i < N - 2; i++, o++) to[o] -= e * (18 * s[o] - 4 * (s[o - 1] + s[o + 1] + s[o - N] + s[o + N] + s[o - N2] + s[o + N2]) + s[o - 2] + s[o + 2] + s[o - 2 * N] + s[o + 2 * N] + s[o - 2 * N2] + s[o + 2 * N2]); }
    },
    /** 渦度：先算大小放進 dx…dz 與 tmp */
    spin1(k) {
      if (k < 1 || k > N - 2) { for (const q of [dx, dy, dz, tmp]) q.fill(0, k * N2, (k + 1) * N2); return; }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (k * N + j) * N + i; if (!i || !j || i === N - 1 || j === N - 1) { dx[o] = dy[o] = dz[o] = tmp[o] = 0; continue; } const x = (w[o + N] - w[o - N] - v[o + N2] + v[o - N2]) / 2, y = (u[o + N2] - u[o - N2] - w[o + 1] + w[o - 1]) / 2, z = (v[o + 1] - v[o - 1] - u[o + N] + u[o - N]) / 2; dx[o] = x; dy[o] = y; dz[o] = z; tmp[o] = sqrt(x * x + y * y + z * z); }
    },
    spin2(k, a) {
      if (k < 1 || k > N - 2) return; const e = a[0];
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const o = (k * N + j) * N + i; if (D[o] < 0.02) continue; const x = tmp[o + 1] - tmp[o - 1], y = tmp[o + N] - tmp[o - N], z = tmp[o + N2] - tmp[o - N2], l = sqrt(x * x + y * y + z * z); if (l < 1e-7) continue; const s = e / l; u[o] += s * (y * dz[o] - z * dy[o]); v[o] += s * (z * dx[o] - x * dz[o]); w[o] += s * (x * dy[o] - y * dx[o]); }
    },
    /** 右手邊：該有的發散減掉現在的，回傳這一層的合計。a＝一格多寬 */
    need(k, a) {
      const h = a[0], b = L[0].b; let all = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (k * N + j) * N + i, x0 = i ? u[o - 1] : u[o], x1 = i < N - 1 ? u[o + 1] : u[o], y0 = j ? v[o - N] : v[o], y1 = j < N - 1 ? v[o + N] : v[o], z0 = k ? w[o - N2] : w[o], z1 = k < N - 1 ? w[o + N2] : w[o]; b[o] = -((x1 - x0 + y1 - y0 + z1 - z0) / 2 - rhs[o] * h); all += b[o]; } return all;
    },
    /** 盒子邊上的壓力照「球外面」的公式給，不是零；給零的話氣體會往六個面的正中央衝，火球變成十字。a＝全部的右手邊合計 */
    rim(k, a) {
      const b = L[0].b, e = N - 1, B = a[0] * 2; for (let j = 0; j < N; j++) { const y = j + 0.5 - N / 2, z = k + 0.5 - N / 2, step = k && k < e && j && j < e ? e : 1; for (let i = 0; i < N; i += step) { const o = (k * N + j) * N + i, x = i + 0.5 - N / 2; if (!i || i === e) b[o] += B * edge(y, z); if (!j || j === e) b[o] += B * edge(x, z); if (!k || k === e) b[o] += B * edge(x, y); } }
    },
    /** 鬆弛一種顏色。a＝第幾層、顏色 */
    relax(k, a) {
      const { n, p, b } = L[a[0]], n2 = n * n, e = n - 1;
      for (let j = 0; j < n; j++) for (let i = (a[1] + j + k) & 1, o = (k * n + j) * n + i; i < n; i += 2, o += 2) { let s = b[o], d = 6; if (i) s += p[o - 1]; else d++; if (i < e) s += p[o + 1]; else d++; if (j) s += p[o - n]; else d++; if (j < e) s += p[o + n]; else d++; if (k) s += p[o - n2]; else d++; if (k < e) s += p[o + n2]; else d++; p[o] = s / d; }
    },
    left(k, a) {
      const { n, p, b, r } = L[a[0]], n2 = n * n, e = n - 1;
      for (let j = 0; j < n; j++) for (let i = 0, o = (k * n + j) * n; i < n; i++, o++) { let s = b[o], d = 6; if (i) s += p[o - 1]; else d++; if (i < e) s += p[o + 1]; else d++; if (j) s += p[o - n]; else d++; if (j < e) s += p[o + n]; else d++; if (k) s += p[o - n2]; else d++; if (k < e) s += p[o + n2]; else d++; r[o] = s - p[o] * d; }
    },
    down(k, a) { const { n, r } = L[a[0]], C = L[a[0] + 1], m = C.n, n2 = n * n; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const o = (k * m + j) * m + i, q = (2 * k * n + 2 * j) * n + 2 * i; C.b[o] = (r[q] + r[q + 1] + r[q + n] + r[q + n + 1] + r[q + n2] + r[q + n2 + 1] + r[q + n2 + n] + r[q + n2 + n + 1]) / 2; C.p[o] = 0; } },
    up(k, a) {
      const { n, p } = L[a[0]], { n: m, p: q } = L[a[0] + 1], m2 = m * m, K = k >> 1, sk = k & 1 ? 1 : -1, g = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => x < 0 || y < 0 || z < 0 || x >= m || y >= m || z >= m ? 0 : q[z * m2 + y * m + x];
      for (let j = 0; j < n; j++) { const J = j >> 1, sj = j & 1 ? 1 : -1; for (let i = 0; i < n; i++) { const I = i >> 1, si = i & 1 ? 1 : -1; p[(k * n + j) * n + i] += (27 * g(I, J, K) + 9 * (g(I + si, J, K) + g(I, J + sj, K) + g(I, J, K + sk)) + 3 * (g(I + si, J + sj, K) + g(I + si, J, K + sk) + g(I, J + sj, K + sk)) + g(I + si, J + sj, K + sk)) / 64; } }
    },
    /** 扣掉壓力的坡度。回傳這一層最快的。a＝和 `rim` 同一個合計 */
    fix(k, a) {
      const p = L[0].p, B = a[0] * 2, R = (/** @type {number} */ s, /** @type {number} */ t) => B * edge(s + 0.5 - N / 2, t + 0.5 - N / 2); let most = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (k * N + j) * N + i, c = p[o]; u[o] -= ((i < N - 1 ? p[o + 1] : R(j, k) - c) - (i ? p[o - 1] : R(j, k) - c)) / 2; v[o] -= ((j < N - 1 ? p[o + N] : R(i, k) - c) - (j ? p[o - N] : R(i, k) - c)) / 2; w[o] -= ((k < N - 1 ? p[o + N2] : R(i, j) - c) - (k ? p[o - N2] : R(i, j) - c)) / 2; most = max(most, abs(u[o]), abs(v[o]), abs(w[o])); } return most;
    },
    /** 這一層的煙伸到多遠（盒子的幾成）。a＝問哪一邊：0 橫的、1 最高、2 最低 */
    span(k, a) {
      const kind = a[0]; let s = kind ? -1 : 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (D[(k * N + j) * N + i] > 0.06) { const x = kind ? ((j + 0.5) / N * 2 - 1) * (kind === 1 ? 1 : -1) : abs((i + 0.5) / N * 2 - 1); if (x > s) s = x; } return s;
    },
    ...look(mem, { N, f, at }),
  };
}
/** 拍照要用的工作；寫在 `look.mjs`，由下面塞進來，兩邊用同一群執行緒 @type {any} */
let look = () => ({});
export const useLook = (/** @type {any} */ l) => { look = l; };
if (!isMainThread && workerData?.extra?.fireball) { const { lookKernels } = await import('./look.mjs'); useLook(lookKernels); serve(workerData, kernels); }
