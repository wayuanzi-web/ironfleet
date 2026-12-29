// 接點的六項比對（手冊7「怎麼自動比對」）。world＝{ id, params, anchors, props, blocks, h(東, 北) }，由 build.js 或既有的產物組出來。
// 每一項回傳 { bad, notes }。1、4、5 要有「之前」的那一份，只在主線上那份已凍結時才比。
'use strict';
const G = require('./grid.js');
const S = require('../viewer/shared.js');
const { kindOf, points } = require('./format.js');

const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const named = (w, ...kinds) => Object.entries(w.anchors.anchors).filter(([n]) => kinds.includes(kindOf(n)));
const deg = (t) => (Math.atan(t) * 180) / Math.PI;

function world({ id, params, anchors, terrain, buffer, seaM = -50 }) {
  const blocks = S.decode(terrain, buffer);
  return { id, params, anchors, terrain, props: terrain.props, blocks, h: (e, n) => S.height(blocks, e, n) ?? seaM };
}
// 建物的外框：點在不在裡面（可以放寬幾公尺）
function hits(p, e, n, pad = 0) {
  const [x, y] = G.dir(p.hdg || 0); const [w, d] = p.sizeM || [0.5, 0.5]; const a = e - p.at[0]; const b = n - p.at[1];
  return Math.abs(a * y - b * x) <= w / 2 + pad && Math.abs(a * x + b * y) <= d / 2 + pad;
}
// 會擋的東西先分格，免得每一點都問一遍全部
function solids(w) {
  if (w.solid) return w.solid;
  const cell = 32; const map = new Map();
  for (const p of w.props) {
    if (p.collide === 'none') continue;
    const r = p.sizeM ? Math.sqrt(p.sizeM[0] ** 2 + p.sizeM[1] ** 2) / 2 : 1;
    const q = { ...p, base: w.h(p.at[0], p.at[1]) };
    for (let j = Math.floor((p.at[1] - r) / cell); j <= Math.floor((p.at[1] + r) / cell); j++) for (let i = Math.floor((p.at[0] - r) / cell); i <= Math.floor((p.at[0] + r) / cell); i++) { const k = `${i}|${j}`; if (!map.has(k)) map.set(k, []); map.get(k).push(q); }
  }
  w.solid = (e, n) => map.get(`${Math.floor(e / cell)}|${Math.floor(n / cell)}`) || [];
  return w.solid;
}
// 從 a 到 b（[東, 北, 高]）中間有沒有被地面或建物擋住。細長的東西（樹幹、桅桿）不算
function sees(w, a, b, skip = []) {
  const near = solids(w); const len = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
  const step = Math.max(1, w.params.gridM.combat); const k = Math.max(1, Math.ceil(len / step));
  for (let i = 1; i < k; i++) {
    const t = i / k; const e = a[0] + (b[0] - a[0]) * t; const n = a[1] + (b[1] - a[1]) * t; const z = a[2] + (b[2] - a[2]) * t;
    if (w.h(e, n) > z) return false;
    for (const p of near(e, n)) if (p.collide !== 'line' && !skip.includes(p.id) && z < p.base + (p.heightM ?? 3) && hits(p, e, n)) return false;
  }
  return true;
}
const eye = (w, a, up) => [a.at[0], a.at[1], (a.snap === 'water' ? 0 : Math.max(0, w.h(a.at[0], a.at[1]))) + (a.up || up)];

