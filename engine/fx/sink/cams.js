// 導演：哪一刻看哪裡。鏡位照船的大小縮放；要緊的事照先後排，中間用遠景和貼海面的長鏡頭補。這裡用錄製的世界（起點朝 −z），外面再轉到海上。
import { alive, sample } from '../../ship/flood/record.js';
/** @typedef {import('./edit.js').Edit} Edit */
/** @typedef {import('./shape.js').Shape} Shape */
/** 鏡位的名字 @typedef {'wide' | 'low' | 'cut' | 'stern' | 'blast' | 'deck' | 'keel' | 'slick'} View */
/** @typedef {{ pos: [number, number, number], look: [number, number, number], fovDeg: number }} Eye */
const F16 = new Float32Array(16), clip = (/** @type {number} */ v) => Math.max(0, Math.min(1, v)), mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ k) => a + (b - a) * k;

/** 那一刻最大的一塊 @param {any} rec @param {number} t */
export function largest(rec, t) { let id = 0, w = -1; for (let i = 0; i < rec.nb; i++) { const b = rec.bodies[i]; if (b && b.kind !== 'turret' && alive(rec, i, t) && b.z1 - b.z0 > w) { w = b.z1 - b.z0; id = i; } } return id; }
/** 船上一點那一刻在哪 @param {any} rec @param {number} id @param {number} t @param {readonly number[]} p @returns {[number, number, number]} */
export function where(rec, id, t, p) { sample(rec, id, t, F16); const m = F16; return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; }
/** 船上的 z 現在屬於哪一塊 @param {any} rec @param {number} t @param {number} z */
export function holder(rec, t, z) { for (let i = 0; i < rec.nb; i++) { const b = rec.bodies[i]; if (b && b.kind !== 'turret' && alive(rec, i, t) && z >= b.z0 - .01 && z <= b.z1 + .01) return i; } return -1; }

/** 排鏡頭：[片子第幾秒, 鏡位] @param {any} rec @param {Edit} ed @param {boolean} brief @returns {[number, View][]} */
export function plan(rec, ed, brief) {
  /** @type {[number, View][]} */ const list = []; const len = ed.dur, keys = /** @type {[number, View, boolean][]} */ ([]), whole = rec.bodies[0].z1 - rec.bodies[0].z0, big = (/** @type {any} */ e) => { const b = rec.bodies[e.b]; return !b || b.z1 - b.z0 > whole * .3; };
  const add = (/** @type {number} */ t, /** @type {View} */ v, /** @type {boolean} */ must) => { t = Math.max(0, Math.min(len, t)); const l = list[list.length - 1]; if (l && l[1] === v) return; if (l && t - l[0] < 2.2) { if (must) l[1] = v; return; } list.push([t, v]); };
  let boom = false, broke = !!rec.before?.broke; if (rec.before?.boom?.length) { boom = true; keys.push([4, 'cut', true]); }
  for (const e of rec.ev) {
    const f = ed.inv(e.t);
    if (e.type === 'mag') { keys.push([f - 1, boom ? 'wide' : 'blast', !boom]); if (!boom) keys.push([f + 4.5, 'low', false]); boom = true; } else if (e.type === 'crackStart') keys.push([f - .4, 'cut', true]);
    else if (e.type === 'split' && !broke) { broke = true; keys.push([f + (boom ? 7 : -.3), 'cut', true]); } else if (e.type === 'breakDone') keys.push([f + 1, 'stern', false], [f + 4.5, 'cut', true]);
    else if (e.type === 'capsize' && big(e)) keys.push([f - 3.5, 'keel', false], [f + .6, 'deck', false]); else if (e.type === 'vertical' && big(e)) keys.push([f + .3, 'stern', false]); else if (e.type === 'keelBlast') keys.push([f - .3, 'low', true]);
  }
  for (let i = 0; i < rec.n; i++) if (Math.abs(rec.G[i * 6]) > 45) { keys.push([ed.inv(i * rec.dt), 'keel', false]); break; }
  const under = rec.ev.filter((/** @type {any} */ e) => e.type === 'submerged' && big(e)).map((/** @type {any} */ e) => ed.inv(e.t)); if (under.length && !brief && Math.max(...under) > len - 14) keys.push([Math.max(...under) + 1.5, 'slick', false]);
  keys.sort((a, b) => a[0] - b[0]); add(0, brief && keys[0]?.[0] < 3 ? keys[0][1] : 'wide', false); let alt = 0; const fill = /** @type {View[]} */ (['low', 'wide']), pad = (/** @type {number} */ to) => { while (to - list[list.length - 1][0] > 12) add(list[list.length - 1][0] + 8, fill[alt++ % 2], false); };
  for (const [t, v, m] of keys) { pad(t); add(t, v, m); } pad(len); return list;
}

