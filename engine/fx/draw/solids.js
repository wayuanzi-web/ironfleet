// 有厚度的三樣：碎片、水柱的柱身、衝擊波的薄殼。和粒子一樣，出生時算好一整趟，之後照「現在第幾秒」取位置，停住、快轉、跳格都一樣。純計算，不碰畫面。
import { birth, where } from './pool.js';
const { cos, exp, max, min, sin, sqrt } = Math, G = 9.8;
/** 碎片的外形：鋼板、木條、石塊、土塊、布、箔片、箱子、厚的鋼塊（砲塔、裝甲）、鋼梁（桅、砲管） */
export const SHAPE = /** @type {Readonly<Record<string, number>>} */ ({ plate: 0, wood: 1, stone: 2, clod: 3, cloth: 4, foil: 5, crate: 6, slab: 7, beam: 8 });
/** 掉進水裡會浮著的 */
const FLOATS = new Set([1, 6]);
export const CHIP_ROW = 16, TOWER_ROW = 16, SHELL_ROW = 8;

/**
 * 一塊碎片的一整趟：拋出去 → 落地彈一下 → 停住；落水就沉，木頭浮著。
 * `hit` 是第一次碰到地面或水面在第幾秒（沒碰到是 null），`p1` 在哪、`fast` 多快；`p2` 停在哪
 * @typedef {{ t: number, life: number, b: import('./pool.js').Birth, shape: number, size: number, r: number, gr: number, b_: number, heat: number, cool: number, axis: number[], angle: number, spin: number, seed: number, hit: number | null, fast: number, p1: number[], v1: number[], t2: number, p2: number[], wet: boolean, level: number, bob?: ((x: number, z: number) => number) | null }} Chip
 */
/**
 * 算一塊碎片整趟怎麼飛。`level(x, z)`＝那裡的地面或水面多高
 * @param {{ t: number, p: readonly number[], v: readonly number[], wind?: readonly number[], drag?: number, shape: number, size: number, rgb: readonly number[], heat?: number, cool?: number, rest: number, bob?: boolean, wet: boolean, room: number, level: (x: number, z: number) => number, rnd: () => number, fly?: number }} o `rest`＝停住以後留幾秒；`room`＝擠滿時的重要程度 1–3；`fly`＝最多飛幾秒
 * @returns {Chip}
 */
