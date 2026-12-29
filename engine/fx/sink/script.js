// 腳本版備案：錄不出來，或錄出來和模擬定案的不一樣時用。照定案的種類、從那一刻的姿態，算一卷同樣格式的動作，後面的船艙、鏡頭、效果都不用改。
// 只有動作是排好的，沒有物理；同一組輸入每次一樣。
import { dice, shapeOf } from './shape.js';
/** @typedef {{ sink: any, verdict: import('./judge.js').Verdict, heelDeg?: number, trimDeg?: number, sinkM?: number, depth: number | readonly [number, number, number], boom?: readonly string[], broke?: boolean, seed?: number }} Ask `boom`、`broke`＝交接以前就爆過的彈藥庫、已經斷了 */
const DT = .2, NB = 20, D = Math.PI / 180, clip = (/** @type {number} */ v) => Math.max(0, Math.min(1, v)), ease = (/** @type {number} */ v) => { const u = clip(v); return u * u * (3 - 2 * u); }, G = 9.8;
/** 沉下去：先慢後快，到最快就不再加 @param {number} u 開始沉幾秒 @param {number} top 最快每秒幾公尺 */
const fall = (u, top) => { if (u <= 0) return 0; const a = top / 9, k = top / a; return u < k ? a * u * u / 2 : a * k * k / 2 + top * (u - k); };

