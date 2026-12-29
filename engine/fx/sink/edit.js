// 剪接：錄好的一卷有的地方幾十秒沒事，有的地方一瞬間。安靜的快轉、要緊的放慢、太長就跳過一段，湊成講好的長度。
// 時間有兩種：`f`＝片子放到第幾秒，`r`＝錄製的第幾秒。
import { alive, glob } from '../../ship/flood/record.js';
/** 一段。`sp` 幾倍速；`cut`＝和前一段不連續；`later`＝跳過了幾分鐘（進水的時鐘） @typedef {{ r0: number, r1: number, sp: number, cut: boolean, later: number, f0: number, f1: number, done?: boolean }} Seg */
/** @typedef {{ segs: Seg[], dur: number, map(f: number): number, inv(r: number): number, speed(f: number): number, cutIn(f0: number, f1: number): Seg | null }} Edit */
/** 最要緊的四種，前後放慢 */ const KEY = new Set(['crackStart', 'split', 'breakDone', 'mag']);
/** 正常速度看的 */ const BUSY = new Set(['impact', 'splash', 'capsize', 'vertical', 'turretOff', 'keelBlast', 'hit', 'bridgeOff', 'funnelOff', 'submerged', 'lightsOut', 'deckEdge']);
/** 精簡版以哪一件為中心，前面的先 */ const TOP = ['mag', 'breakDone', 'split', 'crackStart', 'capsize', 'vertical', 'submerged'];
export const SLOW = .45, FAST = 8;

