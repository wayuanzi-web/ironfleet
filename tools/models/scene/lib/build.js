// 一個場景從來源到模擬要讀的檔：高度 → 地面種類 → 擺放 → terrain.json、height.bin、ground.png。
// 來源在 packs/<包>/models/scene/<代號>/，產物與接點在 packs/<包>/terrain/<代號>/。刪掉產物重建，逐位元相同。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const G = require('./grid.js');
const dem = require('./dem.js');
const { apply } = require('./shape.js');
const { classify } = require('./ground.js');
const { scatter } = require('./place.js');
const format = require('./format.js');
const S = require('../viewer/shared.js');

const TOOL = 1; // 改了會讓產物不一樣的程式，加一；每個場景要重建
const SCALE = 0.05;
const read = (f, d) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d);
const dirs = (root, pack, id) => ({ src: path.join(root, 'packs', pack, 'models', 'scene', id), out: path.join(root, 'packs', pack, 'terrain', id) });
// repo 裡有 params.json 的場景：[{ pack, id }]（只有 refs.json 的還沒開工，不算）
function list(root) {
  const packs = path.join(root, 'packs');
  if (!fs.existsSync(packs)) return [];
  return fs.readdirSync(packs).sort().flatMap((pack) => {
    const d = path.join(packs, pack, 'models', 'scene');
    return fs.existsSync(d) ? fs.readdirSync(d).sort().filter((id) => fs.existsSync(path.join(d, id, 'params.json'))).map((id) => ({ pack, id })) : [];
  });
}
function load(root, pack, id) {
  const { src, out } = dirs(root, pack, id);
  const s = { pack, id, params: read(path.join(src, 'params.json')), shape: read(path.join(src, 'shape.json'), { strokes: [] }), layout: read(path.join(src, 'layout.json'), { items: [] }), scatter: read(path.join(src, 'scatter.json'), { seed: 1, rules: [] }), refs: read(path.join(src, 'refs.json'), null), spec: read(path.join(src, 'spec.json'), null), anchors: read(path.join(out, 'anchors.json'), { schema: 1, frozen: false, anchors: {}, sets: {} }), dem: {} };
  for (const d of s.params.sources || []) { const f = path.join(src, d.file); if (path.dirname(path.resolve(f)) !== path.resolve(src)) throw new Error(`${d.file} 要放在場景自己的資料夾`); s.dem[d.id] = fs.existsSync(f) ? fs.readFileSync(f) : null; }
  return s;
}
function check(s) {
  const bad = [];
  if (!s.refs) bad.push('少了 refs.json（出處與授權）');
  if (!s.spec || s.spec.kind !== 'scene' || !(s.spec.level >= 1 && s.spec.targetLevel >= s.spec.level && s.spec.targetLevel <= 5)) bad.push('spec.json 要有 kind "scene"、level、targetLevel');
  if (s.params.id !== s.id) bad.push(`params.json 的 id 要和資料夾相同（${s.id}）`);
  for (const d of s.params.sources || []) if (!s.dem[d.id]) bad.push(`少了高度檔 ${d.file}，用 scene.js dem 抓`);
  bad.push(...format.params(s.params, s.refs), ...format.shape(s.shape), ...format.layout(s.layout), ...format.anchors(s.anchors, s.params));
  return bad;
}
// 高度檔的海面填 0：離岸越遠越深，到外海的深度為止
function seabed(g, seaM, fall, pondHa = 0) {
  const land = Uint8Array.from(g.v, (h) => (h > 0.3 ? 1 : 0));
  if (pondHa) drain(g, land, (pondHa * 10000) / (g.stepM * g.stepM));
  const d = G.distance(land, g.nx, g.ny, g.stepM);
  for (let i = 0; i < g.v.length; i++) if (!land[i]) g.v[i] = Math.max(seaM, -0.3 - (d[i] - g.stepM / 2) * fall);
  return g;
}
// 沿海低地在高度檔裡常有一點一點低於海平面的雜訊，還有現在挖出來的砂石坑：比 cells 格小的水塘都填成 0.5 公尺的地
function drain(g, land, cells) {
  const seen = Uint8Array.from(land);
  for (let s = 0; s < seen.length; s++) {
    if (seen[s]) continue;
    const pond = [s]; seen[s] = 1; let edge = false;
    for (let q = 0; q < pond.length; q++) {
      const i = pond[q] % g.nx; const j = (pond[q] - i) / g.nx;
      if (i === 0 || j === 0 || i === g.nx - 1 || j === g.ny - 1) edge = true;
      for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const k = b * g.nx + a; if (a < 0 || b < 0 || a >= g.nx || b >= g.ny || seen[k]) continue; seen[k] = 1; pond.push(k); }
    }
    if (!edge && pond.length < cells) for (const k of pond) { land[k] = 1; g.v[k] = 0.5; }
  }
}
function blocksOf(p) {
  const snap = (v, s, up) => (up ? Math.ceil(v / s - 1e-9) : Math.floor(v / s + 1e-9)) * s;
  const span = (id, e0, n0, e1, n1, stepM) => ({ id, at: [e0, n0], stepM, nx: Math.round((e1 - e0) / stepM) + 1, ny: Math.round((n1 - n0) / stepM) + 1 });
  const out = [];
  const c = p.gridM.combat;
  for (const z of p.combat || []) { const b = G.bounds(z.poly, 4 * c); const r = snap(p.radiusM, c, true); out.push(span(z.id, Math.max(-r, snap(b[0], c)), Math.max(-r, snap(b[1], c)), Math.min(r, snap(b[2], c, true)), Math.min(r, snap(b[3], c, true)), c)); }
  const all = out.some((b) => b.at[0] <= -p.radiusM && b.at[1] <= -p.radiusM && b.at[0] + (b.nx - 1) * b.stepM >= p.radiusM && b.at[1] + (b.ny - 1) * b.stepM >= p.radiusM);
  if (!all) { const r = snap(p.radiusM, p.gridM.rest, true); out.push(span('rest', -r, -r, r, r, p.gridM.rest)); }
  const outer = p.outerRadiusM ? (() => { const r = snap(p.outerRadiusM, p.gridM.outer, true); return span('outer', -r, -r, r, r, p.gridM.outer); })() : null;
  return { inner: out, outer };
}
// 細的一塊和外面粗的一塊，在交界上高度最多差幾公尺（手冊與設計書二：1 公尺以內）
function seam(blocks) {
  let worst = { d: 0, at: null };
  blocks.forEach((b, k) => {
    if (k === blocks.length - 1) return;
    const edge = [...Array.from({ length: b.nx }, (_, i) => [[b.at[0] + i * b.stepM, b.at[1]], [b.at[0] + i * b.stepM, b.north]]).flat(), ...Array.from({ length: b.ny }, (_, j) => [[b.at[0], b.at[1] + j * b.stepM], [b.east, b.at[1] + j * b.stepM]]).flat()];
    for (const [e, n] of edge) { const out = S.height(blocks, e, n, k + 1); const own = S.height([b], e, n); if (out !== null && Math.abs(out - own) > worst.d) worst = { d: Math.abs(out - own), at: [e, n] }; }
  });
  return worst;
}
const STRICT = ['military', 'industry', 'civil', 'forbidden']; // 後面的比較嚴
function text(j) { // 清單一筆一行，改一筆只動一行
  const row = (v) => JSON.stringify(v);
  return `{\n${Object.entries(j).map(([k, v]) => ` ${row(k)}: ${Array.isArray(v) && v.length && typeof v[0] === 'object' ? `[\n${v.map((x) => `  ${row(x)}`).join(',\n')}\n ]` : row(v)}`).join(',\n')}\n}\n`;
}
function build(s) {
  const p = s.params;
  const bad = check(s);
  if (bad.length) throw new Error(`${s.id} 的來源有問題：\n${bad.join('\n')}`);
  const sources = (p.sources || []).map((d) => ({ ...d, grid: dem.FROM[d.from || 'cop'].depth ? dem.unpack(s.dem[d.id], d) : seabed(dem.unpack(s.dem[d.id], d), p.water.seaM, p.water.fall ?? 0.05, d.pondHa) }));
  const now = (e, n) => { const d = sources.find((x) => G.inside(x.grid, e, n)); return d ? G.curve(d.grid, e, n) : p.water.seaM; }; // 現在的高度檔
  const { inner, outer } = blocksOf(p);
  const wanted = [...inner, ...(outer ? [outer] : [])];
  // 從最粗的做起；細的一塊在離邊一個粗格子內，慢慢接到外面那一塊，交界才沒有斷崖
  const grids = new Map();
  for (const b of [...wanted].sort((x, y) => y.stepM - x.stepM)) {
    const g = G.make(b.at, b.stepM, b.nx, b.ny);
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) g.v[j * g.nx + i] = now(g.at[0] + i * g.stepM, g.at[1] + j * g.stepM);
    apply(g, s.shape.strokes, { seaM: p.water.seaM, dem: now });
    const out = [...grids.values()].filter((x) => x.stepM > g.stepM).sort((x, y) => x.stepM - y.stepM);
    const [e1, n1] = [g.at[0] + (g.nx - 1) * g.stepM, g.at[1] + (g.ny - 1) * g.stepM];
    if (out.length) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const e = g.at[0] + i * g.stepM; const n = g.at[1] + j * g.stepM; const d = Math.min(e - g.at[0], n - g.at[1], e1 - e, n1 - n);
      const c = d < out[out.length - 1].stepM && out.find((x) => G.inside(x, e, n));
      if (c && d < c.stepM) g.v[j * g.nx + i] = G.sample(c, e, n) + ((g.v[j * g.nx + i] - G.sample(c, e, n)) * d) / c.stepM;
    }
    grids.set(b, g);
  }
  for (const [b, g] of grids) grids.set(b, dem.roundOff(g, p.roundM?.[b.id === 'rest' || b.id === 'outer' ? b.id : 'combat']));
  const parts = [];
  let offset = 0;
  const heights = wanted.map((b) => { const buf = dem.pack(grids.get(b), SCALE); parts.push(buf); const r = { ...b, offset, bytes: buf.length }; offset += buf.length; return r; });
  const bin = Buffer.concat(parts);
  const terrain = { id: s.id, schema: 1, latLon: p.origin, radiusM: p.radiusM, tides: p.water.tides || {}, height: heights.slice(0, inner.length), outer: outer ? { radiusM: p.outerRadiusM, height: heights[inner.length], ...(p.cover && { cover: p.cover }) } : null, groundM: p.groundM, ground: [], props: [], zones: p.zones || [], from: '' };
  const buffer = new Uint8Array(bin).buffer;
  const blocks = S.decode(terrain, buffer);
  const gap = seam(blocks);
  const h = (e, n) => S.height(blocks, e, n) ?? p.water.seaM;
  const ground = classify({ radiusM: p.radiusM, groundM: p.groundM, rules: p.groundRules, strokes: s.shape.strokes, h });
  terrain.ground = ground.table;
  const tagOf = (at) => STRICT.filter((t) => (p.zones || []).some((z) => z.tag === t && G.inPoly(at[0], at[1], z.poly))).pop() ?? null;
  const houses = s.layout.items.map((x) => ({ id: x.id, part: x.part, at: x.at, hdg: x.hdg || 0, heightM: x.size[2], sizeM: [x.size[0], x.size[1]], ...(x.collide && { collide: x.collide }), ...(x.hp !== undefined && { hp: x.hp }), ...(x.mat && { mat: x.mat }), tag: x.tag ?? tagOf(x.at) }));
  const plants = scatter(s.scatter, { radiusM: p.radiusM, kindAt: ground.kindAt, anchors: s.anchors.anchors, props: houses, h });
  terrain.props = [...houses, ...plants.filter((x) => x.collide !== 'none').map((x) => ({ id: x.id, part: x.part, at: x.at, hdg: x.hdg, heightM: x.heightM, collide: x.collide, mat: x.mat, tag: tagOf(x.at) }))];
  const sha = crypto.createHash('sha256');
  for (const part of [TOOL, p, s.shape, s.layout, s.scatter, s.anchors.anchors]) sha.update(`${JSON.stringify(part)}\n`);
  for (const d of p.sources || []) sha.update(s.dem[d.id]);
  terrain.from = `sha256-${sha.digest('hex')}`;
  const image = ground.image();
  return { terrain, files: { 'terrain.json': Buffer.from(text(terrain)), 'height.bin': bin, 'ground.png': image }, buffer, blocks, h, gap, ground, plants, anchors: s.anchors, params: p };
}
// 授權登記（licenses.json）：每一個二進位產物與高度檔各一筆，用內容的雜湊認
function rights(s, files) {
  const used = (s.params.sources || []).map((d) => ({ d, r: s.refs.sources[d.ref] }));
  const once = (k) => [...new Set(used.map(({ r }) => r[k]))];
  const base = used.length ? { by: `怒海雄鷹計畫；高度改作自 ${once('title').join('、')}`, license: once('license').join('；'), url: once('licenseUrl').join(' ') } : { by: '怒海雄鷹計畫', license: '本專案自製' };
  const list = [...['height.bin', 'ground.png'].map((f) => [f, files[f], { ...base, from: `用 ${s.id} 的 params.json、shape.json 等來源產生` }]), ...used.map(({ d, r }) => [d.file, s.dem[d.id], { by: r.by || r.title, license: r.license, from: r.url, url: r.licenseUrl, changed: `只裁這一塊，重取樣成 ${d.stepM} 公尺一格` }])];
  return { files: Object.fromEntries(list.map(([f, buf, e]) => [crypto.createHash('sha256').update(buf).digest('hex'), { file: f, ...e }])) };
}
// 展示頁與預算用的：把散佈表換成有大小的東西
const things = (b) => b.plants.map((x) => ({ shape: x.shape, at: x.at, hdg: x.hdg, size: [x.wideM, x.wideM, x.heightM], id: x.id }));
const sceneOf = (b) => S.scene({ terrain: b.terrain, anchors: b.anchors, buffer: b.buffer, scatter: things(b) });
module.exports = { TOOL, SCALE, drain, dirs, list, load, check, build, blocksOf, things, sceneOf, text, rights };