/** @param {Ask} o @returns {import('./tape.js').Tape} */
export function script(o) {
  const S = shapeOf(o.sink), M = S.P.M, NS = M.NS, R = dice(o.seed ?? 1), c = o.verdict.sinkClass, also = o.verdict.also ?? [], has = (/** @type {string} */ k) => c === k || also.includes(k);
  const L = S.lengthM, top = Math.max(2.2, 7 * Math.sqrt(L / 260)), k = Math.max(.45, Math.min(1.1, Math.sqrt(L / 260))), sea = Math.min(...[o.depth].flat().map(Number)), draft = -S.keelM;
  const h0 = o.heelDeg ?? 0, p0 = o.trimDeg ?? 0, y0 = o.sinkM ?? 0, dir = c === 'cap-left' || c === 'capsize-explode' || also.includes('cap-left') ? -1 : c === 'cap-right' || also.includes('cap-right') ? 1 : 0, lean = dir || Math.sign(h0) || (R() < .5 ? -1 : 1);
  const mi = /^magazine-(\d+)$/.exec(c), mag = mi ? o.sink.magazines[+mi[1] - 1] ?? null : null, big = c === 'capsize-explode' ? o.sink.magazines[0] ?? null : null, ends = has('stern') ? -1 : has('bow') ? 1 : 0;
  // 什麼時候翻、什麼時候斷
  const turn = dir ? 24 * k : -1, boomAt = mag ? (o.boom?.includes(mag.id) ? 0 : .6) : big ? turn + 6 * k : -1, parts = mag || big || has('break') || o.broke, tear = !parts ? -1 : o.broke || boomAt === 0 ? 0 : mag || big ? boomAt : 5 * k;
  const want = mag ?? big ? ((mag ?? big).z0 + (mag ?? big).z1) / 2 : S.z0 + L * .47, zc = S.cuts.length ? S.cuts.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)) : want;
  /** @type {any[]} */ const bodies = [{ id: 0, name: 'hull', kind: 'hull', segs: M.SEGS?.map((/** @type {any} */ s) => s[0]) ?? [], z0: S.z0, z1: S.z1, t0: 0, t1: tear }];
  if (tear >= 0) for (const [z0, z1] of [[S.z0, zc], [zc, S.z1]]) bodies.push({ id: bodies.length, name: `part${bodies.length}`, kind: 'seg', segs: [], z0, z1, t0: tear, t1: -1 });
  for (const b of bodies) { b.p0 = null; b.gc = [0, (S.topM + S.keelM) / 2 * .6, (b.z0 + b.z1) / 2]; }

  /** 整艘（還沒斷）的 [橫傾, 縱傾, 沉幾公尺] @param {number} t */
  const whole = t => {
    let h = h0, p = p0, y = y0;
    if (dir) { const u = t / turn, w = Math.min(1, u) ** 2.2; h = h0 + (dir * 92 - h0) * w + dir * 80 * ease((t - turn) / (16 * k)); p += ends * 9 * ease(t / (40 * k)); y += draft * .55 * ease(t / turn) + fall(t - turn - 12 * k, top); }
    else if (ends) { p = p0 + ends * (10 * ease(t / (22 * k)) + 34 * ease((t - 14 * k) / (26 * k))); h = h0 + lean * 7 * ease(t / (30 * k)); y += draft * .5 * ease(t / (24 * k)) + L * .16 * ease((t - 14 * k) / (24 * k)) + fall(t - 34 * k, top); }
    else { h = h0 + lean * (c === 'even' ? 3 : 8) * ease(t / (28 * k)); p = p0 + 2 * ease(t / (30 * k)); y += (S.topM + .5) * ease(t / (32 * k)) ** 1.4 + fall(t - 28 * k, top); }
    return [h, p, y];
  };
  const cut = whole(Math.max(0, tear)), spin = [1, 2].map(() => (R() - .5) * 18);
  /** 一塊的 [橫傾, 縱傾, 重心 x, y, z] @param {any} b @param {number} t @param {number[]} out */
  function pose(b, t, out) {
    const [h, p, y] = b.id && t > tear ? cut : whole(t); let hh = h, pp = p, yy = y, z = 0, u = t - tear;
    const c0 = Math.cos(p * D), s0 = Math.sin(p * D), dz = b.gc[2]; yy = b.gc[1] * Math.cos(h * D) * c0 - y - dz * -s0 * 1;   // 斷開那一刻兩半還接在原來的位置
    z = dz * c0;
    if (b.id) { const sg = b.id === 1 ? 1 : -1, len = b.z1 - b.z0, quick = len < L * .4 ? 1 : 1.35, m = (len / 2) * .55; pp = p - sg * (mag || big ? 62 : 48) * ease((u - .3) / (17 * k * quick)); hh = h + spin[b.id - 1] * ease(u / (20 * k)) + (dir ? dir * 60 * ease(u / (18 * k)) : 0); z -= sg * 7 * ease(u / (8 * k)) * k; yy -= m * .35 * ease(u / (14 * k * quick)) + fall(u - 9 * k * quick, top * 1.1); }
    out[0] = hh; out[1] = pp; out[2] = 0; out[3] = yy; out[4] = z; return out;
  }
  // 逐格寫：位置、水線、進水、事件
  const most = Math.ceil(160 / DT), P = new Float32Array(most * NB * 7), K = new Float32Array(most * NB * 8), W = new Float32Array(most * NS * 8).fill(NaN), GG = new Float32Array(most * 6), fl = new Float32Array(most * M.C.length), ev = /** @type {any[]} */ ([]);
  const q = [0, 0, 0, 0, 0], m = [0, 0, 0, 0, 0, 0, 0, 0, 0], rings = Array.from({ length: NS }, (_, i) => S.section(M.Z[i])), flags = new Map(), low = new Map(), cap = M.C.reduce((/** @type {number} */ a, /** @type {any} */ r) => a + r.cap, 0) * 1.025; let n = 0, stop = 160, dark = -1; const hold = Math.max(4, 6 * k);
  const set = (/** @type {number[]} */ e) => { const ch = Math.cos(e[0] * D), sh = -Math.sin(e[0] * D), cp = Math.cos(e[1] * D), sp = -Math.sin(e[1] * D); m[0] = ch; m[1] = -sh; m[2] = 0; m[3] = cp * sh; m[4] = cp * ch; m[5] = -sp; m[6] = sp * sh; m[7] = sp * ch; m[8] = cp; };
  const world = (/** @type {any} */ b, /** @type {number[]} */ l) => { const x = l[0] - b.gc[0], y = l[1] - b.gc[1], z = l[2] - b.gc[2]; return [q[2] + m[0] * x + m[1] * y + m[2] * z, q[3] + m[3] * x + m[4] * y + m[5] * z, q[4] + m[6] * x + m[7] * y + m[8] * z]; };
  const say = (/** @type {number} */ t, /** @type {string} */ type, /** @type {any} */ b, /** @type {number[]} */ lp, more = {}) => ev.push({ t: +t.toFixed(2), tf: Math.round(t * 20), type, b: b.id, p: world(b, lp), lp, ...more });
  const once = (/** @type {string} */ key) => (flags.has(key) ? false : (flags.set(key, 1), true));
  for (; n < most && n * DT <= stop; n++) {
    const t = n * DT; let main = bodies[0], span = 0, wet = 0;
    for (const b of bodies) {
      const on = t >= b.t0 - 1e-6 && (b.t1 < 0 || t < b.t1); if (!on) continue; pose(b, t, q); set(q);
      let hi = -1e9, lo = 1e9; for (const z of [b.z0, b.gc[2], b.z1]) for (const x of [-1, 1]) for (const y of [S.keel(z), S.deck(z)]) { const w = world(b, [x * S.beamM * .36, y, z])[1]; hi = Math.max(hi, w); lo = Math.min(lo, w); }
      const rest = low.get(b.id); if (lo < -sea) { q[3] += -sea - lo; if (rest === undefined) low.set(b.id, t); } if (rest !== undefined) { const f = Math.exp(-(t - rest) * .5); q[0] = b.hold[0] + (q[0] - b.hold[0]) * 0; q[1] = b.hold[1] * f; set(q); } else b.hold = [q[0], q[1]];
      // 轉向：先繞船長軸、再繞橫軸
      const a = -q[0] * D / 2, e = -q[1] * D / 2, sa = Math.sin(a), ca = Math.cos(a), se = Math.sin(e), ce = Math.cos(e), at = (n * NB + b.id) * 7; P[at] = q[2]; P[at + 1] = q[3]; P[at + 2] = q[4]; P[at + 3] = se * ca; P[at + 4] = -se * sa; P[at + 5] = ce * sa; P[at + 6] = ce * ca;
      const big1 = b.z1 - b.z0 > L * .3; if (b.z1 - b.z0 > span) { span = b.z1 - b.z0; main = b; }
      if (t === 0 && mag && boomAt > 0) dark = boomAt;
      if (mag && t >= boomAt && boomAt > 0 && once('mag')) say(t, 'mag', b, [0, -3, (mag.z0 + mag.z1) / 2], { id: mag.id, yield: mag.tons / 3 || 40, cause: 'direct' });
      if (big && t >= boomAt - DT && once('mag')) say(t, 'mag', b, [0, -3, (big.z0 + big.z1) / 2], { id: big.id, yield: big.tons / 3 || 60, cause: 'roll' });
      if (has('hangar') && t >= .8 && once('gas')) for (const g of o.sink.magazines) if (g.kind === 'gas' && !o.boom?.includes(g.id)) say(t, 'mag', b, [0, 2, (g.z0 + g.z1) / 2], { id: g.id, yield: 6, cause: 'fire' });
      if (tear > 1 && has('break') && t >= tear - 3 * k && once('crack')) say(t, 'crackStart', b, [0, S.topM * .7, zc], { z: zc });
      if (b.id === 1 && once('split')) { say(t, 'split', b, [0, 0, zc], { z: zc, a: 1, b: 2 }); }
      if (b.id === 1 && t > tear + 4 * k && once('done')) say(t, 'breakDone', b, [0, 0, zc], { z: zc });
      if (big1 && Math.abs(q[0]) > 14 && once('edge')) say(t, 'deckEdge', b, [Math.sign(q[0]) * S.beamM / 2, S.topM, b.gc[2]], { side: Math.sign(q[0]) });
      if (big1 && Math.abs(q[0]) >= 90 && once('cap')) say(t, 'capsize', b, [0, 0, b.gc[2]], { roll: q[0] });
      if (Math.abs(q[1]) >= 60 && once(`up${b.id}`)) say(t, 'vertical', b, [0, 0, b.gc[2]], { pitch: q[1] });
      if (hi < -.3 && once(`sub${b.id}`)) { say(t, 'submerged', b, [0, 0, b.gc[2]], { r: (b.z1 - b.z0) * .45 }); b.under = t; }
      if (rest === undefined && low.has(b.id)) say(t, 'bottom', b, [0, S.keelM, b.gc[2]], { v: top });
      // 水線：每一站的外框和海面交在哪裡，浸在水裡多少
      for (let i = 0; i < NS; i++) { const zs = M.Z[i]; if (zs < b.z0 || zs > b.z1) continue; const ring = rings[i], o8 = (n * NS + i) * 8; let area = 0, px = 0, py = 0, had = false, fx = 0, fy = 0, xa = 1e9, xb = -1e9, za = 0, zb = 0; const go = (/** @type {number} */ x, /** @type {number} */ y) => { if (had) area += px * y - x * py; else { had = true; fx = x; fy = y; } px = x; py = y; };
        for (let j = 0; j < ring.length; j++) { const A = ring[j], B = ring[(j + 1) % ring.length], wa = world(b, [A[0], A[1], zs]), wb = world(b, [B[0], B[1], zs]); if (wa[1] <= 0) go(A[0], A[1]); if ((wa[1] <= 0) !== (wb[1] <= 0)) { const f = wa[1] / (wa[1] - wb[1]), x = wa[0] + (wb[0] - wa[0]) * f, z = wa[2] + (wb[2] - wa[2]) * f; go(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f); if (x < xa) { xa = x; za = z; } if (x > xb) { xb = x; zb = z; } } }
        if (had) area += px * fy - fx * py; W[o8 + 6] = Math.abs(area) / 2; W[o8 + 7] = n ? (W[o8 + 6] - (W[o8 + 6 - NS * 8] || 0)) / DT : 0; if (xa < 1e8) { W[o8] = xa; W[o8 + 1] = 0; W[o8 + 2] = za; W[o8 + 3] = xb; W[o8 + 4] = 0; W[o8 + 5] = zb; } wet += W[o8 + 6] * M.DZ[i]; K[(n * NB + b.id) * 8 + 6] += W[o8 + 6] * M.DZ[i]; }
      const v = (n * NB + b.id) * 8; if (n && t - DT >= b.t0 - 1e-6) { const w0 = at - NB * 7; for (let j = 0; j < 3; j++) K[v + j] = (P[at + j] - P[w0 + j]) / DT; K[v + 3] = -(q[1] - b.was[1]) * D / DT; K[v + 5] = -(q[0] - b.was[0]) * D / DT; K[v + 7] = (K[v + 6] - K[v - NB * 8 + 6]) / DT; } b.was = [q[0], q[1]];
    }
    pose(main, t, q); if (main.hold && low.has(main.id)) q[0] = main.hold[0]; set(q);
    if (dark < 0 && (Math.abs(q[0]) > 55 || Math.abs(q[1]) > 24 || wet > S.lengthM * S.beamM * (S.topM - S.keelM) * .8 || (tear >= 0 && t >= tear))) dark = t; if (dark >= 0 && t >= dark && once('dark')) say(t, 'lightsOut', main, main.gc, { cause: mag ? 'mag' : 'list' });
    // 進水：每一艙照它現在有多深，慢慢滿
    let all = 0; for (let j = 0; j < M.C.length; j++) { const r = M.C[j], b = bodies.find(x => x.kind !== 'hull' && t >= x.t0 && (r.z0 + r.z1) / 2 >= x.z0 && (r.z0 + r.z1) / 2 < x.z1) ?? bodies[0]; if (b !== main) { pose(b, t, q); set(q); } const y = world(b, [(r.x0 + r.x1) / 2, r.y0, (r.z0 + r.z1) / 2])[1]; if (b !== main) { pose(main, t, q); set(q); } const was = n ? fl[(n - 1) * M.C.length + j] : r.cap * 1.025 * clip(-(y + 6) / 30) * .3, open = clip(-(y + draft * (r.kind === 'up' ? 0 : .72)) / (draft * .8)); const now = Math.min(r.cap * 1.025, was + r.cap * 1.025 * open * DT / (14 * k)); fl[n * M.C.length + j] = now; all += now;
      if (now > r.cap * .45 && once(`air${j}`) && ev.filter(x => x.type === 'airJet').length < 14) ev.push({ t, tf: t * 20, type: 'airJet', b: b.id, p: world(b, [(r.x0 + r.x1) / 2, r.y1, (r.z0 + r.z1) / 2]), lp: [(r.x0 + r.x1) / 2, r.y1, (r.z0 + r.z1) / 2], rate: r.cap / 10, dur: 3, comp: r.id }); }
    GG.set([q[0], q[1], -(q[3] - main.gc[1]), Math.min(all, cap), t * 20, dark >= 0 && t >= dark ? 0 : 1], n * 6);
    const left = bodies.filter(b => t >= b.t0 && (b.t1 < 0 || t < b.t1)); if (stop === 160 && left.every(b => b.under >= 0 || low.has(b.id))) stop = t + hold;
  }
  for (const b of bodies) { delete b.hold; delete b.was; delete b.under; }
  return { ver: 1, scripted: true, seed: o.seed ?? 1, dt: DT, n, dur: (n - 1) * DT, NS, nb: bodies.length, nbMax: NB, bodies, P: P.slice(0, n * NB * 7), K: K.slice(0, n * NB * 8), W: W.slice(0, n * NS * 8), G: GG.slice(0, n * 6), fl: fl.slice(0, n * M.C.length), ev: ev.sort((a, b) => a.t - b.t), stZ: [...M.Z], stDz: [...M.DZ], comp: M.C.map((/** @type {any} */ r) => r.id), t0: 0, tf0: 0, case: 'script', knobs: {}, before: { boom: [...(o.boom ?? [])], broke: !!o.broke } };
}
