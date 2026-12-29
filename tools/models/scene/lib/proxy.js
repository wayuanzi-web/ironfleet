// 替身與接點：吃一張需求表（戰役檔需要什麼），吐出場景的來源檔與接點。需求表的寫法見 docs/howto/scenes/README.md。
// 位置寫明的照寫的放；只寫「幾個、在哪附近」的由這裡挑位置，名稱收進 sets，並記進 todo 等圖來校正。
'use strict';
const G = require('./grid.js');
const B = require('./build.js');
const format = require('./format.js');

const NEEDS = ['schema', 'note', 'origin', 'radiusM', 'outerRadiusM', 'groundM', 'seaM', 'fall', 'tides', 'cover', 'combat', 'islands', 'hills', 'strokes', 'zones', 'buildings', 'scatter', 'anchors', 'sets', 'vehicles', 'paths', 'sources', 'gridM', 'roundM', 'groundRules', 'todo'];
const MARGIN = { gun: 12, cave: 10, tgt: 15, spawn: 15, obs: 10 }; // 自動挑的位置，同一批彼此至少隔幾公尺
const round = (v) => Math.round(v * 10) / 10 + 0;
const oval = (at, [w, l], hdg) => { const [x, y] = G.dir(hdg || 0); return Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 2 * Math.PI; const p = (Math.cos(a) * w) / 2; const q = (Math.sin(a) * l) / 2; return [Math.round(at[0] + p * y + q * x), Math.round(at[1] - p * x + q * y)]; }); };
const box = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]];

