// 展示頁（瀏覽器）與預算、檢查（Node）共用的一份：讀高度、四圈怎麼選格子、固定路線、替身的外形。
// 座標：資料是 [東, 北, 高]；畫面是 X＝東、Y＝上、Z＝南（北＝−Z）。
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.SCENE = make(); }(globalThis, () => {
  'use strict';
  // ---- 高度：一份 height.bin 拆成幾塊，查的時候從最細的找起，塊的邊緣 2 格內漸變到下一塊
  function decode(terrain, buffer) {
    const list = [...terrain.height, ...(terrain.outer ? [terrain.outer.height] : [])];
    return list.map((b) => ({ ...b, scaleM: b.scaleM ?? 0.05, baseM: b.baseM ?? 0, east: b.at[0] + (b.nx - 1) * b.stepM, north: b.at[1] + (b.ny - 1) * b.stepM, v: new Int16Array(buffer, b.offset, b.nx * b.ny) })).sort((a, b) => a.stepM - b.stepM);
  }
  function one(b, e, n) {
    const x = (e - b.at[0]) / b.stepM; const y = (n - b.at[1]) / b.stepM;
    const i = Math.min(Math.floor(x), b.nx - 2); const j = Math.min(Math.floor(y), b.ny - 2);
    const u = x - i; const w = y - j; const k = j * b.nx + i;
    return ((b.v[k] * (1 - u) + b.v[k + 1] * u) * (1 - w) + (b.v[k + b.nx] * (1 - u) + b.v[k + b.nx + 1] * u) * w) * b.scaleM + b.baseM;
  }
  function height(blocks, e, n, from = 0) { // 範圍外回傳 null
    for (let k = from; k < blocks.length; k++) {
      const b = blocks[k];
      if (e < b.at[0] || n < b.at[1] || e > b.east || n > b.north) continue;
      const h = one(b, e, n);
      const m = Math.min(e - b.at[0], n - b.at[1], b.east - e, b.north - n) / (2 * b.stepM);
      if (m >= 1) return h;
      const far = height(blocks, e, n, k + 1);
      return far === null ? h : far + (h - far) * m;
    }
    return null;
  }

  // ---- 四圈（手冊7「近高遠低」、設計書二第 12 節 sceneRings）。引擎的 limits.json 落地後改讀那一份
  const RINGS = {
    looks: { ground: { name: '貼地', fromM: 0, belowM: 100, stepM: 2, tris: [50000, 100000, 150000], draws: [15, 25, 35] }, pass: { name: '飛越', fromM: 100, belowM: 3000, stepM: 8, tris: [40000, 80000, 120000], draws: [14, 20, 30] }, high: { name: '高空', fromM: 3000, belowM: Infinity, stepM: 32, tris: [20000, 30000, 50000], draws: [8, 12, 16] } },
    outM: { near: [200, 300, 450], mid: 1000, far: 4000 },
  };
  // 五檔。自動＝標準的圈往外推一倍起步，不限＝精緻的往外推一倍；這兩檔沒有預算
  const QUALITY = { low: { name: '省電', i: 0, push: 1 }, standard: { name: '標準', i: 1, push: 1 }, fine: { name: '精緻', i: 2, push: 1 }, auto: { name: '自動', i: 1, push: 2, free: true }, unlimited: { name: '不限', i: 2, push: 2, free: true } };
  const CELLS = 32; // 一格 32×32 個小方塊
  const TILE_TRIS = CELLS * CELLS * 2 + 4 * CELLS * 2; // 加上四邊的裙邊
  const DROP = -8; // 整格都比這更深就不畫：水面底下看不到
  function rings(quality) { const q = QUALITY[quality]; return { near: RINGS.outM.near[q.i] * q.push, mid: RINGS.outM.mid * q.push, far: RINGS.outM.far * q.push }; }
  function wanted(d, o) { return d < o.near / 2 ? 2 : d < o.near ? 4 : d < o.mid * 0.6 ? 8 : d < o.mid ? 16 : d < o.far / 2 ? 32 : d < o.far ? 64 : d < o.far * 2 ? 256 : 512; }
  const ringOf = (step) => (step <= 4 ? 'near' : step <= 16 ? 'mid' : step <= 64 ? 'far' : 'outline');
  const lookAt = (up) => (up < 100 ? 'ground' : up < 3000 ? 'pass' : 'high');

  // 每一格地面的最低最高點，先照 64 公尺（大場景更粗）收好，大格由小格合起來
  function relief(blocks, half) {
    let leaf = 64; while (half / leaf > 256) leaf *= 2;
    const m = Math.ceil(half / leaf) + 1; const w = 2 * m;
    const lo = new Float32Array(w * w).fill(Infinity); const hi = new Float32Array(w * w).fill(-Infinity);
    for (const b of blocks) for (let j = 0; j < b.ny; j++) for (let i = 0; i < b.nx; i++) {
      const h = b.v[j * b.nx + i] * b.scaleM + b.baseM; const x = (b.at[0] + i * b.stepM) / leaf + m; const y = (b.at[1] + j * b.stepM) / leaf + m;
      for (const p of x % 1 === 0 ? [x - 1, x] : [Math.floor(x)]) for (const q of y % 1 === 0 ? [y - 1, y] : [Math.floor(y)]) { if (p < 0 || q < 0 || p >= w || q >= w) continue; const k = q * w + p; if (h < lo[k]) lo[k] = h; if (h > hi[k]) hi[k] = h; }
      if (b.stepM > leaf) { const r = Math.ceil(b.stepM / leaf); for (let q = 0; q < r; q++) for (let p = 0; p < r; p++) { const k = (Math.floor(y) + q) * w + Math.floor(x) + p; if (Math.floor(x) + p >= w || Math.floor(y) + q >= w) continue; if (h < lo[k]) lo[k] = h; if (h > hi[k]) hi[k] = h; } }
    }
    const memo = new Map();
    return (e, n, size) => {
      const key = `${e}|${n}|${size}`;
      if (memo.has(key)) return memo.get(key);
      let a = Infinity; let z = -Infinity;
      const p0 = Math.max(0, Math.floor(e / leaf) + m); const p1 = Math.min(w, Math.ceil((e + size) / leaf) + m); const q0 = Math.max(0, Math.floor(n / leaf) + m); const q1 = Math.min(w, Math.ceil((n + size) / leaf) + m);
      for (let q = q0; q < q1; q++) for (let p = p0; p < p1; p++) { const k = q * w + p; if (lo[k] < a) a = lo[k]; if (hi[k] > z) z = hi[k]; }
      const r = [a, z]; memo.set(key, r); return r;
    };
  }

  // ---- 鏡頭：{ eye: [東, 北, 高], hdg, pitch（度，往下是負的）, fov（上下，度）, aspect }
  function matrix(c, near = 0.5, far = 200000) {
    const r = Math.PI / 180; const [sh, ch, sp, cp] = [Math.sin(c.hdg * r), Math.cos(c.hdg * r), Math.sin(c.pitch * r), Math.cos(c.pitch * r)];
    const f = [sh * cp, sp, -ch * cp]; const s = [ch, 0, sh]; const u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
    const p = [c.eye[0], c.eye[2], -c.eye[1]]; const dot = (a) => -(a[0] * p[0] + a[1] * p[1] + a[2] * p[2]);
    const t = 1 / Math.tan((c.fov * r) / 2); const x = t / c.aspect; const A = -(far + near) / (far - near); const B = (-2 * far * near) / (far - near);
    const F = -dot(f); // 前方軸
    return [s[0] * x, u[0] * t, -A * f[0], f[0], s[1] * x, u[1] * t, -A * f[1], f[1], s[2] * x, u[2] * t, -A * f[2], f[2], dot(s) * x, dot(u) * t, A * F + B, -F];
  }
  function planes(m) { const row = (i) => [m[i], m[4 + i], m[8 + i], m[12 + i]]; const w = row(3); return [0, 1, 2].flatMap((i) => { const r = row(i); return [w.map((v, k) => v + r[k]), w.map((v, k) => v - r[k])]; }); }
  function seen(ps, e0, e1, n0, n1, y0, y1) { // 外框有沒有碰到視野
    for (const [a, b, c, d] of ps) if (a * (a > 0 ? e1 : e0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? -n0 : -n1) + d < 0) return false;
    return true;
  }

  // ---- 替身的外形：只求大小對、看得出是什麼。每一種回傳三角形清單（X 右、Y 上、Z 前後），高 1 公尺、照件放大
  const quad = (a, b, c, d) => [a, b, c, a, c, d];
  function trunk(sides, r0, r1, top, lean = 0) { const out = []; for (let i = 0; i < sides; i++) { const [p, q] = [i, i + 1].map((k) => (k / sides) * 2 * Math.PI); const at = (a, r, y) => [Math.cos(a) * r + lean * y * y, y, Math.sin(a) * r]; out.push(...quad(at(p, r0, 0), at(p, r1, top), at(q, r1, top), at(q, r0, 0))); } return out; }
  function palm(leaves, sides, folds) {
    const out = trunk(sides, 0.025, 0.014, 0.92, 0.1); const c = [0.0846, 0.92, 0];
    for (let i = 0; i < leaves; i++) { const a = (i / leaves) * 2 * Math.PI; const dx = Math.cos(a); const dz = Math.sin(a); let p = c; for (let k = 1; k <= folds; k++) { const t = k / folds; const wide = 0.045 * (1 - t * 0.9); const q = [c[0] + dx * 0.36 * t, c[1] + 0.1 * t - 0.3 * t * t, c[2] + dz * 0.36 * t]; const o = 0.045 * (k === 1 ? 0.4 : 1 - ((k - 1) / folds) * 0.9); out.push(...quad([p[0] - dz * o, p[1], p[2] + dx * o], [q[0] - dz * wide, q[1], q[2] + dx * wide], [q[0] + dz * wide, q[1], q[2] - dx * wide], [p[0] + dz * o, p[1], p[2] - dx * o])); p = q; } }
    return out;
  }
  const cards = (w, y0 = 0) => [...quad([-w, y0, 0], [w, y0, 0], [w, 1, 0], [-w, 1, 0]), ...quad([0, y0, -w], [0, y0, w], [0, 1, w], [0, 1, -w])];
  function blob(sides, r) { const out = []; const ring = [[0, r * 0.8], [0.45, r], [0.85, r * 0.6]]; const at = (k, [y, q]) => { const a = (k / sides) * 2 * Math.PI; const j = 1 + 0.18 * Math.sin(a * 3 + y * 5); return [Math.cos(a) * q * j, y, Math.sin(a) * q * j]; }; for (let i = 0; i < sides; i++) { for (let k = 0; k < 2; k++) out.push(...quad(at(i, ring[k]), at(i, ring[k + 1]), at(i + 1, ring[k + 1]), at(i + 1, ring[k]))); out.push(at(i, ring[2]), [0, 1, 0], at(i + 1, ring[2])); } return out; }
  function box() { const v = (x, y, z) => [x - 0.5, y, z - 0.5]; return [quad(v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), v(1, 0, 0)), quad(v(1, 0, 1), v(1, 1, 1), v(0, 1, 1), v(0, 0, 1)), quad(v(0, 0, 1), v(0, 1, 1), v(0, 1, 0), v(0, 0, 0)), quad(v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)), quad(v(0, 1, 0), v(0, 1, 1), v(1, 1, 1), v(1, 1, 0)), quad(v(0, 0, 1), v(0, 0, 0), v(1, 0, 0), v(1, 0, 1))].flat(); }
  const SHAPES = {
    box: { near: box },
    palm: { near: () => palm(9, 6, 3), mid: () => palm(6, 3, 1), far: () => cards(0.3) },
    stump: { near: () => [...trunk(6, 0.09, 0.075, 0.9), ...trunk(3, 0.06, 0, 1)], mid: () => trunk(3, 0.09, 0.07, 1) },
    bush: { near: () => blob(6, 0.6), mid: () => cards(0.6) },
    rock: { near: () => blob(6, 0.8), mid: () => blob(3, 0.8) },
  };
  const meshes = new Map();
  function mesh(shape, layer) { const k = `${shape}|${layer}`; if (!meshes.has(k)) { const f = SHAPES[shape][layer]; meshes.set(k, f ? f() : null); } return meshes.get(k); }

  // ---- 場景：把四個檔與散佈表合起來。things＝建物與植被 [{ shape, at, hdg, size: [寬, 深, 高], y, r }]
  function scene({ terrain, anchors, buffer, scatter = [] }) {
    const blocks = decode(terrain, buffer); const half = terrain.outer ? terrain.outer.radiusM : terrain.radiusM; const h = (e, n) => height(blocks, e, n) ?? -50;
    const planted = new Set(scatter.map((t) => t.id)); // 會擋路的植被 terrain.json 裡也有一份，不要畫兩次
    const things = [...terrain.props.filter((p) => !planted.has(p.id)).map((p) => ({ shape: 'box', at: p.at, hdg: p.hdg || 0, size: [...(p.sizeM || [4, 4]), p.heightM || 3], id: p.id, tag: p.tag })), ...scatter];
    for (const t of things) { t.y = h(t.at[0], t.at[1]); t.r = Math.sqrt(t.size[0] ** 2 + t.size[1] ** 2) / 2 + (t.shape === 'palm' ? t.size[2] * 0.4 : 0); }
    return { terrain, anchors, blocks, half, h, things, relief: relief(blocks, half) };
  }
  // 這一格畫面要畫什麼：地面格子（依圈分組，一圈一次繪製）與物件（依外形與距離層分組，一組一次繪製）
  function frame(S, cam, look, quality) {
    const o = rings(quality); const ps = planes(matrix(cam)); const min = RINGS.looks[look].stepM; const tiles = { near: [], mid: [], far: [], outline: [] }; const [x, y, z] = cam.eye;
    const walk = (e, n, step) => {
      const size = step * CELLS; if (e >= S.half || n >= S.half || e + size <= -S.half || n + size <= -S.half) return;
      const [lo, hi] = S.relief(e, n, size); if (!(hi > DROP)) return;
      const e1 = Math.min(e + size, S.half); const n1 = Math.min(n + size, S.half); const e0 = Math.max(e, -S.half); const n0 = Math.max(n, -S.half);
      if (!seen(ps, e0, e1, n0, n1, lo - 2 * step, hi)) return;
      const dx = Math.max(e0 - x, 0, x - e1); const dy = Math.max(n0 - y, 0, y - n1); const dz = Math.max(lo - z, 0, z - hi - RINGS.looks[look].fromM); // 圈的距離從那一種看法的最低高度算起，不然 5 公里高往下看全是最粗的
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (step > Math.max(min, wanted(d, o))) { const c = size / 2; for (const [p, q] of [[0, 0], [c, 0], [0, c], [c, c]]) walk(e + p, n + q, step / 2); return; }
      tiles[ringOf(step)].push([e, n, step]);
    };
    const R = 512 * CELLS; const k = Math.ceil(S.half / R); for (let j = -k; j < k; j++) for (let i = -k; i < k; i++) walk(i * R, j * R, 512);
    const groups = new Map();
    for (const t of S.things) {
      const d = Math.sqrt((t.at[0] - x) ** 2 + (t.at[1] - y) ** 2 + (t.y - z) ** 2);
      const layer = t.shape === 'box' ? (d < o.far ? 'near' : null) : d < o.near && look === 'ground' ? 'near' : d < o.mid && look !== 'high' ? 'mid' : d < o.far && look !== 'high' ? 'far' : null;
      if (!layer || !mesh(t.shape, layer) || !seen(ps, t.at[0] - t.r, t.at[0] + t.r, t.at[1] - t.r, t.at[1] + t.r, t.y, t.y + t.size[2])) continue;
      const key = `${t.shape}|${layer}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(t);
    }
    return { tiles, groups, things: [...groups].map(([key, list]) => ({ key, list })) };
  }
  function count(f) { let tris = 0; let draws = 0; const ground = {}; for (const [r, list] of Object.entries(f.tiles)) { ground[r] = list.length * TILE_TRIS; if (list.length) { tris += ground[r]; draws++; } } for (const { key, list } of f.things) { tris += (mesh(...key.split('|')).length / 3) * list.length; draws++; } return { tris, draws, ground, tiles: Object.values(f.tiles).reduce((a, l) => a + l.length, 0) }; }

  // ---- 固定路線：預算與展示頁都照這一條飛
  function route(S, look, aspect = 844 / 390) {
    const base = { fov: 50, aspect }; const out = []; const R = S.terrain.radiusM;
    const ring = (r, up, k) => { for (let i = 0; i < k; i++) { const a = (i / k) * 360; const s = Math.sin((a * Math.PI) / 180); const c = Math.cos((a * Math.PI) / 180); out.push({ ...base, eye: [s * r, c * r, up], hdg: (a + 180) % 360, pitch: (-Math.atan2(up, r) * 180) / Math.PI }); } };
    if (look === 'high') { ring(Math.max(2000, R * 0.8), 5000, 16); return out; }
    if (look === 'pass') { ring(Math.max(600, R * 0.8), 500, 24); return out; }
    for (const [name, a] of Object.entries(S.anchors.anchors)) {
      if (name.startsWith('cam_') && a.at) out.push({ ...base, eye: [a.at[0], a.at[1], Math.max(0, S.h(a.at[0], a.at[1])) + (a.up || 2)], hdg: a.hdg || 0, pitch: 0 });
      if (!name.startsWith('lane_') || !a.line || a.line.some((p) => p[2] > 100)) continue;
      const len = a.line.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - a.line[i][0], p[1] - a.line[i][1]), 0); const k = Math.min(12, Math.max(3, Math.round(len / 60)));
      for (let q = 0; q < k; q++) { let left = (len * q) / k; let i = 0; for (;; i++) { const l = Math.hypot(a.line[i + 1][0] - a.line[i][0], a.line[i + 1][1] - a.line[i][1]); if (left <= l || i === a.line.length - 2) { const t = l ? Math.min(1, left / l) : 0; const e = a.line[i][0] + (a.line[i + 1][0] - a.line[i][0]) * t; const n = a.line[i][1] + (a.line[i + 1][1] - a.line[i][1]) * t; out.push({ ...base, eye: [e, n, Math.max(0, S.h(e, n)) + 2.5], hdg: (Math.atan2(a.line[i + 1][0] - a.line[i][0], a.line[i + 1][1] - a.line[i][1]) * 180) / Math.PI, pitch: -2 }); break; } left -= l; } }
    }
    if (!out.length) ring(R * 0.6, 30, 12);
    return out;
  }
  return { decode, height, RINGS, QUALITY, CELLS, TILE_TRIS, SHAPES, rings, wanted, lookAt, matrix, planes, seen, mesh, scene, frame, count, route };
}));
