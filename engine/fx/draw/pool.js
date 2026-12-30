// 粒子池：出生時寫一次，之後位置、大小、濃淡都由顯示卡用公式照「現在是第幾秒」算，所以畫面快慢、停住、跳格都一樣。
// 這裡每一格只做一件事：算每片離鏡頭多遠，由遠到近排好「先畫誰」。資料不重寫，也不重送。純計算，不碰畫面。
// 四格池子各有名額，滿了先讓不重要、快結束的；玩家自己打的有保留的一格，別人不能佔。
/** 種類：團塊（煙、火球、塵、霧）、光暈、火星、硬碎片、薄殼、水、光柱、火舌、水霧、火球的貼圖序列（9＋第幾種） */
export const KIND = { puff: 0, glow: 1, spark: 2, chip: 3, shell: 4, water: 5, beam: 6, flame: 7, mist: 8, roll: 9 };
/** `stick` 可以填的：落到 `floor` 就收掉、停在上面、靠近那個高度就淡掉（煙貼著海面與地面，不會切出一條直線） */
export const FLOOR = { gone: 0, stay: 1, soft: 2 };
/** 池子的分法（完整版 4000 片）：玩家自己的、其他的、會停很久的、水 */
export const SHARE = /** @type {const} */ ({ own: 1300, other: 1000, hold: 1000, water: 700 });
/** @typedef {keyof typeof SHARE} Room */
/** 一片佔幾個數字；資料貼圖一列放幾片 */
export const F = 32, LINE = 64;
const { ceil, exp, floor, max, min, sqrt } = Math;
/**
 * 一片出生時的樣子。`w`＝被風帶著走的速度、`k` 阻力、`g` 往下的重力、`rise` 最後升多高、`q` 升多快（1/秒）、`s0`→`s1` 大小（半徑，公尺）、`fade` 越大越早變淡、`heat` 0 冷 1 熾熱、`cool` 幾秒冷掉、`len` 拉成幾秒長的線、`floor`、`stick`＝碰到地面或海面怎麼辦（見 FLOOR）
 * @typedef {{ kind: number, t: number, life: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, wx: number, wy: number, wz: number, k: number, g: number, rise: number, q: number, s0: number, s1: number, r: number, gr: number, b: number, a: number, in: number, fade: number, heat: number, cool: number, rot: number, spin: number, seed: number, len: number, floor: number, stick: number }} Birth
 */
const KEYS = /** @type {const} */ (['t', 'life', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'k', 'g', 'rise', 'q', 's0', 's1', 'kind', 'r', 'gr', 'b', 'a', 'in', 'fade', 'heat', 'cool', 'rot', 'spin', 'seed', 'len', 'floor', 'stick']);
const BLANK = /** @type {Birth} */ (Object.fromEntries(KEYS.map(k => [k, 0]))), REST = { life: 1, k: 0, q: 1, a: 1, in: 0.05, fade: 1, cool: 1, floor: -1e6 };
/** @param {Partial<Birth>} o @returns {Birth} */
export const birth = o => ({ ...BLANK, ...REST, ...o });
/** 第 `age` 秒的位置（公式和著色器裡那一份一字對一字；測試與碎片落點用它） @param {Birth} b @param {number} age @returns {[number, number, number]} */
export function where(b, age) {
  const e = b.k > 1e-3 ? (1 - exp(-b.k * age)) / b.k : age, fall = b.k > 1e-3 ? (age - e) / b.k : age * age / 2;
  return [b.x + b.wx * age + (b.vx - b.wx) * e, b.y + b.wy * age + (b.vy - b.wy) * e - b.g * fall + b.rise * (1 - exp(-b.q * age)), b.z + b.wz * age + (b.vz - b.wz) * e];
}