function sources(need, { id, target, refs, dems }) {
  const bad = Object.keys(need).filter((k) => !NEEDS.includes(k)).map((k) => `需求表有不認得的欄位 ${k}`);
  for (const k of ['origin', 'radiusM', 'anchors']) if (need[k] === undefined) bad.push(`需求表少了 ${k}`);
  if (!need.islands?.length && !dems.length) bad.push('沒有 islands 也沒有高度檔，場景裡會沒有陸地');
  if (bad.length) throw new Error(bad.join('\n'));
  const src = need.note || '需求表';
  const step = need.radiusM <= 1500 ? 2 : need.radiusM <= 6000 ? 4 : 8;
  const all = need.radiusM <= 1500;
  const params = {
    schema: 1, id, origin: need.origin, radiusM: need.radiusM, ...(need.outerRadiusM && { outerRadiusM: need.outerRadiusM }),
    combat: need.combat || (all ? [{ id: 'all', poly: box(need.radiusM) }] : []), gridM: need.gridM || { combat: step, rest: 16, ...(need.outerRadiusM && { outer: 60 }) }, ...(need.roundM && { roundM: need.roundM }), groundM: need.groundM || step,
    water: { seaM: need.seaM ?? -20, fall: need.fall ?? 0.05, tides: need.tides || { normal: 0 } }, zones: need.zones || [], ...(need.cover && { cover: need.cover }), ...(dems.length && { sources: dems }), ...(need.groundRules && { groundRules: need.groundRules }), ...(need.vehicles && { vehicles: need.vehicles }), ...(need.paths && { paths: need.paths }), todo: need.todo || ['替身：島形、火點與建物的位置照需求表抓的，要打開當年的圖校正'],
  };
  const strokes = [
    ...(need.islands || []).map((i) => ({ do: 'coast', id: i.id, poly: i.poly || oval(i.at, i.size, i.hdg), beachM: i.beachM ?? 12, beachH: i.beachH ?? 1.2, landM: i.landM ?? 40, landH: i.landH ?? 3, ...(i.dem && { dem: true }), ...(i.reef && { reef: i.reef }), why: i.why || '島或岸', src: i.src || src })),
    ...(need.hills || []).map((h) => ({ do: 'hill', id: h.id, at: h.at, rx: h.rx ?? h.r, ry: h.ry ?? h.r, topM: h.topM, ...(h.hdg && { hdg: h.hdg }), ...(h.flat && { flat: h.flat }), why: h.why || '丘', src: h.src || src })),
    ...(need.strokes || []),
  ];
  const items = (need.buildings || []).map((b) => ({ id: b.id, part: b.part || 'proxy', at: b.at, hdg: b.hdg || 0, size: b.size, ...(b.tag && { tag: b.tag }), ...(b.mat && { mat: b.mat }), why: b.why || '建物', src: b.src || src }));
  return { id, refs, spec: { id, schema: 1, kind: 'scene', level: 1, targetLevel: target, flags: { proxy: true } }, params, shape: { schema: 1, strokes }, layout: { schema: 1, items }, scatter: { schema: 1, seed: G.seed(id) % 100000000, rules: need.scatter || [] }, anchors: { schema: 1, frozen: false, anchors: {}, sets: {} } };
}
// 從 near 往外，照向日葵的排法找合用的點，每次結果都一樣
function* spots(near, within) { for (let i = 0; i < 4000; i++) { const r = within * Math.sqrt((i + 0.5) / 4000); const a = i * 2.399963229728653; yield [round(near[0] + r * Math.sin(a)), round(near[1] + r * Math.cos(a))]; } }
function settle(s, need, h) {
  const out = {}; const sets = {}; const pads = []; const guess = []; const bad = [];
  const houses = s.layout.items.map((x) => ({ at: x.at, r: Math.hypot(x.size[0], x.size[1]) / 2 })); const taken = [];
  const steep = (e, n) => { const x = h(e + 2, n) - h(e - 2, n); const y = h(e, n + 2) - h(e, n - 2); return Math.sqrt(x * x + y * y) / 4; };
  for (const a of Object.values(need.anchors)) if (a.at) taken.push(a.at);
  for (const [name, a] of Object.entries(need.anchors)) {
    const kind = format.kindOf(name); const { count, near, within = 100, ...rest } = a;
    if (!near) { out[name] = { ...rest }; if (['depth', 'moor'].includes(kind) && rest.m === undefined && rest.at) out[name].m = round(h(...rest.at)); if (kind === 'gun' && rest.at && steep(...rest.at) > 0.18) pads.push([name, rest.at]); continue; }
    if (kind === 'beach') { // 找最近的岸線，航向朝陸地最高的方向
      let p = null; for (const [e, n] of spots(near, within)) { if (Math.abs(h(e, n)) < 0.15) { p = [e, n]; break; } }
      if (!p) { bad.push(`${name}：${near} 附近 ${within} 公尺內沒有岸線`); continue; }
      let best = [-Infinity, 0]; for (let d = 0; d < 360; d += 5) { const [x, y] = G.dir(d); const v = h(p[0] + x * 20, p[1] + y * 20) - h(p[0] - x * 20, p[1] - y * 20); if (v > best[0]) best = [v, d]; }
      out[name] = { at: p, hdg: rest.hdg ?? best[1], w: 60, ...rest }; guess.push(name); continue;
    }
    const water = rest.snap === 'water' || kind === 'moor' || kind === 'depth'; let picked = [];
    const face = (at) => rest.hdg ?? Math.round((Math.atan2(at[0] - near[0], at[1] - near[1]) * 180) / Math.PI + 360) % 360; // 沒寫航向就朝外
    const open = (at) => { const [x, y] = G.dir(face(at)); const z = h(...at) + 1.5; const end = Math.max(z, h(at[0] + x * 50, at[1] + y * 50) + 1.5); for (let t = 2; t < 50; t += 2) if (h(at[0] + x * t, at[1] + y * t) > z + ((end - z) * t) / 50) return false; return true; };
    // 先照整個範圍攤開來挑，放不下再一步步靠近，最近不小於 MARGIN
    for (let gap = Math.max(MARGIN[kind] ?? 10, within / Math.sqrt(count || 1)); ; gap = Math.max(MARGIN[kind] ?? 10, gap * 0.8)) {
      picked = [];
      for (const at of spots(near, within)) {
        if (picked.length >= (count || 1)) break;
        const [e, n] = at; const z = h(e, n); if (water ? z > -1.5 : z < 1.2 || steep(e, n) > 0.6) continue;
        if ([...taken, ...picked].some((p) => (p[0] - e) ** 2 + (p[1] - n) ** 2 < gap * gap) || houses.some((p) => (p.at[0] - e) ** 2 + (p.at[1] - n) ** 2 < (p.r + 3) ** 2) || (kind === 'gun' && !open(at))) continue;
        picked.push(at);
      }
      if (picked.length >= (count || 1) || gap <= (MARGIN[kind] ?? 10)) break;
    }
    if (picked.length < (count || 1)) { bad.push(`${name}：${near} 附近 ${within} 公尺內只放得下 ${picked.length} 個，要 ${count || 1} 個`); continue; }
    taken.push(...picked);
    const names = count ? picked.map((_, i) => `${name}_${String(i + 1).padStart(2, '0')}`) : [name];
    picked.forEach((at, i) => {
      const o = { at, ...rest };
      if (rest.hdg === undefined && format.KINDS[kind]?.need?.includes('hdg')) o.hdg = face(at);
      if (water && rest.m === undefined && format.KINDS[kind]?.need?.includes('m')) o.m = round(h(...at));
      out[names[i]] = o; if (kind === 'gun') pads.push([names[i], at]);
    });
    if (count) sets[`${kind}s_${name.slice(kind.length + 1)}`] = names;
    guess.push(...names);
  }
  if (bad.length) throw new Error(bad.join('\n'));
  s.anchors = { schema: 1, frozen: false, anchors: out, sets: { ...sets, ...need.sets } };
  s.shape.strokes.push(...pads.map(([name, at]) => ({ do: 'level', id: `pad-${name.replace(/_/g, '-')}`, at, r: 3, h: 'here', blendM: 4, why: `${name} 要站得平`, src: '推定' })));
  if (guess.length) s.params.todo.push(`自動挑的位置，待校正：${guess.join('、')}`);
  return guess;
}
// 回傳 { s: 來源, b: 產物, guess: 自動挑的接點 }
function proxy(need, o) {
  const s = sources(need, { ...o, dems: o.dems || [] });
  s.dem = o.demFiles || {};
  const first = B.build(s);
  const guess = settle(s, need, first.h);
  return { s, b: B.build(s), guess };
}
// 接點檔：一個接點一行，改一個只動一行
function anchorsText(j) {
  const rows = (o) => { const l = Object.entries(o); return l.length ? `{\n${l.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n }` : '{}'; };
  return `{\n "schema": 1,\n "frozen": ${j.frozen},\n "anchors": ${rows(j.anchors)},\n "sets": ${rows(j.sets)}\n}\n`;
}
module.exports = { proxy, anchorsText };
