// 粒子池：出生時寫一次，之後位置、大小、濃淡都用公式照「現在是第幾秒」算，所以畫面快慢、停住、跳格都一樣。純計算，不碰畫面。
// 四格池子各有名額，滿了先讓不重要、快結束的；玩家自己打的有保留的一格，別人不能佔。
/** 種類：團塊（煙、火、塵、霧）、光暈、火星、硬碎片、薄殼、水、光柱 */
export const KIND = { puff: 0, glow: 1, spark: 2, chip: 3, shell: 4, water: 5, beam: 6 };
/** 池子的分法（完整版 4000 片）：玩家自己的、其他的、會停很久的、水 */
export const SHARE = /** @type {const} */ ({ own: 1300, other: 1000, hold: 1000, water: 700 });
/** @typedef {keyof typeof SHARE} Room */
const F = 32, ROW = 16, { exp, max, min, sqrt } = Math;
/**
 * 一片出生時的樣子。`w`＝被風帶著走的速度、`k` 阻力、`g` 往下的重力、`rise` 最後升多高、`q` 升多快（1/秒）、`s0`→`s1` 大小（半徑，公尺）、`fade` 越大越早變淡、`heat` 0 冷 1 熾熱、`cool` 幾秒冷掉、`len` 拉成幾秒長的線、`floor` 落到這個高度就收掉（`stick`＝停在上面）
 * @typedef {{ kind: number, t: number, life: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, wx: number, wy: number, wz: number, k: number, g: number, rise: number, q: number, s0: number, s1: number, r: number, gr: number, b: number, a: number, in: number, fade: number, heat: number, cool: number, rot: number, spin: number, seed: number, len: number, floor: number, stick: number }} Birth
 */
const KEYS = /** @type {const} */ (['t', 'life', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'k', 'g', 'rise', 'q', 's0', 's1', 'kind', 'r', 'gr', 'b', 'a', 'in', 'fade', 'heat', 'cool', 'rot', 'spin', 'seed', 'len', 'floor', 'stick']);
const BLANK = /** @type {Birth} */ (Object.fromEntries(KEYS.map(k => [k, 0]))), REST = { life: 1, k: 0, q: 1, a: 1, in: 0.05, fade: 1, cool: 1, floor: -1e6 };
/** @param {Partial<Birth>} o @returns {Birth} */
export const birth = o => ({ ...BLANK, ...REST, ...o });
/** 第 `age` 秒的位置（公式，測試與碎片落點也用它） @param {Birth} b @param {number} age @returns {[number, number, number]} */
export function where(b, age) {
  const e = b.k > 1e-3 ? (1 - exp(-b.k * age)) / b.k : age, fall = b.k > 1e-3 ? (age - e) / b.k : age * age / 2;
  return [b.x + b.wx * age + (b.vx - b.wx) * e, b.y + b.wy * age + (b.vy - b.wy) * e - b.g * fall + b.rise * (1 - exp(-b.q * age)), b.z + b.wz * age + (b.vz - b.wz) * e];
}