export function toss(o) {
  const { rnd } = o, w = o.wind ?? [0, 0, 0], b = birth({ x: o.p[0], y: o.p[1], z: o.p[2], vx: o.v[0], vy: o.v[1], vz: o.v[2], wx: w[0], wy: w[1], wz: w[2], k: o.drag ?? 0.25, g: G }), most = o.fly ?? 40;
  const low = (/** @type {number} */ s) => { const q = where(b, s); return q[1] - o.level(q[0], q[2]); };
  // 一步一步找碰到的那一段，再對半切到 1 毫秒。剛出生就在地面下的（從坑裡炸出來）要先出來過才算
  let hit = null, out = low(0) > 0.02; for (let s = 0, d = 0.04; s < most; d = min(0.25, d * 1.15)) { const n = s + d, y = low(n); if (out && y <= 0) { let lo = s, hi = n; while (hi - lo > 1e-3) { const m = (lo + hi) / 2; if (low(m) > 0) lo = m; else hi = m; } hit = hi; break; } if (y > 0.02) out = true; else if (!out && n > 0.4) { hit = n; break; } s = n; }
  const a = rnd() * 6.2832, y = rnd() * 2 - 1, h = sqrt(1 - y * y), axis = [cos(a) * h, y, sin(a) * h], angle = rnd() * 6.2832, spin = (rnd() - 0.5) * 2 * (o.shape === 4 || o.shape === 5 ? 9 : 16) / (1 + o.size);
  const c = /** @type {Chip} */ ({ t: o.t, life: most, b, shape: o.shape, size: o.size, r: o.rgb[0], gr: o.rgb[1], b_: o.rgb[2], heat: o.heat ?? 0, cool: o.cool ?? 1.5, axis, angle, spin, seed: rnd(), hit, fast: 0, p1: [0, 0, 0], v1: [0, 0, 0], t2: 0, p2: [0, 0, 0], wet: o.wet, level: o.room, bob: o.bob && FLOATS.has(o.shape) ? o.level : null });
  if (hit === null) return c;
  const p1 = where(b, hit), q = where(b, max(0, hit - 0.02)), v = [0, 1, 2].map(i => (p1[i] - q[i]) / 0.02); p1[1] = o.level(p1[0], p1[2]); c.p1 = p1; c.fast = Math.hypot(v[0], v[1], v[2]);
  if (o.wet) { const up = FLOATS.has(o.shape); c.t2 = hit; c.p2 = p1; c.life = hit + (up ? max(o.rest, 6) : 0.12); return c; }
  // 彈一下：剩三成高、六成前進，再停住
  const up = min(7, -v[1] * (0.22 + 0.2 * rnd())); c.v1 = [v[0] * 0.45, max(0, up), v[2] * 0.45]; c.t2 = hit + max(0.02, 2 * c.v1[1] / G); const s = c.t2 - hit, x = p1[0] + c.v1[0] * s, z = p1[2] + c.v1[2] * s; c.p2 = [x, o.level(x, z), z]; c.life = c.t2 + o.rest; return c;
}
/** 第 `age` 秒在哪 @param {Chip} c @param {number} age @returns {number[]} */
export function chipAt(c, age) {
  if (c.hit === null || age < c.hit) return where(c.b, age); if (age >= c.t2) return c.p2; const s = age - c.hit, u = s / (c.t2 - c.hit);
  return [c.p1[0] + c.v1[0] * s, c.p1[1] + (c.p2[1] - c.p1[1]) * u + c.v1[1] * s - G * s * s / 2, c.p1[2] + c.v1[2] * s];
}

/**
 * 一根水柱的柱身。`H` 最高幾公尺、`root` 根部半徑、`flare` 頂端比根部寬幾倍、`ragged` 0 齊 1 破、`lean` 往哪邊斜（每公尺高偏幾公尺）
 * @typedef {{ t: number, x: number, y: number, z: number, H: number, root: number, flare: number, ragged: number, lean: readonly number[], r: number, gr: number, b: number, a: number, seed: number, level: number, long: number }} Tower
 */
/** 水柱從噴起到落完幾秒 @param {number} H */
export const towerSec = H => 2 * sqrt(2 * H / G);
/** 第 `age` 秒柱頂多高（公尺）：就是照重力往上拋的那條線 @param {number} H @param {number} age */
export const towerTop = (H, age) => { const u = age / sqrt(2 * H / G); return u <= 0 || u >= 2 ? 0 : H * (2 * u - u * u); };

/** @typedef {{ t: number, dur: number, x: number, y: number, z: number, r0: number, r1: number, a: number, floor: number, haze: number, seed: number }} Shell */