/** @param {number} size 一共幾片 @param {number} [quick] 每一格最多幾片只活一格的（探照燈、曳光、尾焰） */
export function makePool(size, quick = 160) {
  const tail = ceil(size / LINE) * LINE, lines = ceil((tail + quick) / LINE), most = lines * LINE, d = new Float32Array(most * F), prio = new Uint8Array(size), total = SHARE.own + SHARE.other + SHARE.hold + SHARE.water;
  /** @type {Record<string, { from: number, n: number, next: number }>} */ const rooms = {}; let at = 0;
  for (const [k, v] of Object.entries(SHARE)) { const n = k === 'water' ? size - at : floor(size * v / total); rooms[k] = { from: at, n, next: 0 }; at += n; }
  const order = new Uint16Array(most), key = new Uint16Array(most), a = new Uint16Array(most), b = new Uint16Array(most), count = new Uint32Array(257), fresh = new Uint8Array(lines);
  let once = 0, now = -Infinity, lost = 0, peak = 0, n = 0, wrote = 0;
  const left = (/** @type {number} */ i) => { const o = i * F; return d[o + 1] <= 0 ? -1 : d[o] + d[o + 1] - now; };
  const write = (/** @type {number} */ i, /** @type {Birth} */ p) => { const o = i * F; for (let j = 0; j < F; j++) d[o + j] = p[KEYS[j]]; fresh[floor(i / LINE)] = 1; wrote++; };

  /** 寫一片。沒有空位就跟八片比，換掉最不重要、最快結束的；都比它重要就不演 @param {Birth} p @param {Room} room @param {number} level 1–3 @returns {boolean} */
  function add(p, room, level) {
    if (p.t + p.life <= now || !(p.life > 0) || !(p.a > 0)) return false;
    const r = rooms[room]; if (!r.n) return false; let to = -1, worst = Infinity;
    for (let i = 0; i < r.n; i++) { const j = r.from + (r.next + i) % r.n, l = left(j); if (l <= 0) { to = j; r.next = (j - r.from + 1) % r.n; break; } if (i < 8) { const s = prio[j] * 1000 + min(l, 999); if (prio[j] <= level && s < worst) { worst = s; to = j; } } else if (i > 64 && i < r.n - 64) i += 6; }
    if (to < 0) { lost++; r.next = (r.next + 8) % r.n; return false; } if (left(to) > 0) { lost++; r.next = (r.next + 1) % r.n; }
    write(to, p); prio[to] = level; return true;
  }
  /** 這一片現在看得到就排進去 @param {number} i @param {number} age @param {readonly number[]} eye @param {readonly number[]} fwd */
  function see(i, age, eye, fwd) {
    const o = i * F, u = age / d[o + 1], k = d[o + 11], slow = k > 1e-3, e = slow ? (1 - exp(-k * age)) / k : age, fall = slow ? (age - e) / k : age * age / 2;
    if (d[o + 21] * (d[o + 22] > 0 ? min(1, u / d[o + 22]) : 1) * (1 - u) ** d[o + 23] < 0.004 || max(d[o + 15], d[o + 16]) <= 0) return;
    let y = d[o + 3] + d[o + 9] * age + (d[o + 6] - d[o + 9]) * e - d[o + 12] * fall + d[o + 13] * (1 - exp(-d[o + 14] * age)); if (y < d[o + 30] && d[o + 31] < 1.5) { if (!d[o + 31]) return; y = d[o + 30]; }
    const x = d[o + 2] + d[o + 8] * age + (d[o + 5] - d[o + 8]) * e, z = d[o + 4] + d[o + 10] * age + (d[o + 7] - d[o + 10]) * e, depth = (x - eye[0]) * fwd[0] + (y - eye[1]) * fwd[1] + (z - eye[2]) * fwd[2] - (d[o + 17] >= KIND.roll ? d[o + 15] * 0.8 * (1 - u) : 0); // 貼圖序列一片就是整顆球，照靠鏡頭的那一面排，不然會被球裡面的土與煙蓋住
    // 遠的先畫：開根號再切成 65536 格，近處分得細
    a[n] = i; key[i] = 65535 - min(65535, sqrt(max(0, depth)) * 200); n++;
  }
  return {
    size, rooms, data: d, order, lines, add,
    /** 只演這一格的 @param {Birth} p */ quick(p) { if (once < quick) write(tail + once++, { ...p, in: 0 }); },
    /** 排好這一刻先畫誰，遠的在前面。回傳幾片 @param {number} t @param {readonly number[]} eye @param {readonly number[]} fwd */
    draw(t, eye, fwd) {
      now = t; n = 0;
      for (let i = 0; i < size; i++) { const o = i * F, age = t - d[o]; if (d[o + 1] > 0 && age >= 0) { if (age < d[o + 1]) see(i, age, eye, fwd); else d[o + 1] = 0; } }
      for (let i = 0; i < once; i++) { d[(tail + i) * F] = t; see(tail + i, 0, eye, fwd); } once = 0;
      let from = a, to = b;
      for (const shift of [0, 8]) { count.fill(0); for (let i = 0; i < n; i++) count[(key[from[i]] >> shift & 255) + 1]++; for (let i = 0; i < 256; i++) count[i + 1] += count[i]; for (let i = 0; i < n; i++) to[count[key[from[i]] >> shift & 255]++] = from[i]; [from, to] = [to, from]; }
      order.set(from.subarray(0, n)); peak = max(peak, n); return n;
    },
    /** 上次拿走以後，資料貼圖有哪幾段（從第幾列、共幾列）是新寫的 @returns {[number, number][]} */
    takeFresh() { const out = /** @type {[number, number][]} */ ([]); for (let i = 0; i < lines; i++) if (fresh[i]) { let j = i; while (j < lines && fresh[j]) fresh[j++] = 0; out.push([i, j - i]); i = j; } return out; },
    /** 現在是第幾秒（出生前先告訴它，才分得出哪幾格空了） @param {number} t */ at(t) { now = t; },
    clear() { d.fill(0); fresh.fill(1); once = 0; n = 0; now = -Infinity; },
    /** `wrote`＝到現在一共寫過幾片：沒有新的就不會增加 */ get stat() { return { live: n, lost, peak, wrote }; },
    bytes: d.byteLength + prio.byteLength + order.byteLength * 4,
  };
}
/** @typedef {ReturnType<typeof makePool>} Pool */
