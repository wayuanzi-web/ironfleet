// 地形：高度、坡、地面種類、建物、彈坑、殘骸，和「一條線有沒有打到」。資料是場景檔原樣（［東，北］公尺），查詢一律用引擎座標（x 東、z 南）。
// 高度的算法和場景工具的展示頁同一套：從最細的一塊找起，塊的邊緣 2 格內漸變到外面那一塊。超出範圍＝最近的邊緣那一點。
import { groundCells } from './cells.js';
import { clamp } from './num.js';

/** @typedef {{ x0: number, n0: number, x1: number, n1: number, step: number, nx: number, ny: number, scale: number, base: number, v: Int16Array }} Block */
/** @typedef {{ i: number, id: string, x: number, z: number, lo: number, hi: number, hw: number, hd: number, s: number, c: number, r: number, tag: string | null, mat: string }} Prop `s` `c`＝朝向的 sin、cos；`hw` `hd`＝半寬、半深 */
/** @typedef {{ info: any, height: ArrayBuffer, png?: ArrayBuffer | Uint8Array | null, ground?: Uint8Array | null, anchors?: any }} Files 場景的四個檔：`terrain.json`、`height.bin`、`ground.png` 原檔、`anchors.json`（可省：組開場給的 `setup.world.anchors` 已經含場景的接點，兩邊都有就用那一份）。`ground`＝已經解好的每一格號碼，有給就不看 `png` */

const COARSE = 128, CELL = 128, NEVER = -1e4;
/** 炸掉的建物剩幾成高 */
const RUBBLE = .25;
/** 地面種類給的掩蔽 0–1【預設】；沒列的是 0 */
const HIDE = { jungle: .6, forest: .6, rubble: .5, rock: .3, reef: .1, grass: .1 };
/** 建物後面的掩蔽，看材質【預設】 */
const WALL = { concrete: .85, soil: .8, steel: .6, wood: .4 };

