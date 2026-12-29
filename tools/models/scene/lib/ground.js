// 地面種類：照高度、坡度、離岸距離自動分，再用 shape.json 的 paint 修（路、跑道、停機坪、燒過的地）。
// 規則由上往下，第一條符合的就定。規則寫在 params.json 的 groundRules，沒寫用這裡的熱帶島嶼版。
'use strict';
const { make, distance } = require('./grid.js');
const { region } = require('./shape.js');
const png = require('./png.js');

// 種類表。之後搬到 packs/common/rules/ground.json（08 的資料夾），場景只寫不同的；color 只給 ground.png 的色盤與展示頁
const KINDS = {
  seabed: { speed: 1, mat: 'sand', color: [58, 96, 110] },
  reef: { speed: 0.6, mat: 'coral', color: [120, 160, 150] },
  'coral-sand': { speed: 0.7, sinkRate: 0.01, mat: 'coral', color: [222, 208, 170] },
  sand: { speed: 0.6, sinkRate: 0.02, mat: 'sand', color: [206, 186, 140] },
  grass: { speed: 0.9, mat: 'grass', color: [104, 128, 70] },
  jungle: { speed: 0.5, mat: 'soil', color: [58, 88, 48] },
  soil: { speed: 0.85, mat: 'soil', color: [134, 108, 76] },
  mud: { speed: 0.4, sinkRate: 0.05, mat: 'mud', color: [96, 82, 62] },
  rock: { speed: 0.5, mat: 'rock', color: [128, 124, 116] },
  road: { speed: 1, mat: 'soil', color: [168, 146, 112] },
  concrete: { speed: 1, mat: 'concrete', color: [170, 170, 166] },
};
const RULES = [
  { ground: 'seabed', hM: [null, -3] },
  { ground: 'reef', hM: [-3, -0.1] },
  { ground: 'coral-sand', hM: [-0.1, 1.6], shoreM: [0, 18] },
  { ground: 'rock', slopeDeg: [38, null] },
  { ground: 'soil', slopeDeg: [26, 38] },
  { ground: 'grass' },
];
// 回傳 { nx, stepM, index（第一列在最北邊）, list（號碼 → 種類）, shore（離岸幾公尺）, slope（坡度的正切）}
function classify({ radiusM, groundM, rules = RULES, strokes = [], h }) {
  const n = Math.round((2 * radiusM) / groundM);
  const g = make([-radiusM + groundM / 2, -radiusM + groundM / 2], groundM, n, n);
  const at = (i) => g.at[0] + i * groundM;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g.v[j * n + i] = h(at(i), at(j));
  const land = Uint8Array.from(g.v, (v) => (v > 0 ? 1 : 0));
  const toSea = distance(land.map((v) => 1 - v), n, n, groundM);
  const toLand = distance(land, n, n, groundM);
  const shore = toSea.map((d, i) => Math.max(0, (land[i] ? d : toLand[i]) - groundM / 2));
  const slope = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [w, e, s, t] = [Math.max(0, i - 1), Math.min(n - 1, i + 1), Math.max(0, j - 1), Math.min(n - 1, j + 1)];
    const x = (g.v[j * n + e] - g.v[j * n + w]) / ((e - w) * groundM); const y = (g.v[t * n + i] - g.v[s * n + i]) / ((t - s) * groundM);
    slope[j * n + i] = Math.sqrt(x * x + y * y);
  }
  const tan = (d) => (d === null ? null : Math.tan((d * Math.PI) / 180));
  const R = rules.map((r) => ({ ...r, slope: r.slopeDeg && r.slopeDeg.map(tan) }));
  const ok = (v, r) => !r || ((r[0] === null || v >= r[0]) && (r[1] === null || v < r[1]));
  const name = Array.from({ length: n * n }, (_, k) => { const r = R.find((x) => ok(g.v[k], x.hM) && ok(slope[k], x.slope) && ok(shore[k], x.shoreM)); if (!r) throw new Error('地面規則最後一條要什麼都收（不寫條件）'); return r.ground; });
  for (const s of strokes.filter((x) => x.do === 'paint')) {
    const { box, at: where } = region(s);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (at(i) >= box[0] && at(i) <= box[2] && at(j) >= box[1] && at(j) <= box[3] && where(at(i), at(j)).out === 0 && (!s.landOnly || land[j * n + i])) name[j * n + i] = s.ground;
  }
  const list = Object.keys(KINDS).filter((k) => name.includes(k));
  const stray = name.find((k) => !KINDS[k]);
  if (stray) throw new Error(`沒有「${stray}」這種地面，有的是 ${Object.keys(KINDS).join('、')}`);
  if (list.length > 16) throw new Error('一個場景最多 16 種地面');
  const id = new Map(list.map((k, i) => [k, i]));
  const index = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) index[(n - 1 - j) * n + i] = id.get(name[j * n + i]);
  const kindAt = (e, y) => { const i = Math.min(n - 1, Math.max(0, Math.floor((e + radiusM) / groundM))); const j = Math.min(n - 1, Math.max(0, Math.floor((y + radiusM) / groundM))); const k = j * n + i; return { ground: name[k], shoreM: shore[k], slope: slope[k], h: g.v[k] }; };
  return { nx: n, index, list, kindAt, image: () => png.write(n, n, index, list.map((k) => KINDS[k].color)), table: list.map((k) => { const { color, ...rest } = KINDS[k]; return { id: k, ...rest }; }) };
}
module.exports = { KINDS, RULES, classify };
