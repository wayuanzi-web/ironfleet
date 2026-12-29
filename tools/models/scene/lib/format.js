// 場景各檔的欄位檢查。欄位照手冊4 第 3.16 節與設計書二第 9、12 節；格式檢查工具（1-2）落地後，terrain.json 與 anchors.json 兩份改用它的。
'use strict';
const { selfCross } = require('./grid.js');
const { sceneJoints } = require('../../../check/joints.js');
const { STROKES } = require('./shape.js');
const { KINDS } = require('./ground.js');
const { FROM } = require('./dem.js');

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const pt = (v) => Array.isArray(v) && v.length === 2 && v.every(num);
const pts = (v, least) => Array.isArray(v) && v.length >= least && v.every((p) => Array.isArray(p) && (p.length === 2 || p.length === 3) && p.every(num));
const hdg = (v) => num(v) && v >= 0 && v <= 360;
const pos = (v) => num(v) && v > 0;
const TAGS = ['military', 'industry', 'civil', 'forbidden', 'noburn'];
const OUTER = new Set('spawn lane line area obs moor depth burn smoke cam'.split(' ')); // 外圈只准放這些
// 每一種接點：place 位置寫法；need 必填；own 自己的格與檢查
const int = (v) => Number.isInteger(v) && v >= 1;
const str = (v) => typeof v === 'string' && v !== '';
const A = {
  spawn: { place: 'at' }, beach: { place: 'at', need: ['hdg', 'w'], own: { w: pos, boats: int } }, pier: { place: 'line', need: ['w'], own: { w: pos, deckM: num } },
  moor: { place: 'at', need: ['hdg', 'm'], own: { m: num, tol: pos } }, rwy: { place: 'line', need: ['w'], own: { w: pos, segs: int } }, pad: { place: 'at', own: { r: pos } },
  gun: { place: 'at', need: ['hdg'], own: { arcDeg: (v) => num(v) && v >= 1 && v <= 360 } }, cave: { place: 'at', need: ['hdg'], own: { links: (v) => Array.isArray(v) && v.every(str) } }, tgt: { place: 'at', own: { prop: str } },
  obs: { place: 'at' }, wall: { place: 'line', own: { segM: pos } }, line: { place: 'line' }, lane: { place: 'line' }, area: { place: 'area', own: { r: pos } }, depth: { place: 'at', need: ['m'], own: { m: num, tol: pos } },
  dig: { place: 'area', own: { r: pos, depthMaxM: pos, max: int } }, burn: { place: 'at', own: { sizeM: pos, fx: str } }, blast: { place: 'at', own: { sizeM: pos, fx: str } }, smoke: { place: 'at', own: { r: pos, fx: str } }, cam: { place: 'at', own: { fov: (v) => num(v) && v >= 10 && v <= 120 } },
};
const kindOf = (name) => name.split('_')[0];
const points = (a) => (a.at ? [a.at] : a.line || a.poly || []);