/** 不會變的那一半：一個場景配一次，同一頁兩場可以共用 @param {Files} f */
export function makeGround(f) {
  const t = f.info, blocks = /** @type {Block[]} */ ([...t.height, ...(t.outer ? [t.outer.height] : [])].map((/** @type {any} */ b) => ({
    x0: b.at[0], n0: b.at[1], x1: b.at[0] + (b.nx - 1) * b.stepM, n1: b.at[1] + (b.ny - 1) * b.stepM, step: b.stepM, nx: b.nx, ny: b.ny, scale: b.scaleM ?? .05, base: b.baseM ?? 0, v: new Int16Array(f.height, b.offset, b.nx * b.ny),
  })).sort((a, b) => a.step - b.step));
  const wide = blocks.reduce((p, b) => (b.x1 - b.x0) * (b.n1 - b.n0) > (p.x1 - p.x0) * (p.n1 - p.n0) ? b : p);
  /** 沒有彈坑的地面高 */
  const bare = (/** @type {number} */ x, /** @type {number} */ z) => { const e = clamp(x, wide.x0, wide.x1), n = clamp(-z, wide.n0, wide.n1); return look(blocks, e, n, 0); };

  // 粗格：每一格裡最高的地面，給長的視線跳著走
  const cw = (wide.x1 - wide.x0) / COARSE, ch = (wide.n1 - wide.n0) / COARSE, high = new Float32Array(COARSE * COARSE).fill(NEVER); let peak = NEVER;
  for (const b of blocks) for (let j = 0; j < b.ny; j++) {
    const n = b.n0 + j * b.step, q0 = Math.max(0, Math.floor((n - b.step - wide.n0) / ch)), q1 = Math.min(COARSE - 1, Math.floor((n + b.step - wide.n0) / ch));
    for (let i = 0; i < b.nx; i++) {
      const h = b.v[j * b.nx + i] * b.scale + b.base, e = b.x0 + i * b.step, p0 = Math.max(0, Math.floor((e - b.step - wide.x0) / cw)), p1 = Math.min(COARSE - 1, Math.floor((e + b.step - wide.x0) / cw));
      if (h > peak) peak = h;
      for (let q = q0; q <= q1; q++) for (let p = p0; p <= p1; p++) if (h > high[q * COARSE + p]) high[q * COARSE + p] = h;
    }
  }
  const props = /** @type {Prop[]} */ ([]), hold = new Map(), solids = /** @type {number[]} */ ([]);
  (t.props ?? []).forEach((/** @type {any} */ p, /** @type {number} */ i) => {
    const a = (p.hdg ?? 0) * Math.PI / 180, [w, d] = p.sizeM ?? [4, 4], x = p.at[0], z = -p.at[1], lo = bare(x, z), q = { i, id: p.id, x, z, lo, hi: lo + (p.heightM ?? 3), hw: w / 2, hd: d / 2, s: Math.sin(a), c: Math.cos(a), r: Math.hypot(w, d) / 2, tag: p.tag ?? null, mat: p.mat ?? 'concrete' };
    props.push(q); if ((p.collide ?? 'box') === 'none') return;
    solids.push(i);
    for (let u = Math.floor((x - q.r) / CELL); u <= Math.floor((x + q.r) / CELL); u++) for (let v = Math.floor((z - q.r) / CELL); v <= Math.floor((z + q.r) / CELL); v++) put(hold, u, v, i);
  });
  const gm = t.groundM, cells = f.ground ?? (f.png ? groundCells(f.png, t) : null), gn = cells ? Math.round(Math.sqrt(cells.length)) : 0, ids = t.ground.map((/** @type {any} */ g) => g.id);
  return {
    info: t, blocks, wide, bare, peak, props, /** 每一格的號碼（`info.ground` 的第幾個），畫地面用；沒有圖是 null */ map: cells ? { cells, n: gn, m: gm } : null, hold, solids: new Set(solids), high, cw, ch, anchors: f.anchors?.anchors ?? {}, zones: t.zones ?? [],
    /** 地面種類；沒有圖就全部當第一種 */
    kind(/** @type {number} */ x, /** @type {number} */ z) { if (!gn) return ids[0] ?? 'soil'; const R = gn * gm / 2, i = clamp(Math.floor((x + R) / gm), 0, gn - 1), j = clamp(Math.floor((z + R) / gm), 0, gn - 1); return ids[/** @type {Uint8Array} */ (cells)[j * gn + i]] ?? ids[0]; },
    /** 這附近最細的格距 */
    step(/** @type {number} */ x, /** @type {number} */ z) { for (const b of blocks) if (x >= b.x0 && x <= b.x1 && -z >= b.n0 && -z <= b.n1) return b.step; return wide.step; },
  };
}
/** @typedef {ReturnType<typeof makeGround>} Ground */
const key = (/** @type {number} */ u, /** @type {number} */ v) => (u + 4096) * 8192 + v + 4096;
function put(/** @type {Map<number, number[]>} */ m, /** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ i) { const k = key(u, v), l = m.get(k); if (l) l.push(i); else m.set(k, [i]); }

/** @param {Block[]} blocks @param {number} e @param {number} n @param {number} from @returns {number} */
function look(blocks, e, n, from) {
  for (let k = from; k < blocks.length; k++) {
    const b = blocks[k]; if (e < b.x0 || n < b.n0 || e > b.x1 || n > b.n1) continue;
    const x = (e - b.x0) / b.step, y = (n - b.n0) / b.step, i = Math.min(Math.floor(x), b.nx - 2), j = Math.min(Math.floor(y), b.ny - 2), u = x - i, w = y - j, o = j * b.nx + i, v = b.v;
    const h = ((v[o] * (1 - u) + v[o + 1] * u) * (1 - w) + (v[o + b.nx] * (1 - u) + v[o + b.nx + 1] * u) * w) * b.scale + b.base;
    const m = Math.min(e - b.x0, n - b.n0, b.x1 - e, b.n1 - n) / (2 * b.step); if (m >= 1) return h;
    const far = look(blocks, e, n, k + 1); return far !== far ? h : far + (h - far) * m;
  }
  return NaN;
}

/** 上一次 `box` 是不是有一端在盒子裡 */
let inside = false;
/** 線段和方盒：回傳進去的比例；沒碰到是 2。盒子繞上下軸轉 @param {ArrayLike<number>} a @param {ArrayLike<number>} b @param {number} x @param {number} z @param {number} s @param {number} c @param {number} x0 @param {number} x1 @param {number} y0 @param {number} y1 @param {number} z0 @param {number} z1 */
function box(a, b, x, z, s, c, x0, x1, y0, y1, z0, z1) {
  const ax = a[0] - x, az = a[2] - z, bx = b[0] - x, bz = b[2] - z, p = ax * c + az * s, q = -ax * s + az * c, dp = bx * c + bz * s - p, dq = -bx * s + bz * c - q, dy = b[1] - a[1];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const o = i === 0 ? p : i === 1 ? a[1] : q, d = i === 0 ? dp : i === 1 ? dy : dq, lo = i === 0 ? x0 : i === 1 ? y0 : z0, hi = i === 0 ? x1 : i === 1 ? y1 : z1;
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return 2; continue; }
    const u = (lo - o) / d, v = (hi - o) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); if (t0 > t1) return 2;
  }
  inside = t0 <= 0 || t1 >= 1; return t0;
}

