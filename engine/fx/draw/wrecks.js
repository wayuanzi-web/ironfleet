// 飛機斷開以後的那幾塊：機首、機身、機尾、左右翼（多引擎的翼再分內外，共七塊）。出生時把每一塊整趟怎麼飛算好，之後照「現在第幾秒」取位置，停住、快轉、跳格都一樣。純計算，不碰畫面。
// 那一型有自己切好的塊，就交給底座畫它自己的（`loose`）；沒有的才用通用外形：wreckshape.js 做、wreckgpu.js 畫。
import { birth, where } from './pool.js';
const { abs, cos, exp, max, min, sin } = Math, G = 9.8;
/** 同時最多幾架；圖形裡一共有幾種塊；一塊在表裡佔幾個數字 */
export const WRECKS = 8, KINDS = /** @type {const} */ (['body', 'tail', 'nose', 'noseJet', 'wingL', 'wingR', 'innerL', 'innerR', 'outerL', 'outerR']), WRECK_ROW = 16;
/** 每一塊的中心在整架的哪裡：x 是半翼展的幾成，y、z 是機身長的幾成（機首朝 −z） @type {Readonly<Record<string, readonly number[]>>} */
export const PIVOT = { body: [0, 0, -0.06], tail: [0, 0.02, 0.33], nose: [0, 0, -0.4], noseJet: [0, 0, -0.4], wingL: [-0.48, -0.02, -0.08], wingR: [0.48, -0.02, -0.08], innerL: [-0.28, -0.01, -0.1], innerR: [0.28, -0.01, -0.1], outerL: [-0.72, 0, -0.07], outerR: [0.72, 0, -0.07] };
/** 空氣擋多少：重的、尖的掉得快；翼面大又輕，會一邊轉一邊慢慢飄 @type {Readonly<Record<string, number>>} */
const DRAG = { body: 0.06, nose: 0.05, noseJet: 0.05, tail: 0.2, wing: 0.33, inner: 0.24, outer: 0.42 };
const FIVE = ['wingL', 'wingR', 'tail', 'nose'], SEVEN = ['outerL', 'outerR', 'innerL', 'innerR', 'tail', 'nose'];