/** @param {number} size 一共幾片 @param {number} [quick] 每一格最多幾片只活一格的（探照燈、曳光、尾焰） */
export function makePool(size, quick = 160) {
  const d = new Float32Array(size * F), prio = new Uint8Array(size), total = SHARE.own + SHARE.other + SHARE.hold + SHARE.water;
  /** @type {Record<string, { from: number, n: number, next: number }>} */ const rooms = {}; let at = 0;
  for (const [k, v] of Object.entries(SHARE)) { const n = k === 'water' ? size - at : Math.floor(size * v / total); rooms[k] = { from: at, n, next: 0 }; at += n; }
  const most = size + quick, rows = new Float32Array(most * ROW), sorted = new Float32Array(most * ROW), key = new Uint16Array(most), a = new Uint16Array(most), b = new Uint16Array(most), count = new Uint32Array(257);
  let extra = /** @type {Birth[]} */ ([]), now = -Infinity, lost = 0, peak = 0;
  const left = (/** @type {number} */ i) => { const o = i * F; return d[o + 1] <= 0 ? -1 : d[o] + d[o + 1] - now; };

  /** 寫一片。沒有空位就跟八片比，換掉最不重要、最快結束的；都比它重要就不演 @param {Birth} p @param {Room} room @param {number} level 1–3 @returns {boolean} */
  function add(p, room, level) {
    if (p.t + p.life <= now || !(p.life > 0) || !(p.a > 0)) return false;
    const r = rooms[room]; if (!r.n) return false; let to = -1, worst = Infinity;
    for (let i = 0; i < r.n; i++) { const j = r.from + (r.next + i) % r.n, l = left(j); if (l <= 0) { to = j; r.next = (j - r.from + 1) % r.n; break; } if (i < 8) { const s = prio[j] * 1000 + min(l, 999); if (prio[j] <= level && s < worst) { worst = s; to = j; } } else if (i > 64 && i < r.n - 64) i += 6; }
    if (to < 0) { lost++; r.next = (r.next + 8) % r.n; return false; } if (left(to) > 0) { lost++; r.next = (r.next + 1) % r.n; }
    const o = to * F; for (let i = 0; i < F; i++) d[o + i] = p[KEYS[i]]; prio[to] = level; return true;
  }
  let n = 0;
  /** @param {ArrayLike<number>} s @param {number} o @param {number} age @param {readonly number[]} eye @param {readonly number[]} fwd */
  function row(s, o, age, eye, fwd) {
    const life = s[o + 1], u = age / life, k = s[o + 11], slow = k > 1e-3, e = slow ? (1 - exp(-k * age)) / k : age, fall = slow ? (age - e) / k : age * age / 2, dv = slow ? exp(-k * age) : 1, g = s[o + 12], up = s[o + 13], q = s[o + 14], kind = s[o + 17];
    let x = s[o + 2] + s[o + 8] * age + (s[o + 5] - s[o + 8]) * e, y = s[o + 3] + s[o + 9] * age + (s[o + 6] - s[o + 9]) * e - g * fall + up * (1 - exp(-q * age)), z = s[o + 4] + s[o + 10] * age + (s[o + 7] - s[o + 10]) * e, spin = s[o + 27];
    if (y < s[o + 30]) { if (!s[o + 31]) return; y = s[o + 30]; spin = 0; }
    const size = s[o + 15] + (s[o + 16] - s[o + 15]) * (1 - (1 - u) * (1 - u)), alpha = s[o + 21] * (s[o + 22] > 0 ? min(1, u / s[o + 22]) : 1) * (1 - u) ** s[o + 23]; if (alpha < 0.004 || size <= 0) return;
    x -= eye[0]; y -= eye[1]; z -= eye[2]; const len = s[o + 29], w = n * ROW;
    rows[w] = x; rows[w + 1] = y; rows[w + 2] = z; rows[w + 3] = size;
    if (len > 0) { rows[w + 4] = (s[o + 8] + (s[o + 5] - s[o + 8]) * dv) * len; rows[w + 5] = (s[o + 9] + (s[o + 6] - s[o + 9]) * dv - g * e + up * q * exp(-q * age)) * len; rows[w + 6] = (s[o + 10] + (s[o + 7] - s[o + 10]) * dv) * len; } else { rows[w + 4] = rows[w + 5] = rows[w + 6] = 0; }
    rows[w + 7] = s[o + 26] + spin * age; rows[w + 8] = s[o + 18]; rows[w + 9] = s[o + 19]; rows[w + 10] = s[o + 20]; rows[w + 11] = alpha; rows[w + 12] = kind; rows[w + 13] = s[o + 28]; rows[w + 14] = s[o + 24] * exp(-age / max(s[o + 25], 1e-3)); rows[w + 15] = u;
    // 遠的先畫：開根號再切成 65536 格，近處分得細
    const depth = x * fwd[0] + y * fwd[1] + z * fwd[2]; key[n] = 65535 - min(65535, sqrt(max(0, depth)) * 200); n++;
  }
  const ex = new Float32Array(F);
  return {
    size, rooms, rows: sorted, add,
    /** 只演這一格的 @param {Birth} p */ quick(p) { if (extra.length < quick) extra.push(p); },
    /** 算這一刻全部的樣子，遠的排前面。回傳幾片 @param {number} t @param {readonly number[]} eye @param {readonly number[]} fwd */
    draw(t, eye, fwd) {
      now = t; n = 0;
      for (let i = 0; i < size; i++) { const o = i * F, age = t - d[o]; if (d[o + 1] > 0 && age >= 0) { if (age < d[o + 1]) row(d, o, age, eye, fwd); else d[o + 1] = 0; } }
      for (const p of extra) { for (let i = 0; i < F; i++) ex[i] = p[KEYS[i]]; ex[22] = 0; row(ex, 0, 0, eye, fwd); } extra = [];
      for (let i = 0; i < n; i++) a[i] = i;
      let from = a, to = b;
      for (const shift of [0, 8]) { count.fill(0); for (let i = 0; i < n; i++) count[(key[from[i]] >> shift & 255) + 1]++; for (let i = 0; i < 256; i++) count[i + 1] += count[i]; for (let i = 0; i < n; i++) to[count[key[from[i]] >> shift & 255]++] = from[i]; [from, to] = [to, from]; }
      for (let i = 0; i < n; i++) { const s = from[i] * ROW, o = i * ROW; for (let j = 0; j < ROW; j++) sorted[o + j] = rows[s + j]; }
      peak = max(peak, n); return n;
    },
    /** 現在是第幾秒（出生前先告訴它，才分得出哪幾格空了） @param {number} t */ at(t) { now = t; },
    clear() { d.fill(0); extra = []; n = 0; now = -Infinity; },
    get stat() { return { live: n, lost, peak }; },
    bytes: d.byteLength + rows.byteLength * 2 + prio.byteLength + key.byteLength * 3,
  };
}
/** @typedef {ReturnType<typeof makePool>} Pool */
