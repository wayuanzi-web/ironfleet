// 高度檔：從公開的雲端 GeoTIFF（COG）只抓用得到的那幾塊，轉成以場景原點為中心的公尺方格，存成來源資料夾裡的 dem-<代號>.bin。
// 原始檔不進 repo；進 repo 的是裁切、轉格過的這一小塊，出處與授權寫在 refs.json。
// 只讀得懂單一波段、32 位元浮點、分塊、deflate（Copernicus GLO-30 就是這樣）；別種格式要加再加。
'use strict';
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const { make } = require('./grid.js');

// 讀一段檔案。走 curl，代理與憑證照機器的設定
function range(url, from, length) {
  const buf = execFileSync('curl', ['-sS', '--fail', '--retry', '4', '--max-time', '120', '-r', `${from}-${from + length - 1}`, '--', url], { maxBuffer: 1 << 28 });
  if (buf.length !== length) throw new Error(`${url} 要 ${length} 個位元組，只拿到 ${buf.length}`);
  return buf;
}
function open(url, read = range) {
  let head = read(url, 0, 1 << 16);
  const need = (end) => { if (end > head.length) head = read(url, 0, end); };
  if (head.readUInt16LE(0) !== 0x4949 || head.readUInt16LE(2) !== 42) throw new Error('只讀得懂小端序的 TIFF');
  const ifd = head.readUInt32LE(4);
  need(ifd + 2);
  const n = head.readUInt16LE(ifd);
  need(ifd + 2 + n * 12);
  const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 };
  const tags = {};
  for (let i = 0; i < n; i++) {
    const p = ifd + 2 + i * 12;
    const type = head.readUInt16LE(p + 2);
    const count = head.readUInt32LE(p + 4);
    if (!SIZE[type]) continue;
    const at = SIZE[type] * count <= 4 ? p + 8 : head.readUInt32LE(p + 8);
    need(at + SIZE[type] * count);
    tags[head.readUInt16LE(p)] = Array.from({ length: count }, (_, k) => { const q = at + k * SIZE[type]; return type === 3 ? head.readUInt16LE(q) : type === 4 ? head.readUInt32LE(q) : type === 12 ? head.readDoubleLE(q) : head[q]; });
  }
  const one = (t, d) => (tags[t] ? tags[t][0] : d);
  if (one(258) !== 32 || one(339) !== 3 || one(277, 1) !== 1 || ![8, 32946].includes(one(259)) || ![1, 3].includes(one(317, 1)) || !tags[324]) throw new Error('這種 TIFF 還讀不懂：要單一波段、32 位元浮點、分塊、deflate');
  const [sx, sy] = tags[33550];
  const tie = tags[33922];
  const cells = new Map();
  const T = { w: one(322), h: one(323), across: Math.ceil(one(256) / one(322)), predictor: one(317, 1) };
  function tile(k) {
    if (!cells.has(k)) {
      const raw = zlib.inflateSync(read(url, tags[324][k], tags[325][k]));
      const out = new Float32Array(T.w * T.h);
      for (let y = 0; y < T.h; y++) {
        const row = Buffer.from(raw.subarray(y * T.w * 4, (y + 1) * T.w * 4));
        if (T.predictor === 1) { for (let x = 0; x < T.w; x++) out[y * T.w + x] = row.readFloatLE(x * 4); continue; }
        for (let i = 1; i < row.length; i++) row[i] = (row[i] + row[i - 1]) & 255; // 浮點預測：先差分還原，再把四個位元組平面併回來
        const b = Buffer.alloc(4);
        for (let x = 0; x < T.w; x++) { for (let c = 0; c < 4; c++) b[c] = row[c * T.w + x]; out[y * T.w + x] = b.readFloatBE(0); }
      }
      cells.set(k, out);
    }
    return cells.get(k);
  }
  const W = one(256);
  const H = one(257);
  const pixel = (c, r) => { const x = Math.min(W - 1, Math.max(0, c)); const y = Math.min(H - 1, Math.max(0, r)); return tile(Math.floor(y / T.h) * T.across + Math.floor(x / T.w))[(y % T.h) * T.w + (x % T.w)]; };
  // 座標標在格心（point）還是格子左上角（area），檔案自己會說；讀錯會整張偏半格
  const keys = tags[34735] || [];
  const half = Array.from({ length: keys.length / 4 }, (_, i) => keys.slice(i * 4, i * 4 + 4)).some((k) => k[0] === 1025 && k[3] === 2) ? 0 : 0.5;
  // 經緯度 → 高度，雙線性
  const at = (lat, lon) => {
    const x = (lon - tie[3]) / sx - half;
    const y = (tie[4] - lat) / sy - half;
    if (x < -1 || y < -1 || x > W || y > H) return null;
    const i = Math.floor(x); const j = Math.floor(y); const u = x - i; const v = y - j;
    return (pixel(i, j) * (1 - u) + pixel(i + 1, j) * u) * (1 - v) + (pixel(i, j + 1) * (1 - u) + pixel(i + 1, j + 1) * u) * v;
  };
  return { at };
}
// 一度緯線、一度經線有幾公尺（WGS 84，場景只有幾十公里，用原點那裡的值就夠）
function perDegree(lat) {
  const s = Math.sin((lat * Math.PI) / 180);
  const w = 1 - 0.00669437999014 * s * s;
  return [(Math.PI / 180) * 6378137 * (1 - 0.00669437999014) / (w * Math.sqrt(w)), (Math.PI / 180) * 6378137 * Math.cos((lat * Math.PI) / 180) / Math.sqrt(w)];
}
// Copernicus GLO-30 一度一塊，檔名照西南角
function copernicus(lat, lon) {
  const a = Math.floor(lat); const b = Math.floor(lon);
  const t = `Copernicus_DSM_COG_10_${a < 0 ? 'S' : 'N'}${String(Math.abs(a)).padStart(2, '0')}_00_${b < 0 ? 'W' : 'E'}${String(Math.abs(b)).padStart(3, '0')}_00_DEM`;
  return `https://copernicus-dem-30m.s3.amazonaws.com/${t}/${t}.tif`;
}
// NOAA NCEI CUDEM 1/9 角秒（夏威夷，陸地加水深）四分之一度一塊，檔名照西北角
function cudemHawaii(lat, lon) {
  const n = Math.ceil(lat * 4) / 4; const w = -Math.floor(lon * 4) / 4;
  const t = (v) => `${Math.floor(v)}x${String(Math.round((v % 1) * 100)).padStart(2, '0')}`;
  return `https://noaa-nos-coastal-lidar-pds.s3.us-east-1.amazonaws.com/dem/NCEI_ninth_Topobathy_Hawaii_9428/tiles/ncei19_n${t(n)}_w${t(w)}_2021v1.tif`;
}
// 要讀的塊很多時，一塊一塊抓太慢：整個檔抓一次，之後都從記憶體讀
function whole() { const files = new Map(); return (url, from, length) => { if (!files.has(url)) files.set(url, execFileSync('curl', ['-sS', '--fail', '--retry', '4', '--max-time', '900', '--', url], { maxBuffer: 1 << 30 })); return files.get(url).subarray(from, from + length); }; }
// params.json 的 sources 寫 from 選哪一種；沒寫是 cop。depth＝海面底下是真的水深（不是填 0）
const FROM = { cop: { urls: copernicus }, 'cudem-hawaii': { urls: cudemHawaii, whole: true, depth: true } };
// 照 params.json 的一筆 sources 抓。floorM：比這更深的都當這個深；roundM：離海平面 2 公尺以上的取到幾公尺，檔案小很多
function fetch(origin, d, o = {}) {
  const g = cut(origin, 0, d.stepM, { from: d.from || 'cop', box: d, ...o });
  return roundOff(d.floorM === undefined ? g : { ...g, v: g.v.map((h) => Math.max(d.floorM, h)) }, d.roundM);
}
function roundOff(g, m) { return m ? { ...g, v: g.v.map((h) => (Math.abs(h) < 2 ? h : Math.round(h / m) * m)) } : g; }
// 裁一塊：以原點為中心、半徑幾公尺的正方形，或指定 box＝{ at, nx, ny }（公尺，離原點）。跨好幾個檔會自己接
function cut(origin, radiusM, stepM, { from = 'cop', urls = FROM[from].urls, read = FROM[from].whole ? whole() : range, box = null } = {}) {
  const half = Math.ceil(radiusM / stepM);
  const g = box ? make(box.at, stepM, box.nx, box.ny) : make([-half * stepM, -half * stepM], stepM, 2 * half + 1, 2 * half + 1);
  const [my, mx] = perDegree(origin[0]);
  const files = new Map();
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const lat = origin[0] + (g.at[1] + j * stepM) / my; const lon = origin[1] + (g.at[0] + i * stepM) / mx;
    const u = urls(lat, lon);
    if (!files.has(u)) files.set(u, open(u, read));
    g.v[j * g.nx + i] = files.get(u).at(lat, lon) ?? 0;
  }
  return g;
}
// 存檔用：16 位元整數，一格 0.05 公尺（和 height.bin 相同）
function pack(g, scaleM = 0.05) {
  const b = Buffer.alloc(g.v.length * 2);
  g.v.forEach((h, i) => { const q = Math.round(h / scaleM); if (q < -32768 || q > 32767) throw new Error(`高度 ${h} 公尺放不進 16 位元，scaleM 要改大`); b.writeInt16LE(q, i * 2); });
  return b;
}
function unpack(buf, { at, stepM, nx, ny, scaleM = 0.05, baseM = 0 }) {
  if (buf.length !== nx * ny * 2) throw new Error(`高度檔的大小不對：要 ${nx * ny * 2} 個位元組，現在 ${buf.length}`);
  const g = make(at, stepM, nx, ny);
  for (let i = 0; i < g.v.length; i++) g.v[i] = buf.readInt16LE(i * 2) * scaleM + baseM;
  return g;
}
module.exports = { FROM, open, cut, fetch, roundOff, pack, unpack, perDegree, copernicus, range };
