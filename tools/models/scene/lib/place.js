// 擺放：建物照 layout.json 一件一件放，植被與碎物照 scatter.json 的規則灑。同一顆種子每次一樣；離接點與建物太近的自動清掉。
'use strict';
const { random, seed, inPoly, toLine, dir, bounds } = require('./grid.js');

const KEEP = { lane: 4, rwy: 10, beach: 6, gun: 4, pad: 4, area: 0, spawn: 4, cam: 3, tgt: 2, cave: 5 }; // 離這些接點至少幾公尺
// 哪裡不能灑：接點四周（跑道、灘頭另加自己的一半寬）、火點前方 50 公尺的射界正中、建物外框
function blocked(anchors, props) {
  const tests = [];
  for (const [name, a] of Object.entries(anchors)) {
    const kind = name.split('_')[0];
    const pad = KEEP[kind];
    if (!pad) continue;
    const line = a.line || (kind === 'beach' && a.w ? [-1, 1].map((s) => { const [x, y] = dir(a.hdg + 90); return [a.at[0] + (x * s * a.w) / 2, a.at[1] + (y * s * a.w) / 2]; }) : null) || (kind === 'gun' ? [a.at, dir(a.hdg).map((v, i) => a.at[i] + v * 50)] : null);
    const r = pad + (kind === 'rwy' ? a.w / 2 : 0);
    if (line) { const b = bounds(line, r); tests.push((e, n) => e > b[0] && e < b[2] && n > b[1] && n < b[3] && toLine(e, n, line).d < r); } else if (a.at) tests.push((e, n) => (e - a.at[0]) ** 2 + (n - a.at[1]) ** 2 < r * r);
  }
  for (const p of props) { const [w, d] = p.sizeM || [4, 4]; const [x, y] = dir(p.hdg || 0); tests.push((e, n) => { const a = e - p.at[0]; const b = n - p.at[1]; return Math.abs(a * y - b * x) < w / 2 + 2 && Math.abs(a * x + b * y) < d / 2 + 2; }); }
  return (e, n) => tests.some((t) => t(e, n));
}
// rules：{ id, part, shape, per10k（一公頃幾棵）, sizeM: [最小, 最大]（高）, wideM, ground: [種類], hM, slopeDeg, shoreM, poly, clumpM, collide, mat, why }
function scatter({ seed: base = 1, rules = [] }, { radiusM, kindAt, anchors, props, h }) {
  const no = blocked(anchors, props);
  const out = [];
  const near = (v, r) => !r || ((r[0] === null || v >= r[0]) && (r[1] === null || v < r[1]));
  for (const r of rules) {
    const rnd = random(seed(`${base}|${r.id}`));
    const step = Math.sqrt(10000 / r.per10k);
    const b = r.poly ? bounds(r.poly) : [-radiusM, -radiusM, radiusM, radiusM];
    const tan = r.slopeDeg && r.slopeDeg.map((d) => (d === null ? null : Math.tan((d * Math.PI) / 180)));
    const cx = Math.ceil((b[2] - b[0]) / step); const cy = Math.ceil((b[3] - b[1]) / step);
    let k = 0;
    for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
      const [p, q, s, t] = [rnd(), rnd(), rnd(), rnd()]; // 每一格固定用四個亂數，前面的格子有沒有中都不影響後面
      const e = Math.round((b[0] + (i + p) * step) * 10) / 10; const n = Math.round((b[1] + (j + q) * step) * 10) / 10;
      if (Math.abs(e) > radiusM || Math.abs(n) > radiusM || (r.poly && !inPoly(e, n, r.poly))) continue;
      const g = kindAt(e, n);
      if ((r.ground && !r.ground.includes(g.ground)) || !near(g.h, r.hM) || !near(g.slope, tan) || !near(g.shoreM, r.shoreM) || h(e, n) <= 0 || no(e, n)) continue;
      const tall = Math.round((r.sizeM[0] + (r.sizeM[1] - r.sizeM[0]) * s) * 10) / 10;
      out.push({ id: `${r.id}-${String(++k).padStart(4, '0')}`, rule: r.id, part: r.part, shape: r.shape, at: [e, n], hdg: Math.floor(t * 360), heightM: tall, wideM: r.wideM ?? tall, collide: r.collide || 'none', mat: r.mat || 'wood' });
    }
  }
  return out;
}
module.exports = { scatter, blocked };