/** @param {any} rec @param {Edit} ed @param {Shape} S @param {[number, View][]} shots */
export function makeEyes(rec, ed, S, shots) {
  const k = S.lengthM / 263, half = S.lengthM / 2, turn = rec.ev.find((/** @type {any} */ e) => e.type === 'capsize'); let most = 0; for (let i = 0; i < rec.n; i++) if (Math.abs(rec.G[i * 6]) > Math.abs(most) && Math.abs(rec.G[i * 6]) < 170) most = rec.G[i * 6];
  const side = (turn ? turn.roll : most) < 0 ? 1 : -1, split = rec.ev.find((/** @type {any} */ e) => e.type === 'split' || e.type === 'crackStart'), born = rec.bodies.find((/** @type {any} */ b) => b?.kind === 'seg'), zc = split ? split.z : born ? (born.z0 > S.z0 + 1 ? born.z0 : born.z1) : null, mag = rec.ev.find((/** @type {any} */ e) => e.type === 'mag');
  const mid = (/** @type {number} */ r) => { const id = largest(rec, r); return where(rec, id, r, rec.bodies[id].gc); };
  /** 斷開以後對準還露在水面上的那個斷口，往艙裡看 @param {number} r @returns {Eye | null} */
  const face = r => { if (zc === null) return null; let best = -1, high = -1e9; for (let i = 0; i < rec.nb; i++) { const b = rec.bodies[i]; if (!b || b.kind !== 'seg' || !alive(rec, i, r) || Math.min(Math.abs(b.z0 - zc), Math.abs(b.z1 - zc)) > .2 || b.z1 - b.z0 < S.lengthM * .07) continue; const y = where(rec, i, r, [0, S.topM * .5, zc])[1] + (b.z1 - b.z0) * .02; if (y > high) { high = y; best = i; } } if (best < 0 || high < .5) return null;
    const b = rec.bodies[best], out = Math.abs(b.z0 - zc) < .2 ? -1 : 1, B = S.beamM, mine = where(rec, best, r, [0, 0, zc]); let gap = 9 * B; for (let i = 0; i < rec.nb; i++) { const o = rec.bodies[i]; if (i === best || o?.kind !== 'seg' || !alive(rec, i, r) || Math.min(Math.abs(o.z0 - zc), Math.abs(o.z1 - zc)) > S.lengthM * .03) continue; const c = where(rec, i, r, [0, S.topM, zc]); if (c[1] > -2) gap = Math.min(gap, Math.hypot(c[0] - mine[0], c[2] - mine[2])); }
    // 另一截還靠在旁邊：退到舷側，從張開的縫斜著看進去；漂遠了才繞到斷口正面
    const u = clip((gap / B - 1.6) / 1.6); if (u < 1) { const w = where(rec, best, r, [0, S.topM * .45, zc]), a = { pos: [w[0] + side * 2.3 * B, Math.max(w[1] + .85 * B, S.topM + .3 * B), w[2] + out * 1.15 * B], look: [w[0], Math.max(1, w[1] - .1 * B), w[2] - out * .1 * B], fovDeg: 46 }; return /** @type {Eye} */ (a); }
    const look = where(rec, best, r, [0, S.topM * .35, zc - out * B * .25]), pos = where(rec, best, r, [side * .6 * B, S.topM * .7, zc + out * 1.45 * B]); pos[1] = Math.max(2.4, look[1] + .12 * B, Math.min(pos[1], look[1] + B)); look[1] = Math.max(look[1], 1); return { pos, look, fovDeg: 45 }; };
  /** @type {Record<View, (r: number, f: number) => Eye>} */
  const V = {
    wide: r => { const c = mid(r); return { pos: [c[0] + side * 330 * k, 62 * k + 8, c[2] - 250 * k], look: [c[0], Math.max(2, c[1] * .4 + 6 * k), c[2]], fovDeg: 40 }; },
    low: r => { const c = mid(r); return { pos: [c[0] + side * 760 * k, 3.4 + 2 * k, c[2] - 170 * k], look: [c[0], Math.max(12 * k, c[1] * .4), c[2]], fovDeg: 21 }; },
    cut: r => { const e = face(r); if (e) return e; const z = zc ?? 0, id = holder(rec, r, z), c = id < 0 ? mid(r) : where(rec, id, r, [0, 2, z]); return { pos: [c[0] + side * 150 * k, Math.max(5, 24 * k), c[2] - 60 * k], look: [c[0], Math.max(2, Math.min(c[1], 20 * k)), c[2]], fovDeg: 40 }; },
    stern: r => { const id = holder(rec, r, S.z1 - half * .1), c = id < 0 ? mid(r) : where(rec, id, r, [0, S.keelM * .4, S.z1 - half * .1]); return { pos: [c[0] + side * 175 * k, 3 + 3 * k, c[2] + 130 * k], look: [c[0], Math.max(8 * k, c[1] * .7), c[2] - 25 * k], fovDeg: 48 }; },
    blast: (r, f) => { const c = mag ? mag.p : mid(r), u = clip((f - (mag ? ed.inv(mag.t) : 0) + .6) / 6), D = 1500 * Math.max(.35, k); return { pos: [c[0] + side * D * .8, 40 * k + 14, c[2] - D * .6], look: [c[0], mix(20 * k, 240 * k, u), c[2]], fovDeg: mix(16, 38, u) }; },
    deck: r => { const c = mid(r); return { pos: [c[0] - side * 95 * k, Math.max(66 * k + 4, c[1] + 130 * k), c[2] - 150 * k], look: [c[0], Math.max(0, c[1]), c[2]], fovDeg: 48 }; },
    keel: r => { const c = mid(r); return { pos: [c[0] + side * 270 * k, 6 * k + 2.4, c[2] - 100 * k], look: [c[0], Math.max(9 * k, c[1]), c[2]], fovDeg: 44 }; },
    slick: r => { const c = mid(r); return { pos: [c[0] + side * 170 * k, 210 * k + 10, c[2] - 220 * k], look: [c[0], 0, c[2]], fovDeg: 46 }; },
  };
  return { side, zc, names: /** @type {View[]} */ (Object.keys(V)), view: (/** @type {View} */ n, /** @type {number} */ f) => V[n](ed.map(f), f),
    /** 導演選的 @param {number} f */ at(f) { let i = 0; while (i + 1 < shots.length && f >= shots[i + 1][0]) i++; const e = V[shots[i][1]](ed.map(f), f); if (e.pos[1] < 1.9) e.pos[1] = 1.9; return { ...e, shot: i, name: shots[i][1] }; } };
}