/**
 * 會變的那一半：彈坑、建物三態、殘骸都從 `live` 讀，`live.rev` 變了才重排
 * @param {Ground | null} g 沒有就是純海面 @param {any} live @param {number} deep 純海面多深
 */
export function liveGround(g, live, deep) {
  let rev = NaN, seen = -1; const pits = new Map(), state = new Map();
  const stamp = new Int32Array(g ? g.props.length : 0); let tick = 0, pitTop = 0;
  function fresh() {
    if (live.rev === rev && live.marks.length === seen) return; rev = live.rev; seen = live.marks.length;
    pits.clear(); state.clear(); pitTop = 0;
    live.marks.forEach((/** @type {any} */ m, /** @type {number} */ i) => { const r = m.radiusM; if (m.depthM < 0) pitTop = Math.max(pitTop, -m.depthM); for (let u = Math.floor((m.at[0] - r) / CELL); u <= Math.floor((m.at[0] + r) / CELL); u++) for (let v = Math.floor((m.at[2] - r) / CELL); v <= Math.floor((m.at[2] + r) / CELL); v++) put(pits, u, v, i); });
    for (const p of live.props) state.set(p.id, p.state);
  }
  /** 彈坑：中間最深、邊上是 0 的碗。塌下來的土堆寫成負的深度 */
  function height(/** @type {number} */ x, /** @type {number} */ z) {
    let h = g ? g.bare(x, z) : -deep; fresh(); if (!pits.size) return h;
    const l = pits.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!l) return h;
    for (let i = 0; i < l.length; i++) { const m = live.marks[l[i]], dx = x - m.at[0], dz = z - m.at[2], d = (dx * dx + dz * dz) / (m.radiusM * m.radiusM); if (d < 1) h -= m.depthM * (1 - d); }
    return h;
  }
  const inPit = (/** @type {number} */ x, /** @type {number} */ z) => { fresh(); let c = 0; const l = pits.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (l) for (const i of l) { const m = live.marks[i], d = Math.hypot(x - m.at[0], z - m.at[2]) / m.radiusM; if (d < 1 && m.depthM > 0) c = Math.max(c, Math.min(1, m.depthM / 1.5) * (1 - d * d)); } return c; };
  const topOf = (/** @type {Prop} */ p) => state.get(p.i) === 'destroyed' ? p.lo + (p.hi - p.lo) * RUBBLE : p.hi;

  /** 地面擋在哪裡：回傳比例，沒擋是 2 @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
  function land(a, b) {
    if (height(a[0], a[2]) > a[1]) return 0;
    if (!g) { if (!pits.size) return b[1] < -deep ? (a[1] + deep) / (a[1] - b[1]) : 2; }
    const top = (g ? g.peak : -deep) + pitTop; if (Math.min(a[1], b[1]) > top) return 2;
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dz);
    // 只走低於最高點的那一截
    let t = 0, end = 1; if (a[1] > top) t = (a[1] - top) / -dy; else if (b[1] > top) end = (top - a[1]) / dy;
    if (len < 1e-6) { const h = height(a[0], a[2]); return b[1] < h ? (a[1] - h) / -dy : 2; }
    let prev = t;
    for (let guard = 0; t < end && guard < 6000; guard++) {
      const x = a[0] + dx * t, z = a[2] + dz * t; let go;
      if (g) {
        const u = clamp((x - g.wide.x0) / g.cw, 0, COARSE - 1) | 0, v = clamp((-z - g.wide.n0) / g.ch, 0, COARSE - 1) | 0;
        // 這一粗格走到哪裡出去；最外面一圈往外無限延伸
        const ex = dx > 0 ? (u === COARSE - 1 ? 1e30 : g.wide.x0 + (u + 1) * g.cw) : u === 0 ? -1e30 : g.wide.x0 + u * g.cw, en = -dz > 0 ? (v === COARSE - 1 ? 1e30 : g.wide.n0 + (v + 1) * g.ch) : v === 0 ? -1e30 : g.wide.n0 + v * g.ch;
        const out = Math.min(end, Math.abs(dx) > 1e-9 ? (ex - a[0]) / dx : 1e30, Math.abs(dz) > 1e-9 ? (en - -a[2]) / -dz : 1e30), low = Math.min(a[1] + dy * t, a[1] + dy * Math.max(out, t));
        if (low > g.high[v * COARSE + u] + pitTop) { prev = Math.max(out, t); t = prev + 1e-4 / len; continue; }
        go = Math.max(1, g.step(x, z) * .5);
      } else go = 2;
      t = Math.min(end, t + go / len);
      if (height(a[0] + dx * t, a[2] + dz * t) > a[1] + dy * t) { let lo = prev, hi = t; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (height(a[0] + dx * m, a[2] + dz * m) > a[1] + dy * m) hi = m; else lo = m; } return hi; }
      prev = t; if (t >= end) break;
    }
    return 2;
  }
  let hitProp = -1;
  /** 建物擋在哪裡。`past`＝看東西用的：有一端就在那棟裡面的不算擋 @param {ArrayLike<number>} a @param {ArrayLike<number>} b @param {boolean} [past] */
  function built(a, b, past) {
    hitProp = -1; if (!g || !g.solids.size) return 2; fresh(); tick++;
    const dx = b[0] - a[0], dz = b[2] - a[2]; let best = 2;
    // 一格一格走過去
    let u = Math.floor(a[0] / CELL), v = Math.floor(a[2] / CELL); const U = Math.floor(b[0] / CELL), V = Math.floor(b[2] / CELL), su = dx > 0 ? 1 : -1, sv = dz > 0 ? 1 : -1, n = Math.abs(U - u) + Math.abs(V - v);
    for (let k = 0; k <= n && k < 4000; k++) {
      const l = g.hold.get(key(u, v));
      if (l) for (let i = 0; i < l.length; i++) { const p = g.props[l[i]]; if (stamp[p.i] === tick) continue; stamp[p.i] = tick; const t = box(a, b, p.x, p.z, p.s, p.c, -p.hw, p.hw, p.lo - 2, topOf(p), -p.hd, p.hd); if (t < best && !(past && inside)) { best = t; hitProp = p.i; } }
      const tu = u === U ? 1e30 : ((su > 0 ? u + 1 : u) * CELL - a[0]) / dx, tv = v === V ? 1e30 : ((sv > 0 ? v + 1 : v) * CELL - a[2]) / dz; if (Math.min(tu, tv) > best) break; if (tu < tv) u += su; else v += sv;
    }
    return best;
  }
  /** 殘骸 @param {ArrayLike<number>} a @param {ArrayLike<number>} b @param {boolean} [past] */
  function wrecks(a, b, past) { let best = 2; for (let i = 0; i < live.wrecks.length; i++) { const w = live.wrecks[i], l = w.box?.lo, h = w.box?.hi; if (!l) continue; const t = box(a, b, w.at[0], w.at[2], Math.sin(w.hdg), Math.cos(w.hdg), l[0], h[0], w.at[1] + l[1], w.at[1] + h[1], l[2], h[2]); if (t < best && !(past && inside)) best = t; } return best; }

  return {
    height, land, built, wrecks, hitProp: () => hitProp,
    kind(/** @type {number} */ x, /** @type {number} */ z) { return g ? g.kind(x, z) : 'seabed'; },
    span(/** @type {number} */ x, /** @type {number} */ z) { return g ? g.step(x, z) : 10; },
    cover(/** @type {number} */ x, /** @type {number} */ z) {
      let c = inPit(x, z) * .7; if (!g) return c; c = Math.max(c, /** @type {any} */ (HIDE)[g.kind(x, z)] ?? 0);
      const l = g.hold.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (l) for (const i of l) { const p = g.props[i], ax = x - p.x, az = z - p.z, d = Math.max(Math.abs(ax * p.c + az * p.s) - p.hw, Math.abs(-ax * p.s + az * p.c) - p.hd); if (d < 4) c = Math.max(c, state.get(i) === 'destroyed' ? .5 : (/** @type {any} */ (WALL)[p.mat] ?? .5) * Math.min(1, (topOf(p) - p.lo) / 1.5)); }
      return c;
    },
    near(/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r, /** @type {number[]} */ out) {
      if (!g) return 0; let n = 0; const all = g.props;
      for (let i = 0; i < all.length && n < out.length; i++) { const p = all[i], dx = x - p.x, dz = z - p.z, R = r + p.r; if (dx * dx + dz * dz <= R * R) out[n++] = p.i; }
      return n;
    },
  };
}