// 1　凍結以後，名稱、種類、位置、航向、整批名單一字不差，只准新增
function names(before, after) {
  const bad = [];
  if (!before.frozen) return { bad, notes: ['主線上的接點還沒凍結，可以改'] };
  if (!after.frozen) bad.push('接點凍結以後不能解凍');
  for (const [n, a] of Object.entries(before.anchors)) { if (!after.anchors[n]) bad.push(`接點 ${n} 不見了`); else if (!same(a, after.anchors[n])) bad.push(`接點 ${n} 被改了：${JSON.stringify(a)} → ${JSON.stringify(after.anchors[n])}`); }
  for (const [n, a] of Object.entries(before.sets || {})) if (!same(a, after.sets?.[n])) bad.push(`整批名單 ${n} 被改了`);
  return { bad: bad.map((x) => `${x}（要改走「改骨架單」）`), notes: [] };
}
// 2　戰役檔用到的接點都存在；沒人用的列出來。campaigns：[{ file, json }]
function used(w, campaigns) {
  const bad = []; const seen = new Set(); let segments = 0;
  const prefix = new Set('spawn beach pier moor rwy pad gun cave tgt obs wall line lane area depth dig burn blast cam smoke'.split(' '));
  const sets = w.anchors.sets || {}; const tides = w.params.water?.tides || {};
  for (const { file, json } of campaigns) {
    const segs = (json.segments || []).filter((s) => JSON.stringify(s).includes(`"terrain":"${w.id}"`));
    segments += segs.length;
    const walk = (v, at) => {
      if (typeof v === 'string') {
        if (!v.startsWith('@')) return;
        const n = v.slice(1);
        if (n.startsWith('tide_')) { if (!(n.slice(5) in tides)) bad.push(`${file} 的 ${at} 用到沒有的潮位 ${v}`); return; }
        if (sets[n]) { seen.add(n); sets[n].forEach((x) => seen.add(x)); return; }
        if (w.anchors.anchors[n]) { seen.add(n); return; }
        if (prefix.has(kindOf(n)) || n.startsWith('guns')) bad.push(`${file} 的 ${at} 用到場景沒有的接點 ${v}`);
      } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${at}.${k}`);
    };
    for (const s of segs) walk(s, s.id || '段');
  }
  const idle = Object.keys(w.anchors.anchors).filter((n) => !seen.has(n));
  return { bad, notes: segments ? (idle.length ? [`${idle.length} 個接點沒有戰役用到：${idle.join('、')}`] : []) : ['還沒有戰役用這個場景'] };
}
// 3　接點和地面對得上
function ground(w) {
  const bad = []; const notes = [];
  const slope = (e, n) => { const x = w.h(e + 2, n) - w.h(e - 2, n); const y = w.h(e, n + 2) - w.h(e, n - 2); return deg(Math.sqrt(x * x + y * y) / 4); };
  for (const [name, a] of named(w, 'beach')) {
    const [x, y] = G.dir(a.hdg); let d = Infinity;
    for (let t = -60; t < 60; t += 0.5) { const p = w.h(a.at[0] + x * t, a.at[1] + y * t); const q = w.h(a.at[0] + x * (t + 0.5), a.at[1] + y * (t + 0.5)); if (p <= 0 && q > 0) d = Math.min(d, Math.abs(t)); }
    if (d > 10) bad.push(`灘頭 ${name} 離岸線 ${d === Infinity ? '超過 60' : Math.round(d)} 公尺，要在 10 公尺以內，航向要朝岸上`);
  }
  for (const [name, a] of named(w, 'gun', 'cave')) {
    const [e, n] = a.at; const here = w.h(e, n);
    if (here <= 0) { bad.push(`火點 ${name} 在水裡`); continue; }
    if (kindOf(name) === 'cave') continue;
    const s = slope(e, n);
    if (s > 15) bad.push(`火點 ${name} 站在 ${Math.round(s)} 度的坡上，最多 15 度`);
    const [x, y] = G.dir(a.hdg); const z = here + (a.up || 1.5); const own = w.props.filter((p) => hits(p, e, n, 1)).map((p) => p.id);
    if (!sees(w, [e, n, z], [e + x * 50, n + y * 50, Math.max(z, w.h(e + x * 50, n + y * 50) + 1.5)], own)) bad.push(`火點 ${name} 前方 50 公尺被擋住`);
  }
  for (const [name, a] of named(w, 'rwy')) for (let i = 0; i + 1 < a.line.length; i++) {
    const ps = G.along([a.line[i], a.line[i + 1]].map((p) => p.slice(0, 2)), 20); const hs = ps.map(([e, n]) => w.h(e, n));
    const steep = Math.max(...hs.slice(1).map((v, k) => Math.abs(v - hs[k]) / Math.max(1, Math.hypot(ps[k + 1][0] - ps[k][0], ps[k + 1][1] - ps[k][1]))));
    if (steep > 0.01 + 1e-9) bad.push(`跑道 ${name} 起伏 ${(steep * 100).toFixed(1)}%，最多 1%`);
    const over = w.props.filter((p) => G.toLine(p.at[0], p.at[1], a.line).d < a.w / 2 + (p.sizeM ? Math.min(...p.sizeM) / 2 : 0));
    if (over.length) bad.push(`跑道 ${name} 上面有東西：${over.slice(0, 5).map((p) => p.id).join('、')}`);
    const guns = named(w, 'gun').filter(([, g]) => G.toLine(g.at[0], g.at[1], a.line).d < a.w / 2).map(([n]) => n);
    if (guns.length) bad.push(`跑道 ${name} 上面有火點：${guns.join('、')}`);
  }
  for (const [name, a] of named(w, 'tgt')) if (a.prop && !w.props.some((p) => p.id === a.prop)) bad.push(`目標 ${name} 指到擺放表沒有的 ${a.prop}`);
  for (const [name, a] of named(w, 'depth', 'moor')) { const h = w.h(a.at[0], a.at[1]); const tol = a.tol ?? (kindOf(name) === 'moor' ? 0.5 : 0.2); if (Math.abs(h - a.m) > tol + 1e-9) bad.push(`水深點 ${name} 寫 ${a.m}，地形是 ${h.toFixed(2)}，容許 ${tol}`); }
  // 碼頭、堤道：沿線要有東西撐到面高（建物從地面量起，水裡的碼頭高度要加上水深），兩頭各讓 3 公尺
  for (const [name, a] of named(w, 'pier')) {
    const line = a.line.map((p) => p.slice(0, 2)); const [p0, p1] = [line[0], line[line.length - 1]]; let low = Infinity;
    for (const [e, n] of G.along(line, 2)) {
      if (Math.min(Math.hypot(e - p0[0], n - p0[1]), Math.hypot(e - p1[0], n - p1[1])) < 3) continue;
      low = Math.min(low, Math.max(w.h(e, n), ...w.props.filter((p) => p.sizeM && hits(p, e, n)).map((p) => w.h(p.at[0], p.at[1]) + (p.heightM ?? 0))));
    }
    if (low < (a.deckM ?? 1) - 0.3) bad.push(`碼頭 ${name} 的面要到 ${a.deckM ?? 1} 公尺，最低的地方只到 ${low.toFixed(1)}`);
  }
  for (const [name, a] of named(w, 'wall')) {
    const segM = a.segM ?? 12; let gap = 0; let worst = 0;
    for (const [e, n] of G.along(a.line.map((p) => p.slice(0, 2)), 1)) {
      // 牆或堤是「突然高起來」：自己比兩側的平均高 0.2 公尺以上（一側的落差 0.4 以上）。只是整片斜坡不算
      const bump = Math.max(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([x, y]) => [[4, 0], [0, 4], [3, 3], [3, -3]].map(([p, q]) => w.h(e + x, n + y) - (w.h(e + x + p, n + y + q) + w.h(e + x - p, n + y - q)) / 2)));
      gap = bump >= 0.2 || w.props.some((p) => hits(p, e, n, 1)) ? 0 : gap + 1; worst = Math.max(worst, gap);
    }
    if (worst >= segM) bad.push(`海堤 ${name} 斷了約 ${worst} 公尺，地形與擺放表都沒有東西`);
  }
  for (const [name, a] of Object.entries(w.anchors.anchors)) if (['pad', 'obs', 'dig', 'tgt'].includes(kindOf(name)) && a.at && w.h(a.at[0], a.at[1]) <= 0) notes.push(`${name} 在水裡，確認是不是故意的`);
  return { bad, notes };
}
// 4　凍結以後，模擬用的高度：交戰區 0.25、其餘 2、外圈 5 公尺以內；岸線移動 5 公尺以內
function heights(before, after) {
  const bad = []; const p = after.params; const fine = (e, n) => (p.combat || []).some((z) => G.inPoly(e, n, z.poly));
  const top = { 交戰區: [0, 0.25], 其餘: [0, 2], 外圈: [0, 5] };
  const scan = (half, step, skip) => {
    const k = Math.floor((2 * half) / step) + 1; const a = new Float64Array(k * k); const b = new Float64Array(k * k);
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const e = -half + i * step; const n = -half + j * step; if (skip && Math.max(Math.abs(e), Math.abs(n)) <= skip) continue; const x = before.h(e, n); const y = after.h(e, n); a[j * k + i] = x; b[j * k + i] = y; const t = top[skip ? '外圈' : fine(e, n) ? '交戰區' : '其餘']; t[0] = Math.max(t[0], Math.abs(x - y)); }
    return { k, a, b };
  };
  const step = Math.max(p.gridM.combat, (2 * p.radiusM) / 3000); const g = scan(p.radiusM, step); if (p.outerRadiusM) scan(p.outerRadiusM, p.gridM.outer, p.radiusM);
  for (const [name, [d, max]] of Object.entries(top)) if (d > max + 1e-9) bad.push(`高度差：${name}最多差 ${d.toFixed(2)} 公尺，門檻 ${max}（要改走「改骨架單」）`);
  // 岸線：新的陸地離舊的陸地、舊的陸地離新的陸地，最遠幾公尺
  const land = (v) => Uint8Array.from(v, (h) => (h > 0 ? 1 : 0)); const [A, B] = [land(g.a), land(g.b)]; let move = 0;
  for (const [x, y] of [[A, B], [B, A]]) { const d = G.distance(x, g.k, g.k, step); for (let i = 0; i < d.length; i++) if (y[i] && !x[i]) move = Math.max(move, d[i]); }
  if (move > 5) bad.push(`岸線移動了約 ${move === Infinity ? '整座島' : `${Math.round(move)} 公尺`}，門檻 5 公尺（要改走「改骨架單」）`);
  return { bad, notes: [] };
}
// 5　從每個出生點、觀測點看每個火點、目標：前後「看得到／被擋住」相同的要有九成八
function sight(before, after) {
  const from = named(before, 'spawn', 'obs').filter(([n]) => after.anchors.anchors[n]); const to = named(before, 'gun', 'tgt').filter(([n]) => after.anchors.anchors[n]);
  const look = (w, a, b) => { const own = w.props.filter((p) => hits(p, b.at[0], b.at[1], 1) || hits(p, a.at[0], a.at[1], 1)).map((p) => p.id); return sees(w, eye(w, a, 2), eye(w, b, 1.5), own); };
  const diff = []; let all = 0;
  for (const [x, a] of from) for (const [y, b] of to) { all++; if (look(before, a, b) !== look(after, a, b)) diff.push(`${x}→${y}`); }
  const ok = all === 0 || (all - diff.length) / all >= 0.98;
  return { bad: ok ? [] : [`看不看得到：${all} 條線有 ${diff.length} 條變了（${diff.slice(0, 6).join('、')}），要 98% 相同`], notes: all ? [] : ['沒有出生點、觀測點或火點，視線沒得比'] };
}
// 6　走得通：每一條路線、每個灘頭到陸上的線與佔領範圍。車型寫在 params.json 的 vehicles、paths
const VEHICLES = { // 坡：最陡幾度；ford：能涉多深；draft：吃水；wide：車寬或船寬。都是預設值，那一場的兵器表定了再換
  infantry: { slopeDeg: 40, fordM: 1.1, wideM: 1 }, tank: { slopeDeg: 31, fordM: 0.9, wideM: 2.4 }, truck: { slopeDeg: 20, fordM: 0.6, wideM: 2.4 }, amtrac: { slopeDeg: 31, fordM: 99, wideM: 3.3 }, boat: { draftM: 1.0, wideM: 4.3 }, ship: { draftM: 5.5, wideM: 14 }, air: { fly: true },
};
const FLY_CLEAR = 8; // 空中走廊（第三個數是離海面的高度）離地面至少幾公尺
function passable(w, v) {
  const near = solids(w); const max = Math.tan(((v.slopeDeg || 0) * Math.PI) / 180); const decks = named(w, 'pier').map(([, a]) => a);
  return (e, n) => {
    const h = w.h(e, n);
    if (v.draftM) return h <= -v.draftM;
    const onDeck = decks.some((a) => G.toLine(e, n, a.line).d <= a.w / 2 + 1);
    if (!onDeck) { if (h < -v.fordM) return false; const x = (w.h(e + 2, n) - w.h(e - 2, n)) / 4; const y = (w.h(e, n + 2) - w.h(e, n - 2)) / 4; if (x * x + y * y > max * max) return false; }
    return !near(e, n).some((p) => p.collide !== 'line' && hits(p, e, n, v.wideM / 2)) ;
  };
}
// 八方向尋路，一格 cellM；到得了回傳 true。goal(東, 北) 是到了沒
function route(ok, from, goal, box, cellM) {
  const nx = Math.ceil((box[2] - box[0]) / cellM) + 1; const ny = Math.ceil((box[3] - box[1]) / cellM) + 1; const seen = new Uint8Array(nx * ny); const cell = (p) => [Math.round((p[0] - box[0]) / cellM), Math.round((p[1] - box[1]) / cellM)];
  const [si, sj] = cell(from); const queue = [];
  for (let r = 0; r <= 3 && !queue.length; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const [a, b] = [si + i, sj + j]; if (a < 0 || b < 0 || a >= nx || b >= ny || seen[b * nx + a] || !ok(box[0] + a * cellM, box[1] + b * cellM)) continue; seen[b * nx + a] = 1; queue.push([a, b]); }
  for (let q = 0; q < queue.length; q++) {
    const [i, j] = queue[q];
    if (goal(box[0] + i * cellM, box[1] + j * cellM)) return true;
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const a = i + x; const b = j + y; if (a < 0 || b < 0 || a >= nx || b >= ny || seen[b * nx + a]) continue; seen[b * nx + a] = 1; if (ok(box[0] + a * cellM, box[1] + b * cellM)) queue.push([a, b]); }
  }
  return false;
}
function walk(w) {
  const bad = []; const notes = []; const types = { ...VEHICLES, ...(w.params.vehicles || {}) }; const paths = w.params.paths || {}; const cell = Math.max(2, w.params.gridM.combat);
  const typeOf = (name, a) => paths[name] || (a.line && a.line.some((p) => p[2] > 20) ? 'air' : 'tank'); const near = (p, r) => (e, n) => (e - p[0]) ** 2 + (n - p[1]) ** 2 <= r * r;
  for (const k of Object.keys(paths)) if (!w.anchors.anchors[k]) bad.push(`paths 指到沒有的接點 ${k}`);
  const go = (name, type, from, goal, pts, text) => {
    const v = types[type]; if (!v) { bad.push(`${name} 的車型 ${type} 沒有定義`); return; }
    if (v.fly) { const [a, b] = pts; if (a.length < 3 || b.length < 3) return; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); const k = Math.ceil(len / 50) || 1; for (let i = 0; i <= k; i++) { const at = [0, 1, 2].map((q) => a[q] + ((b[q] - a[q]) * i) / k); if (at[2] < Math.max(0, w.h(at[0], at[1])) + FLY_CLEAR) { bad.push(`走廊太低：${name} ${text}，在 ${Math.round(at[0])}、${Math.round(at[1])} 高 ${Math.round(at[2])}，地面 ${Math.round(w.h(at[0], at[1]))}`); return; } } return; }
    if (!route(passable(w, v), from, goal, G.bounds(pts, 250), cell)) bad.push(`走不通：${name} ${text}（${type}）`);
  };
  for (const [name, a] of named(w, 'lane')) for (let i = 0; i + 1 < a.line.length; i++) go(name, typeOf(name, a), a.line[i], near(a.line[i + 1], 6), [a.line[i], a.line[i + 1]], `第 ${i + 1} 點到第 ${i + 2} 點`);
  const goals = [...named(w, 'line'), ...named(w, 'area')].filter(([, a]) => { const p = a.at || G.along(a.line || a.poly, 1e9)[0]; const m = a.line ? a.line[Math.floor(a.line.length / 2)] : p; return w.h(m[0], m[1]) > 0; });
  for (const [name, a] of named(w, 'beach')) {
    if (!goals.length) { notes.push(`${name} 沒有陸上的線或範圍可以走過去`); continue; }
    for (const [g, b] of goals) go(name, paths[name] || 'tank', a.at, b.at ? near(b.at, b.r) : b.poly ? (e, n) => G.inPoly(e, n, b.poly) : (e, n) => G.toLine(e, n, b.line).d <= cell, [a.at, ...points(b)], `到 ${g}`);
  }
  return { bad, notes };
}
// 六項一起。before 沒有就只跑 2、3、6
function all(after, { before = null, campaigns = [] } = {}) {
  const out = {};
  if (before) { out['1 接點前後'] = names(before.anchors, after.anchors); }
  out['2 戰役用到的接點'] = used(after, campaigns); out['3 接點和地面'] = ground(after);
  if (before && before.anchors.frozen) { out['4 高度前後'] = heights(before, after); out['5 看不看得到'] = sight(before, after); }
  out['6 走不走得通'] = walk(after);
  return out;
}
module.exports = { world, names, used, ground, heights, sight, walk, all, sees, VEHICLES };