/** @typedef {number[]} Q */
/** @param {readonly number[]} a @param {readonly number[]} b @returns {Q} */
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
/** @param {readonly number[]} a 單位長的軸 @param {number} t @returns {Q} */
const about = (a, t) => { const s = sin(t / 2); return [a[0] * s, a[1] * s, a[2] * s, cos(t / 2)]; };
/** @param {readonly number[]} q @param {readonly number[]} v @returns {[number, number, number]} */
export const turned = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const cross = (/** @type {readonly number[]} */ a, /** @type {readonly number[]} */ b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (/** @type {readonly number[]} */ v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** 機首朝 `f`、背朝 `up` @param {readonly number[]} f @param {readonly number[]} up @returns {Q} */
export function facing(f, up) {
  const z = unit([-f[0], -f[1], -f[2]]); let x = cross(up, z); if (Math.hypot(x[0], x[1], x[2]) < 1e-3) x = cross([0, 0, 1], z); if (Math.hypot(x[0], x[1], x[2]) < 1e-3) x = [1, 0, 0]; x = unit(x); const y = cross(z, x), t = x[0] + y[1] + z[2];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}
/** 反過來轉 @param {readonly number[]} q @returns {Q} */
const back = q => [-q[0], -q[1], -q[2], q[3]];
const STILL = [0, 0, 0, 1];
/** 兩個姿態之間 @param {readonly number[]} a @param {readonly number[]} b @param {number} k @returns {Q} */
export function between(a, b, k) { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v * (1 - k) + b[i] * d * k), l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return q.map(v => v / l); }

/**
 * 一塊。`from` 第幾秒斷開（從解體那一刻算）、`hit` 第幾秒碰到水面或地面（沒碰到是 null）、`p1` 在哪碰到、`fast` 多快、`big` 大約幾公尺、`gone` 第幾秒收掉、`burn` 0 只拖煙 1 拖火
 * `slip`＝跟著模擬走的時候，和自己算的那一條差多少；放開以後慢慢收掉，才不會跳一下
 * @typedef {{ kind: string, from: number, hit: number | null, p1: number[], fast: number, big: number, gone: number, burn: number, at(age: number): { p: number[], q: Q }, slip?: { p: number[], q: Q } }} Bit
 */
/** 那一型自己的塊。`type`＝哪一型、`names`＝這裡的哪一種是它的哪一塊、`at`＝中心在整架的哪裡（公尺）、`view`＝斷開那一刻的單位資料 @typedef {{ type: string, names: Readonly<Record<string, string>>, at: Readonly<Record<string, readonly number[]>>, view: any }} Own */
/** 交給底座畫的一塊，同一份一直用 @typedef {{ id: number, type: string, name: string, p: readonly number[], q: readonly number[], about: readonly number[], scale: number, view: any }} Loose */
/** @typedef {{ t: number, level: number, lenM: number, halfM: number, jet: boolean, heat: number, seed: number, wet: boolean, bits: Bit[], follow: ((t: number) => { p: readonly number[], q: readonly number[] } | null) | null, end: number, who?: number, arm: Readonly<Record<string, readonly number[]>>, own: Own | null, loose: Map<Bit, Loose> }} Wreck */
/** `body`…的名字換成這裡的種類；湊不齊一整架的回 null @param {Readonly<Record<string, readonly number[]>> | null | undefined} at 模型的每一塊在哪 @param {boolean} jet @returns {{ names: Record<string, string>, at: Record<string, readonly number[]>, pieces: number } | null} */
export function kindsOf(at, jet) {
  if (!at) return null; const seven = !!at.wingLo && !!at.wingRo, w = seven ? 'inner' : 'wing', names = /** @type {Record<string, string>} */ ({ body: 'body', tail: 'tail', [jet ? 'noseJet' : 'nose']: 'nose', [`${w}L`]: 'wingL', [`${w}R`]: 'wingR', ...(seven ? { outerL: 'wingLo', outerR: 'wingRo' } : {}) });
  return Object.values(names).every(n => at[n]) ? { names, at: Object.fromEntries(Object.entries(names).map(([k, n]) => [k, at[n]])), pieces: seven ? 7 : 5 } : null;
}
/**
 * 一架在空中散掉，整趟算好
 * @param {{ t: number, p: readonly number[], v: readonly number[], up?: readonly number[], lenM: number, spanM?: number, pieces?: number, jet?: boolean, wind?: readonly number[], wet: boolean, level: number, rnd: () => number, floor: (x: number, z: number) => number, follow?: Wreck['follow'], fire?: number, q?: readonly number[], own?: Own | null }} o `follow`＝機身跟著模擬裡的那一架走；`q`＝那一刻真正的姿態，從它開始慢慢轉成往下掉的樣子；`own`＝那一型自己的塊；`floor`＝那裡的水面或地面多高
 * @returns {Wreck}
 */
export function shatter(o) {
  const { rnd } = o, L = o.lenM, half = (o.spanM ?? L * 1.2) / 2, speed = Math.hypot(o.v[0], o.v[1], o.v[2]), wind = (o.wind ?? [0, 0, 0]).map(w => w * 0.5), nose = o.jet ? 'noseJet' : 'nose';
  const fly = (/** @type {readonly number[]} */ p, /** @type {readonly number[]} */ v, /** @type {number} */ k) => birth({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], wx: wind[0], wy: 0, wz: wind[2], k, g: G });
  const side = rnd() < 0.5 ? -1 : 1, order = (o.pieces === 7 ? SEVEN : FIVE).map(k => k === 'nose' ? nose : k), first = order[side < 0 ? 0 : 1], main = fly(o.p, o.v, DRAG.body), wob = 0.25 + 0.25 * rnd(), roll = -side * (2.2 + 2 * rnd()), up = o.up ?? [0, 1, 0];
  /** 機身：機首跟著往下掉的方向走，往斷翼那一邊滾 @param {number} age */
  const fall = age => {
    const p = where(main, age), a = where(main, age + 0.05), dir = speed > 3 ? [a[0] - p[0], a[1] - p[1], a[2] - p[2]] : [0, -min(0.8, age * 0.2), -1], grow = 1 - exp(-age * 0.9), slew = turned(about([0, 1, 0], sin(age * 2.1) * wob * grow), dir);
    return { p, q: mul(facing([slew[0], slew[1] + cos(age * 2.1) * wob * 0.4 * grow * Math.hypot(slew[0], slew[1], slew[2]), slew[2]], up), about([0, 0, 1], roll * (age - (1 - exp(-1.3 * age)) / 1.3))) };
  };
  const start = o.q ? mul(back(fall(0).q), o.q) : null, hull = (/** @type {number} */ age) => { const h = fall(age); return start && age < 6 ? { p: h.p, q: mul(h.q, between(STILL, start, exp(-1.4 * age))) } : h; };
  const place = (/** @type {string} */ k) => o.own?.at[k] ?? [PIVOT[k][0] * half, PIVOT[k][1] * L, PIVOT[k][2] * L], big = (/** @type {string} */ k) => k.startsWith('wing') ? half * 0.9 : k.startsWith('inner') || k.startsWith('outer') ? half * 0.5 : k === 'body' ? L * 0.45 : L * 0.3;
  /** 碰到水面、地面以後：翼和尾巴浮一陣子才沉，重的直接沒入；在地上就停住 @param {string} kind @param {(age: number) => { p: number[], q: Q }} path @param {number} from @param {number} burn @returns {Bit} */
  const land = (kind, path, from, burn) => {
    const low = (/** @type {number} */ s) => { const { p } = path(s); return p[1] - o.floor(p[0], p[2]); }, size = big(kind); let hit = /** @type {number | null} */ (null);
    for (let s = from, d = 0.05; s < 60; d = min(0.3, d * 1.12)) { if (low(s + d) <= 0) { let a = s, b = s + d; while (b - a > 2e-3) { const m = (a + b) / 2; if (low(m) > 0) a = m; else b = m; } hit = b; break; } s += d; }
    if (hit === null) return { kind, from, hit, p1: [0, 0, 0], fast: 0, big: size, gone: 60, burn, at: path };
    const h = hit, end = path(h), was = path(max(from, h - 0.04)), v = [0, 1, 2].map(i => (end.p[i] - was.p[i]) / max(1e-3, h - max(from, h - 0.04))), light = o.wet && /^(wing|outer|inner|tail)/.test(kind), stay = !o.wet ? 60 : light ? 9 + 7 * rnd() : 1.4, face = turned(end.q, [0, 0, -1]), flat = facing([face[0], 0.08 - 0.16 * rnd(), face[2] + 1e-3], [0.25 - 0.5 * rnd(), 1, 0.25 - 0.5 * rnd()]), bob = rnd() * 6;
    return { kind, from, hit: h, p1: [end.p[0], o.floor(end.p[0], end.p[2]), end.p[2]], fast: Math.hypot(v[0], v[1], v[2]), big: size, gone: h + stay, burn, at(age) {
      if (age < h) return path(age); const s = age - h, slide = (o.wet ? 0.1 : 0.16) * (1 - exp(-3 * s)) , x = end.p[0] + v[0] * slide, z = end.p[2] + v[2] * slide, k = 1 - exp(-s * 2.2);
      const y = light ? o.floor(x, z) - size * 0.5 * min(1, s * 0.4) * max(0, sin(min(1, s / 1.2) * Math.PI)) * 0.3 + 0.05 * sin(s * 1.7 + bob) - size * 0.9 * max(0, s / stay - 0.45) ** 1.5 : o.wet ? end.p[1] - min(abs(v[1]) * 0.35, 9) * s - 2 * s * s : o.floor(x, z) + size * 0.04;
      return { p: [x, y, z], q: light || !o.wet ? between(end.q, flat, k) : end.q };
    } };
  };
  const bits = [land('body', hull, 0, 1)];
  order.forEach((kind, i) => {
    const r = place(kind), lead = kind === first, from = lead ? 0 : kind.startsWith('wing') || kind.startsWith('outer') ? 0.12 + 0.3 * rnd() : 0.04 + 0.26 * rnd(), base = hull(from), ago = hull(from + 0.05), off = turned(base.q, r), off2 = turned(ago.q, r), name = kind.replace(/[LR]$/, ''), wing = name !== 'tail' && !name.startsWith('nose');
    const out = unit(off), kick = (wing ? 7 : 4) * (0.6 + 0.8 * rnd()), v0 = [0, 1, 2].map(j => (ago.p[j] + off2[j] - base.p[j] - off[j]) / 0.05 + out[j] * kick + (j === 1 ? (wing ? 6 : 1) * rnd() : (rnd() - 0.5) * 5)), b = fly([0, 1, 2].map(j => base.p[j] + off[j]), v0, DRAG[name] * (0.85 + 0.3 * rnd()));
    // 翼繞著自己的展向翻、同時整片打轉；尾與機首隨便一個軸
    const s = r[0] < 0 ? -1 : 1, spin = (wing ? 6 + 4 * rnd() : 2.5 + 3 * rnd()) * (rnd() < 0.5 ? -1 : 1) * min(1.6, 9 / L + 0.4), own = wing ? unit([1, 0, 0.25 * (rnd() - 0.5)]) : unit([rnd() - 0.5, rnd() - 0.5, 0.35 * (rnd() - 0.5)]), yaw = wing ? s * (1.6 + 1.6 * rnd()) : (rnd() - 0.5) * 1.5, swing = wing ? half * 0.3 : 0, ph = rnd() * 6;
    const path = (/** @type {number} */ age) => {
      if (age < from) { const h = hull(age), d = turned(h.q, r); return { p: [h.p[0] + d[0], h.p[1] + d[1], h.p[2] + d[2]], q: h.q }; }
      const u = age - from, p = where(b, u), ramp = u - 0.45 * (1 - exp(-u / 0.45)), slow = 1 - exp(-u * 0.6); p[0] += swing * slow * (cos(ph + yaw * u) - cos(ph)); p[2] += swing * slow * (sin(ph + yaw * u) - sin(ph));
      return { p, q: mul(about([0, 1, 0], yaw * ramp), mul(base.q, about(own, spin * ramp))) };
    };
    bits.push(land(kind, path, from, lead ? 1 : i % 3 === 1 ? 0.5 : 0));
  });
  return { t: o.t, level: o.level, lenM: L, halfM: half, jet: !!o.jet, heat: o.fire ?? 1, seed: rnd(), wet: o.wet, bits, follow: o.follow ?? null, end: o.t + max(...bits.map(b => b.gone)), arm: Object.fromEntries(order.map(k => [k, place(k)])), own: o.own ?? null, loose: new Map() };
}
/** 那一塊現在在哪：機身有得跟就跟著模擬那一架，還沒斷開的塊接在它身上 @param {Wreck} w @param {Bit} b @param {number} t @returns {{ p: readonly number[], q: readonly number[] }} */
export function bitAt(w, b, t) {
  const age = t - w.t, live = w.follow?.(t);
  if (live && b.kind === 'body') return live;
  if (live && age < b.from) { const d = turned(live.q, w.arm[b.kind]), p = [0, 1, 2].map(i => live.p[i] + d[i]), mine = b.at(age); b.slip = { p: p.map((v, i) => v - mine.p[i]), q: mul(live.q, back(mine.q)) }; return { p, q: live.q }; }
  const s = b.at(age), k = b.slip && (b.hit === null || age < b.hit) ? exp(-2.5 * max(0, age - b.from)) : 0; if (!b.slip || k < 0.004) return s; const { p, q } = b.slip;
  return { p: s.p.map((v, i) => v + p[i] * k), q: mul(between(STILL, q, k), s.q) };
}