/** 場景檔原文的［東, 北］→ [東, 上, 南] */
const turn = (/** @type {number[]} */ [e, n]) => [e, 0, -n];
/**
 * 具名的範圍：這一場的接點優先，再找場景檔的接點、標籤區
 * @param {Ground | null} g 場景檔是原文，在這裡換一次 @param {any} own `setup.world.anchors`：組開場換好的 [東, 上, 南]，照用，不再翻
 */
export function makePlaces(g, own) {
  const all = new Map(); for (const z of g?.zones ?? []) all.set(z.id, { poly: z.poly.map(turn) });
  for (const [k, v] of Object.entries(g?.anchors ?? {})) all.set(k, { ...v, ...(v.at && { at: turn(v.at) }), ...(v.line && { line: v.line.map(turn) }), ...(v.poly && { poly: v.poly.map(turn) }) }); for (const [k, v] of Object.entries(own ?? {})) all.set(k, v);
  return (/** @type {string} */ name, /** @type {number} */ x, /** @type {number} */ z) => {
    const a = all.get(name[0] === '@' ? name.slice(1) : name); if (!a) return false;
    if (a.at) return Math.hypot(x - a.at[0], z - a.at[2]) <= (a.r ?? 0);
    if (a.poly) { let c = false; const p = a.poly; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][2] > z !== p[j][2] > z && x < (p[j][0] - p[i][0]) * (z - p[i][2]) / (p[j][2] - p[i][2]) + p[i][0]) c = !c; return c; }
    if (a.line) { const w = (a.w ?? 0) / 2; for (let i = 1; i < a.line.length; i++) { const [ax, , az] = a.line[i - 1], [bx, , bz] = a.line[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(x - ax - dx * t, z - az - dz * t) <= w) return true; } }
    return false;
  };
}
