// 替身的誤差：做好的地形和公開高度檔最細的格子比。筆畫動過的地方（拿掉現代的東西、浚深、整平）不算。
'use strict';
const G = require('./grid.js');
const B = require('./build.js');
const D = require('./dem.js');

const pick = (a, q) => (a.length ? Math.round(a[Math.min(a.length - 1, Math.floor(a.length * q))] * 100) / 100 : 0);
const sum = (a) => { a.sort((x, y) => x - y); return { p95: pick(a, 0.95), max: pick(a, 1), n: a.length }; };
// 有交戰區就只比交戰區，沒有就比整個場景。k：最多一邊幾點
function measure(s, { k = 900, cut } = {}) {
  const p = s.params; const d = (p.sources || []).slice().sort((a, b) => a.stepM - b.stepM)[0];
  if (!d) throw new Error(`${s.id} 沒有高度檔，沒得比`);
  const c = p.combat?.length ? G.bounds(p.combat.flatMap((z) => z.poly)) : [-p.radiusM, -p.radiusM, p.radiusM, p.radiusM];
  const native = (d.from || 'cop') === 'cop' ? 30 : 4; const stepM = Math.max(native, Math.ceil(Math.max(c[2] - c[0], c[3] - c[1]) / k));
  const box = { at: [c[0], c[1]], nx: Math.floor((c[2] - c[0]) / stepM) + 1, ny: Math.floor((c[3] - c[1]) / stepM) + 1 };
  const real = D.cut(p.origin, 0, stepM, { from: d.from || 'cop', box, ...cut }); const deep = D.FROM[d.from || 'cop'].depth;
  if (d.pondHa) B.drain(real, Uint8Array.from(real.v, (h) => (h > 0.3 ? 1 : 0)), (d.pondHa * 10000) / (stepM * stepM)); // 填小水塘是故意的，兩邊都填
  const mine = B.build(s); const plain = B.build({ ...s, shape: { ...s.shape, strokes: [] } }); // 同一份來源，不加筆畫
  const n = box.nx * box.ny; const land = []; const water = []; const [wet, dry] = [new Uint8Array(n), new Uint8Array(n)]; const skip = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const e = c[0] + (i % box.nx) * stepM; const y = c[1] + Math.floor(i / box.nx) * stepM; const a = mine.h(e, y); const r = Math.max(p.water.seaM, real.v[i]); const shore = deep ? 0 : 0.3;
    skip[i] = Math.abs(a - plain.h(e, y)) > 0.02 ? 1 : 0; wet[i] = a > 0 ? 1 : 0; dry[i] = r > shore ? 1 : 0;
    if (skip[i]) continue;
    if (r > shore) land.push(Math.abs(a - r)); else if (deep) water.push(Math.abs(a - r));
  }
  const move = []; for (const [x, y] of [[wet, dry], [dry, wet]]) { const dist = G.distance(x, box.nx, box.ny, stepM); for (let i = 0; i < n; i++) if (!skip[i] && y[i] && !x[i]) move.push(dist[i]); }
  return { where: p.combat?.length ? '交戰區' : '整個場景（沒有交戰區）', stepM, points: n, land: sum(land), water: sum(water), shore: sum(move) };
}
module.exports = { measure };