/** 三樣的名額。滿了先讓不重要、快結束的 @param {{ chips: number, towers: number, shells: number }} most */
export function makeSolids(most) {
  const rows = { chips: new Float32Array(most.chips * CHIP_ROW), towers: new Float32Array(most.towers * TOWER_ROW), shells: new Float32Array(most.shells * SHELL_ROW) };
  let chips = /** @type {Chip[]} */ ([]), towers = /** @type {Tower[]} */ ([]), shells = /** @type {Shell[]} */ ([]), lost = 0; const n = { chips: 0, towers: 0, shells: 0 };
  /** @template T @param {T[]} list @param {number} room @param {T} x @param {(x: T) => number} worth */
  const put = (list, room, x, worth) => { if (list.length < room) { list.push(x); return true; } let k = -1, low = worth(x); list.forEach((q, i) => { const w = worth(q); if (w < low) { low = w; k = i; } }); lost++; if (k < 0) return false; list[k] = x; return true; };
  return {
    most, rows,
    /** @param {Chip} c */ chip: c => put(chips, most.chips, c, q => q.level * 1e4 + q.t + (q.hit ?? q.life)),
    /** @param {Tower} o */ tower: o => put(towers, most.towers, o, q => q.level * 1e4 + q.H + q.t * 0.1),
    /** @param {Shell} o */ shell: o => put(shells, most.shells, o, q => q.t + q.dur + q.r1 * 1e-3),
    /** 這一刻全部的樣子寫進三張表 @param {number} t @param {readonly number[]} eye */
    draw(t, eye) {
      n.chips = n.towers = n.shells = 0;
      chips = chips.filter(c => t < c.t + c.life);
      for (const c of chips) {
        const age = t - c.t; if (age < 0) continue; const p = chipAt(c, age), rest = c.hit !== null && age >= c.t2, still = c.angle + c.spin * (c.hit === null ? age : min(age, c.hit) + 0.4 * max(0, min(age, c.t2) - c.hit)), turn = rest && c.bob ? still + 0.16 * sin(t * 1.1 + c.seed * 40) : still, gone = min(1, (c.life - age) / min(0.8, c.life * 0.2));
        rows.chips.set([p[0] - eye[0], (rest && c.bob ? c.bob(p[0], p[2]) + 0.12 * c.size * sin(t * 1.4 + c.seed * 60) : p[1]) - eye[1] + (rest && !c.wet ? c.size * 0.12 : 0), p[2] - eye[2], c.size * max(0.02, gone), c.axis[0], c.axis[1], c.axis[2], turn, c.r, c.gr, c.b_, c.heat * exp(-age / c.cool), c.shape, c.seed, rest ? 1 : 0, 0], n.chips++ * CHIP_ROW);
      }
      towers = towers.filter(o => t < o.t + towerSec(o.H) * o.long);
      const far = towers.filter(o => t > o.t).map(o => ({ o, d: Math.hypot(o.x - eye[0], o.z - eye[2]) })).sort((a, b) => b.d - a.d);
      for (const { o } of far) {
        const age = t - o.t, T = towerSec(o.H) / 2, u = age / T, top = towerTop(o.H, min(age, T * 1.96)); if (top <= 0.05) continue;
        // 往上時密、過了頂點就變稀；底下的水先掉完，所以柱子從下面開始透
        const thin = u < 0.7 ? 1 : max(0, 1 - (u - 0.7) / 1.15), wide = 0.62 + 0.38 * min(1, u * 1.6) + 0.12 * max(0, u - 1);
        rows.towers.set([o.x - eye[0], o.y, o.z - eye[2], top, o.root * wide, o.flare, o.a * thin, min(1, o.ragged * (0.7 + 0.5 * u)), o.r, o.gr, o.b, o.seed, age, o.lean[0], o.lean[1], o.H], n.towers++ * TOWER_ROW);
      }
      shells = shells.filter(o => t < o.t + o.dur);
      for (const o of shells) { const u = (t - o.t) / o.dur; if (u < 0) continue; rows.shells.set([o.x - eye[0], o.y - eye[1], o.z - eye[2], o.r0 + (o.r1 - o.r0) * (1 - (1 - u) ** 1.6), o.a * (1 - u) ** 1.4, o.floor - eye[1], o.haze * max(0, 1 - u * 2.2), o.seed], n.shells++ * SHELL_ROW); }
      return n;
    },
    clear() { chips = []; towers = []; shells = []; n.chips = n.towers = n.shells = 0; },
    get stat() { return { ...n, lost, held: { chips: chips.length, towers: towers.length, shells: shells.length } }; },
    bytes: rows.chips.byteLength + rows.towers.byteLength + rows.shells.byteLength,
  };
}
/** @typedef {ReturnType<typeof makeSolids>} Solids */
