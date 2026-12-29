// 修地形的筆畫（shape.json）：照順序一筆一筆改高度。每一筆都是「看這一點的位置，算新的高度」，所以同一份筆畫在 2 公尺或 60 公尺的格子上都對得起來。
//   sea　清成海　　shelf　淺灘、礁盤、等深線　　coast　一座島或一段陸地：岸線、沙灘、陸地高度、貼岸的礁　　hill　一座丘
//   level　整平、墊高、挖低（跑道、堤道、壕溝、航道；h 寫 "here" ＝照中心原來的高度，火點的平台用）
//   rough　小起伏　　paint　只改地面種類，不改高度（在 ground.js 用）
'use strict';
const { toPoly, toLine, bounds, dir, smooth, seed, sample } = require('./grid.js');

const lerp = (a, b, t) => a + (b - a) * t;
// 多邊形、圓、有寬度的線：裡面 0，外面是離邊緣幾公尺；線另外給那一點的高度
function region(s) {
  if (s.at) return { box: bounds([s.at], s.r), at: (e, n) => ({ out: Math.max(0, Math.sqrt((e - s.at[0]) ** 2 + (n - s.at[1]) ** 2) - s.r), h: s.h }) };
  if (s.poly) return { box: bounds(s.poly), at: (e, n) => ({ out: Math.max(0, -toPoly(e, n, s.poly)), h: s.h }) };
  return { box: bounds(s.line, s.w / 2), at: (e, n) => {
    const { d, i, t } = toLine(e, n, s.line);
    const [a, b] = [s.line[i], s.line[i + 1]];
    return { out: Math.max(0, d - s.w / 2), h: s.h ?? lerp(a[2], b[2], t) };
  } };
}
function noise(s) {
  const k = seed(s.seed ?? s.id);
  const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ k; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  return (e, n) => {
    const x = Math.floor(e); const y = Math.floor(n); const u = smooth(e - x); const v = smooth(n - y);
    return lerp(lerp(hash(x, y), hash(x + 1, y), u), lerp(hash(x, y + 1), hash(x + 1, y + 1), u), v) * 2 - 1;
  };
}
// 每一種筆畫回傳 { box: 會動到的範圍, f(原來的高度, 東, 北) → 新的高度 }
const DO = {
  // 海：整塊先清成外海的深度（把現在的陸地、填海、人工島拿掉），再用下面幾筆刻當年的
  sea(s, { seaM }) { const g = region(s); return { box: g.box, f: (h, e, n) => (g.at(e, n).out > 0 ? h : s.h ?? seaM) }; },
  // 淺灘：礁盤、沙洲、等深線。邊緣深 rimM，往裡 inM 公尺變成 m，往外 edgeM 公尺落到外海
  shelf(s, { seaM }) {
    const { rimM = s.m, inM = 0, edgeM = 40 } = s;
    return { box: bounds(s.poly, edgeM), f(h, e, n) {
      const d = toPoly(e, n, s.poly);
      if (d <= -edgeM) return h;
      return Math.max(h, d >= 0 ? lerp(rimM, s.m, inM ? smooth(d / inM) : 1) : lerp(rimM, seaM, -d / edgeM));
    } };
  },
  // 陸地：岸線就是 poly（高度 0），往裡 beachM 公尺升到 beachH，再升到 landH；dem 為真時疊上高度檔；reef 是貼著岸的一圈礁
  coast(s, { seaM, dem }) {
    const { beachM = 12, beachH = 1.2, landM = 60, landH = 3, demFadeM = 25, reef = null } = s;
    const under = reef ? reef.w + reef.edgeM : 0;
    return { box: bounds(s.poly, under), f(h, e, n) {
      const d = toPoly(e, n, s.poly);
      if (d >= 0) {
        const own = d < beachM ? (beachH * d) / beachM : lerp(beachH, landH, smooth((d - beachM) / landM));
        return s.dem ? Math.max(own, dem(e, n) * smooth(d / demFadeM)) : own;
      }
      const out = -d;
      if (!reef || out >= under) return h;
      const near = Math.min(10, reef.w / 2);
      return Math.max(h, out < near ? (reef.m * out) / near : out < reef.w ? reef.m : lerp(reef.m, seaM, (out - reef.w) / reef.edgeM));
    } };
  },
  hill(s) {
    const [x, y] = dir(s.hdg || 0);
    const r = Math.max(s.rx, s.ry);
    return { box: bounds([s.at], r), f(h, e, n) {
      const p = e - s.at[0]; const q = n - s.at[1];
      const a = (p * y - q * x) / s.rx; const b = (p * x + q * y) / s.ry; // ry 沿著 hdg，rx 橫著
      const t = 1 - (a * a + b * b);
      if (t <= 0 || h <= 0) return h;
      return Math.max(h, lerp(h, s.topM, Math.min(1, (t * t) / (1 - (s.flat || 0))) * smooth(h / 2))); // flat＝丘頂有幾成是平的；靠岸 2 公尺以下收掉，岸線不動
    } };
  },
  level(s) {
    const { mode = 'set', blendM = 4 } = s;
    const g = region(s);
    const pad = blendM;
    return { box: [g.box[0] - pad, g.box[1] - pad, g.box[2] + pad, g.box[3] + pad], f(h, e, n) {
      const { out, h: to } = g.at(e, n);
      if (out >= blendM && blendM > 0) return h;
      const v = blendM > 0 ? lerp(to, h, out / blendM) : out > 0 ? h : to;
      return mode === 'up' ? Math.max(h, v) : mode === 'down' ? Math.min(h, v) : v;
    } };
  },
  rough(s) {
    const f = noise(s);
    const { aboveM = 0.5, fadeM = 2 } = s;
    const g = s.poly ? region(s) : null;
    return { box: g ? g.box : null, f(h, e, n) {
      if (h <= aboveM || (g && g.at(e, n).out > 0)) return h;
      return h + s.ampM * Math.min(1, (h - aboveM) / fadeM) * f(e / s.scaleM, n / s.scaleM);
    } };
  },
};
function apply(grid, strokes, env) {
  for (const s of strokes) {
    if (s.do === 'paint') continue;
    const { box, f } = DO[s.do](s.h === 'here' ? { ...s, h: sample(grid, s.at[0], s.at[1]) } : s, env);
    const [w, x, y, z] = box || [-Infinity, -Infinity, Infinity, Infinity];
    const c = (v, a, m, up) => Math.min(m, Math.max(0, (up ? Math.ceil : Math.floor)((v - a) / grid.stepM)));
    const [i0, i1] = [c(w, grid.at[0], grid.nx - 1), c(y, grid.at[0], grid.nx - 1, true)];
    const [j0, j1] = [c(x, grid.at[1], grid.ny - 1), c(z, grid.at[1], grid.ny - 1, true)];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * grid.nx + i;
      grid.v[k] = f(grid.v[k], grid.at[0] + i * grid.stepM, grid.at[1] + j * grid.stepM);
    }
  }
  return grid;
}
module.exports = { apply, region, STROKES: Object.keys(DO).concat('paint') };