function anchors(j, params) {
  const bad = [];
  if (!j || j.schema !== 1 || typeof j.anchors !== 'object' || Array.isArray(j.anchors) || !j.anchors) return ['anchors.json 要有 schema 1 與 anchors'];
  if (j.frozen !== undefined && typeof j.frozen !== 'boolean') bad.push('frozen 要是真假值');
  bad.push(...sceneJoints(Object.keys(j.anchors)));
  for (const [name, a] of Object.entries(j.anchors)) {
    const k = A[kindOf(name)];
    if (!k) continue;
    const has = ['at', 'line', 'poly'].filter((x) => a[x] !== undefined);
    const right = k.place === 'area' ? (has.length === 1 && ((has[0] === 'at' && pt(a.at) && pos(a.r)) || (has[0] === 'poly' && pts(a.poly, 3)))) : has.length === 1 && has[0] === k.place && (k.place === 'at' ? pt(a.at) : pts(a.line, 2));
    if (!right) bad.push(`接點 ${name} 的位置要寫 ${k.place === 'area' ? '圓心 at 加半徑 r，或多邊形 poly' : k.place === 'at' ? '一個點 at [東, 北]' : '一串點 line'}，而且只寫一種`);
    for (const f of k.need || []) if (a[f] === undefined) bad.push(`接點 ${name} 少了必填的 ${f}`);
    for (const [f, v] of Object.entries(a)) {
      if (['at', 'line', 'poly'].includes(f)) continue;
      const t = { hdg, up: (x) => num(x) && x >= 0, snap: (x) => x === 'ground' || x === 'water', ...k.own }[f];
      if (!t) bad.push(`接點 ${name} 有不認得的欄位 ${f}`); else if (!t(v)) bad.push(`接點 ${name} 的 ${f} 不對：${JSON.stringify(v)}`);
    }
    if (!right || !params) continue;
    if (a.poly && selfCross(a.poly)) bad.push(`接點 ${name} 的多邊形，邊自己交叉了`);
    const far = Math.max(...points(a).flatMap((p) => [Math.abs(p[0]), Math.abs(p[1])]));
    if (far > params.radiusM) {
      if (!params.outerRadiusM || far > params.outerRadiusM) bad.push(`接點 ${name} 在場景外面（離中心 ${Math.round(far)} 公尺）`);
      else if (!OUTER.has(kindOf(name))) bad.push(`接點 ${name} 在外圈；外圈只准放 ${[...OUTER].map((x) => `${x}_`).join(' ')}`);
    }
  }
  for (const [name, list] of Object.entries(j.sets || {})) {
    if (!Array.isArray(list) || !list.length) bad.push(`sets.${name} 要是接點的清單，至少一個`);
    else for (const x of list) if (!j.anchors[x]) bad.push(`sets.${name} 指到沒有的接點 ${x}`);
    if (j.anchors[name]) bad.push(`sets.${name} 和接點同名`);
  }
  return bad;
}
const FIELDS = ['schema', 'id', 'origin', 'radiusM', 'outerRadiusM', 'combat', 'gridM', 'groundM', 'water', 'zones', 'sources', 'cover', 'roundM', 'groundRules', 'vehicles', 'paths', 'todo'];
function params(p, refs) {
  const bad = [];
  const no = (ok, s) => { if (!ok) bad.push(`params.json：${s}`); };
  for (const k of Object.keys(p)) no(FIELDS.includes(k), `不認得的欄位 ${k}`);
  no(p.schema === 1, 'schema 要是 1');
  no(pt(p.origin) && Math.abs(p.origin[0]) <= 90 && Math.abs(p.origin[1]) <= 180, 'origin 要是 [緯度, 經度]');
  no(pos(p.radiusM) && p.radiusM <= 25000, 'radiusM 要是 25000 以內的公尺數');
  no(p.gridM && pos(p.gridM.combat) && pos(p.gridM.rest), 'gridM 要有 combat、rest');
  if (p.outerRadiusM !== undefined) no(p.outerRadiusM > p.radiusM && p.outerRadiusM <= 60000 && p.gridM?.outer >= 60 && p.gridM?.outer <= 250, '有外圈時 outerRadiusM 要大於 radiusM、最多 60000，gridM.outer 要在 60 到 250');
  for (const [k, v] of Object.entries(p.roundM || {})) no(['combat', 'rest', 'outer'].includes(k) && num(v) && v >= 0.05 && v <= 0.5, `roundM 的 ${k} 不對：只有 combat、rest、outer，數字在 0.05 到 0.5`);
  no(pos(p.groundM) && Number.isInteger((2 * p.radiusM) / p.groundM), 'groundM 要除得盡場景的寬');
  no(p.water && num(p.water.seaM) && p.water.seaM < 0, 'water.seaM（外海水深，負的）必填');
  for (const [k, v] of Object.entries(p.water?.tides || {})) no(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(k) && num(v), `潮位 ${k} 不對`);
  for (const key of ['combat', 'zones']) for (const z of p[key] || []) {
    const ok = pts(z.poly, 3) && z.poly.every(pt);
    no(typeof z.id === 'string' && ok, `${key} 的 ${z.id} 要有 id 與至少三點的 poly`);
    if (ok) no(!selfCross(z.poly), `${key} 的 ${z.id}，邊自己交叉了`);
    if (key === 'zones') no(TAGS.includes(z.tag), `${z.id} 的 tag 要是 ${TAGS.join('、')} 其中一個`);
  }
  for (const s of p.sources || []) {
    no(typeof s.file === 'string' && pt(s.at) && pos(s.stepM) && Number.isInteger(s.nx) && Number.isInteger(s.ny), `sources 的 ${s.id} 少了 file、at、stepM、nx、ny`);
    no(s.from === undefined || FROM[s.from], `sources 的 ${s.id}：沒有 ${s.from} 這種高度資料，有的是 ${Object.keys(FROM).join('、')}`);
    const r = refs?.sources?.[s.ref];
    no(r, `sources 的 ${s.id} 要用 ref 指到 refs.json 的 sources`);
    if (r) no(str(r.license) && str(r.url) && str(r.licenseUrl), `refs.json 的 ${s.ref} 少了 license、url 或 licenseUrl，高度資料不可以用`);
    if (r) no(Array.isArray(refs.credits) && refs.credits.length > 0, 'refs.json 少了 credits（上架時要放進致謝的標示）');
  }
  return bad;
}
function shape(j) {
  const bad = [];
  const seen = new Set();
  for (const s of j.strokes || []) {
    const no = (ok, t) => { if (!ok) bad.push(`shape.json 的 ${s.id || s.do}：${t}`); };
    no(STROKES.includes(s.do), `沒有 ${s.do} 這種筆畫，有的是 ${STROKES.join('、')}`);
    no(str(s.id) && !seen.has(s.id), 'id 要有而且不重複'); seen.add(s.id);
    no(str(s.why) && str(s.src), '要寫 why（為什麼）與 src（照哪一份資料，或「推定」）');
    if (s.do === 'coast') no(pts(s.poly, 3) && !selfCross(s.poly), 'poly 至少三點，邊不可以交叉');
    if (s.do === 'hill') no(pt(s.at) && pos(s.rx) && pos(s.ry) && num(s.topM), '要有 at、rx、ry、topM');
    if (s.do === 'rough') no(pos(s.ampM) && pos(s.scaleM), '要有 ampM、scaleM');
    if (s.do === 'shelf') no(pts(s.poly, 3) && !selfCross(s.poly) && num(s.m) && s.m < 0, '要有 poly（邊不交叉）與深度 m（負的）');
    if (s.do === 'coast' && s.reef) no(pos(s.reef.w) && pos(s.reef.edgeM) && num(s.reef.m) && s.reef.m < 0, 'reef 要有 w、edgeM 與負的 m');
    if (['level', 'paint', 'sea'].includes(s.do)) { no(pts(s.poly, 3) || (pt(s.at) && pos(s.r)) || (pts(s.line, 2) && pos(s.w)), '要有 poly，圓心 at 加 r，或 line 加寬 w'); if (s.poly) no(!selfCross(s.poly), 'poly 的邊交叉了'); }
    if (s.do === 'level') no(num(s.h) || (s.h === 'here' && s.at) || (s.line && s.line.every((p) => p.length === 3)), '要有 h（圓可以寫 "here"），或 line 每一點寫第三個數（高度）');
    if (s.do === 'paint') no(KINDS[s.ground], `沒有「${s.ground}」這種地面`);
  }
  return bad;
}
function layout(j) {
  const bad = [];
  const seen = new Set();
  for (const p of j.items || []) {
    const no = (ok, t) => { if (!ok) bad.push(`layout.json 的 ${p.id}：${t}`); };
    no(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id || '') && !seen.has(p.id), 'id 要是小寫代號而且不重複'); seen.add(p.id);
    no(str(p.part) && pt(p.at) && hdg(p.hdg ?? 0), '要有 part、at，hdg 要在 0 到 360');
    no(Array.isArray(p.size) && p.size.length === 3 && p.size.every(pos), '要有 size [寬, 深, 高]，零件還沒做時方塊替身照它');
    no(str(p.why) && str(p.src), '要寫 why 與 src');
    no(['none', 'box', 'line'].includes(p.collide ?? 'box'), 'collide 要是 none、box、line');
    if (p.tag !== undefined) no(TAGS.includes(p.tag), `tag 要是 ${TAGS.join('、')} 其中一個`);
  }
  return bad;
}
module.exports = { anchors, params, shape, layout, kindOf, points, OUTER, KINDS: A };