/** 全部的殘骸。滿了先讓不重要、快結束的 */
export function makeWrecks() {
  const rows = new Float32Array(WRECKS * KINDS.length * WRECK_ROW); let list = /** @type {Wreck[]} */ ([]), n = 0, own = 0, lost = 0, seen = 0; const loose = /** @type {Loose[]} */ ([]);
  return {
    rows, /** 這一刻要請底座畫的塊 */ loose,
    /** @param {Wreck} w */ add(w) { if (list.length >= WRECKS) { let k = -1, low = Infinity; list.forEach((x, i) => { const s = x.level * 1e4 + x.end; if (x.level <= w.level && s < low) { low = s; k = i; } }); lost++; if (k < 0) return false; list.splice(k, 1); } list.push(w); return true; },
    /** 這一刻每一塊的位置、姿態寫進表。回傳用通用外形的有幾架 @param {number} t @param {readonly number[]} eye */
    draw(t, eye) {
      list = list.filter(w => t < w.end); n = 0; own = 0; seen = 0; loose.length = 0;
      for (const w of list) {
        if (t < w.t) continue; const mine = w.own; if (mine) own++; const from = n * KINDS.length * WRECK_ROW; if (!mine) rows.fill(0, from, from + KINDS.length * WRECK_ROW);
        for (const b of w.bits) {
          const age = t - w.t; if (age > b.gone) continue; if (b.kind === 'body' && w.follow && !w.follow(t)) continue; // 模擬那一架沒了：墜毀的效果接手
          const { p, q } = bitAt(w, b, t), fade = min(1, (b.gone - age) / (w.wet ? 0.05 : 1.5)); seen++;
          if (mine) { let x = w.loose.get(b); if (!x) w.loose.set(b, x = { id: w.who ?? -1, type: mine.type, name: mine.names[b.kind], p, q, about: w.arm[b.kind] ?? [0, 0, 0], scale: 1, view: mine.view }); x.p = p; x.q = q; x.scale = max(0.001, fade); loose.push(x); continue; }
          rows.set([p[0] - eye[0], p[1] - eye[1], p[2] - eye[2], w.lenM * max(0.001, fade), q[0], q[1], q[2], q[3], w.halfM * max(0.001, fade), w.heat * exp(-age / (b.burn > 0.6 ? 7 : 1.2)) * (b.burn + 0.35), w.jet ? 1 : 0, w.seed, 0, 0, 0, 0], from + KINDS.indexOf(/** @type {any} */ (b.kind)) * WRECK_ROW);
        }
        if (!mine) n++;
      }
      return n;
    },
    clear() { list = []; n = 0; own = 0; seen = 0; loose.length = 0; },
    /** `own`＝其中幾架畫自己的塊 */ get stat() { return { live: n + own, own, bits: seen, held: list.length, lost }; }, get list() { return list; }, bytes: rows.byteLength,
  };
}
/** @typedef {ReturnType<typeof makeWrecks>} Wrecks */