/** @param {any} rec @param {{ lo?: number, hi?: number, brief?: boolean }} [o] 片長的下限與上限（秒）；`brief`＝只留開場兩秒和最要緊的那一段 @returns {Edit} */
export function edit(rec, { lo = 45, hi = 60, brief = false } = {}) {
  const n = rec.n, dt = rec.dt, end = (n - 1) * dt, evs = rec.ev, sp = new Float32Array(n), near = (/** @type {number} */ r, /** @type {Set<string>} */ k, /** @type {number} */ a, /** @type {number} */ b) => evs.some((/** @type {any} */ e) => k.has(e.type) && r >= e.t - a && r <= e.t + b);
  let r90 = -1, r120 = -1; for (let i = 0; i < n; i++) { const h = Math.abs(rec.G[i * 6]); if (r90 < 0 && h >= 90) r90 = i; if (r120 < 0 && h >= 120) r120 = i; }
  const roll = r90 >= 0 && r120 > r90 ? Math.max(.35, Math.min(1, (r120 - r90) * dt / 9)) : 1;   // 翻過去的那一下至少看 9 秒
  for (let i = 0; i < n; i++) {
    let act = 0; for (let id = 0; id < rec.nb; id++) { const b = rec.bodies[id]; if (!b || b.kind === 'turret' || !alive(rec, id, i * dt)) continue; const k = (i * rec.nbMax + id) * 8; act = Math.max(act, Math.hypot(rec.K[k + 3], rec.K[k + 4], rec.K[k + 5]) * 57.3 / 1.5, Math.abs(rec.K[k + 1]) / .8); }
    let s = act > 1 || near(i * dt, BUSY, 1.5, 2.5) ? 1 : FAST; if (r90 >= 0 && i >= r90 && i <= r120) s = Math.min(s, roll); if (near(i * dt, KEY, .7, 2.2)) s = SLOW; sp[i] = s;
  }
  /** @type {Seg[]} */ let segs = []; const make = (/** @type {number} */ r0, /** @type {number} */ r1, /** @type {number} */ s, cut = false) => ({ r0, r1, sp: s, cut, later: 0, f0: 0, f1: 0 });
  for (let i = 0; i < n - 1;) { let j = i + 1; while (j < n - 1 && sp[j] === sp[i]) j++; segs.push(make(i * dt, j * dt, sp[i])); i = j; }
  for (let i = 1; i < segs.length; i++) if (segs[i].r1 - segs[i].r0 < 1 && segs[i].sp > segs[i - 1].sp) { segs[i - 1].r1 = segs[i].r1; segs.splice(i--, 1); }
  const dark = evs.find((/** @type {any} */ e) => e.type === 'lightsOut'), long = () => segs.reduce((a, s) => a + (s.r1 - s.r0) / s.sp, 0), tail = () => segs[segs.length - 1], holds = (/** @type {Seg} */ s, /** @type {any} */ e) => !!e && e.t >= s.r0 && e.t <= s.r1;
  const slower = (/** @type {number[]} */ list) => { for (const to of list) for (const s of segs) if (s.sp > to && long() < lo) s.sp = to; };
  if (brief) {
    let mid = null; for (const k of TOP) if ((mid = evs.find((/** @type {any} */ e) => e.type === k))) break; const at = mid ? mid.t : end * .6, keep = [[0, 2], [Math.max(2.5, at - hi * .3), Math.min(end, at + hi * .5)]];
    const all = segs; segs = []; for (const s of all) for (const [i, [a, b]] of keep.entries()) { const r0 = Math.max(s.r0, a), r1 = Math.min(s.r1, b); if (r1 - r0 > .05) segs.push(make(r0, r1, Math.min(s.sp, i ? 2.5 : 1))); }
    for (let i = 1; i < segs.length; i++) if (segs[i].r0 > segs[i - 1].r1 + .2) segs[i].cut = true;
    for (let g = 0; g < 9 && long() < lo && tail().r1 < end; g++) tail().r1 = Math.min(end, tail().r1 + (lo - long() + .5) * tail().sp);
    slower([1]);
  } else {
    // 太長：把最長的快轉段中間剪掉，頭尾各留 0.8 秒
    for (let g = 0; g < 60 && long() > hi - 3; g++) { let k = -1, most = 4; segs.forEach((s, i) => { if (s.sp >= FAST && !s.done && s.r1 - s.r0 > most && !holds(s, dark)) { most = s.r1 - s.r0; k = i; } }); if (k < 0) break; const s = segs[k]; segs.splice(k, 1, { ...s, r1: s.r0 + .8, done: true }, { ...make(s.r1 - .8, s.r1, s.sp, true), done: true }); }
    // 還是太長：要緊的前 3 秒、後 5～11 秒留著（分開以後多留，斷口要張開才看得到艙裡），其他的先剪短、再整段拿掉
    if (long() > hi) {
      const wide = (/** @type {any} */ e) => { const b = rec.bodies[e.b]; return !b || b.z1 - b.z0 > (rec.bodies[0].z1 - rec.bodies[0].z0) * .3; }, main = evs.filter((/** @type {any} */ e) => KEY.has(e.type) || ((e.type === 'capsize' || e.type === 'submerged') && wide(e))), safe = main.map((/** @type {any} */ e) => [e.t - 3, e.t + (e.type === 'breakDone' ? 11 : e.type === 'mag' || e.type === 'split' ? 8 : 5)]); safe.push([0, 2.5]); if (r90 >= 0 && r120 > r90) safe.push([r90 * dt - 1, r120 * dt]);
      const edges = [...new Set(safe.flat())]; for (const e of edges) { const i = segs.findIndex(s => e > s.r0 + .05 && e < s.r1 - .05); if (i >= 0) { const s = segs[i]; segs.splice(i, 1, { ...s, r1: e }, make(e, s.r1, s.sp)); } }
      const free = (/** @type {Seg} */ s) => !safe.some((/** @type {number[]} */ w) => (s.r0 + s.r1) / 2 > w[0] && (s.r0 + s.r1) / 2 < w[1]) && !holds(s, dark), size = (/** @type {Seg} */ s) => (s.r1 - s.r0) / s.sp;
      const longest = (/** @type {number} */ over) => { let k = -1, most = over; segs.forEach((s, i) => { if (free(s) && size(s) > most) { most = size(s); k = i; } }); return k; };
      for (let g = 0, k; g < 60 && long() > hi && (k = longest(3.2)) >= 0; g++) { const s = segs[k], h = Math.max(1, Math.min(size(s) / 2 - .3, (size(s) - (long() - hi)) / 2)) * s.sp; segs.splice(k, 1, { ...s, r1: s.r0 + h }, make(s.r1 - h, s.r1, s.sp, true)); }
      for (let g = 0, k; g < 60 && long() > hi && (k = longest(0)) >= 0; g++) { segs.splice(k, 1); if (segs[k]) segs[k].cut = true; }
    }
    for (let i = 1; i < segs.length - 1; i++) { const s = segs[i]; if ((s.r1 - s.r0) / s.sp < .5 && (s.cut || segs[i + 1].cut) && !holds(s, dark)) { segs.splice(i--, 1); segs[i + 1].cut = true; } }   // 一閃就過的碎片不留
    slower([4, 2, 1.2, 1]);
  }
  for (let g = 0; g < 40 && long() > hi + .01; g++) { const s = tail(), take = (long() - hi) * s.sp; if (s.r1 - s.r0 > 1.2) s.r1 -= Math.min(s.r1 - s.r0 - 1, take); else if (segs.length > 1) segs.pop(); else break; }
  const clock = [0, 0, 0, 0, 0, 0], tf = (/** @type {number} */ r) => glob(rec, r, clock)[4]; let f = 0;
  segs.forEach((s, i) => { if (s.cut) s.later = Math.max(0, (tf(s.r0) - tf(segs[i - 1].r1)) / 60); s.f0 = f; f += (s.r1 - s.r0) / s.sp; s.f1 = f; });
  return { segs, dur: f,
    map(t) { if (t <= 0) return segs[0].r0; for (const s of segs) if (t <= s.f1) return s.r0 + (t - s.f0) * s.sp; return tail().r1; },
    inv(r) { for (const s of segs) if (r <= s.r1 + 1e-6) return r < s.r0 ? s.f0 : s.f0 + (r - s.r0) / s.sp; return f; },
    speed(t) { for (const s of segs) if (t <= s.f1) return s.sp; return 1; },
    cutIn(a, b) { return segs.find(s => s.cut && s.f0 > a && s.f0 <= b) ?? null; } };
}
/** 片長：第一次完整看、之後短的；大船各多一倍上下 @param {number} lengthM @param {boolean} brief */
export const length = (lengthM, brief) => (lengthM > 170 ? brief ? { lo: 22, hi: 30, brief } : { lo: 45, hi: 60, brief } : brief ? { lo: 9, hi: 12, brief } : { lo: 26, hi: 35, brief });
