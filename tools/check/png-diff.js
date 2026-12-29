// 截圖比對：差異超過畫面的 2% 就紅（預設值，要放寬照手冊1「把關的標準怎麼改」）。
// 用法：node tools/check/png-diff.js <基準資料夾> <新的資料夾> [並排圖放哪裡]　　只收 PNG（JPEG 壓縮會自己造成差異）
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const LIMIT = 0.02;
const STEP = 16; // 一個像素的紅綠藍任何一色差超過這麼多才算不同，濾掉反鋸齒的小抖動

function decode(buf) {
  if (buf.toString('latin1', 1, 4) !== 'PNG') throw new Error('不是 PNG');
  const [w, h, depth, type, , , lace] = [buf.readUInt32BE(16), buf.readUInt32BE(20), buf[24], buf[25], buf[26], buf[27], buf[28]];
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type];
  if (depth !== 8 || !ch || lace) throw new Error('只看得懂 8 位元、不交錯的 PNG');
  const data = [];
  for (let o = 8; o < buf.length;) { const n = buf.readUInt32BE(o); if (buf.toString('latin1', o + 4, o + 8) === 'IDAT') data.push(buf.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  const raw = zlib.inflateSync(Buffer.concat(data));
  const row = w * ch;
  const px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= ch ? px[y * row + x - ch] : 0;
      const b = y ? px[(y - 1) * row + x] : 0;
      const c = x >= ch && y ? px[(y - 1) * row + x - ch] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const add = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      px[y * row + x] = raw[y * (row + 1) + 1 + x] + add;
    }
  }
  const rgb = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = px[i * ch + (ch < 3 ? 0 : k)];
  return { w, h, rgb };
}
function encode({ w, h, rgb }) {
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); const n = Buffer.alloc(8); n.writeUInt32BE(d.length); n.writeUInt32BE(zlib.crc32(b), 4); return Buffer.concat([n.subarray(0, 4), b, n.subarray(4)]); };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// 回傳 { part: 差多少（0–1）, sheet: 舊、新、差異三張並排 }；大小不同算全部不同
function compare(a, b) {
  if (a.w !== b.w || a.h !== b.h) return { part: 1, sheet: null };
  const { w, h } = a;
  const sheet = { w: w * 3, h, rgb: Buffer.alloc(w * 3 * h * 3) };
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const off = [0, 1, 2].some((k) => Math.abs(a.rgb[i + k] - b.rgb[i + k]) > STEP);
      if (off) n++;
      for (let k = 0; k < 3; k++) {
        const o = (y * w * 3 + x) * 3 + k;
        sheet.rgb[o] = a.rgb[i + k]; sheet.rgb[o + w * 3] = b.rgb[i + k]; sheet.rgb[o + w * 6] = off ? (k ? 0 : 255) : b.rgb[i + k] >> 2;
      }
    }
  }
  return { part: n / (w * h), sheet };
}
function folders(base, now, out, limit = LIMIT) {
  const list = (d) => fs.readdirSync(d, { recursive: true }).map(String).filter((f) => f.endsWith('.png')).sort();
  const bad = [];
  const notes = [];
  const [olds, news] = [list(base), list(now)];
  if (!olds.length) bad.push('截圖比對：基準資料夾裡沒有 PNG');
  for (const f of olds) {
    if (!news.includes(f)) { bad.push(`截圖比對：${f} 這次沒有截到`); continue; }
    const r = compare(decode(fs.readFileSync(path.join(base, f))), decode(fs.readFileSync(path.join(now, f))));
    const say = `截圖比對：${f} 差 ${(r.part * 100).toFixed(2)}%`;
    if (r.part > limit) {
      bad.push(`${say}，門檻 ${limit * 100}%`);
      if (out && r.sheet) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), encode(r.sheet)); }
    } else notes.push(say);
  }
  for (const f of news) if (!olds.includes(f)) notes.push(`截圖比對：${f} 是新的，還沒有基準`);
  return { bad, notes };
}
module.exports = { decode, encode, compare, folders, LIMIT };

if (require.main === module) {
  const [a, b, out] = process.argv.slice(2);
  if (!a || !b) { console.error('用法：node tools/check/png-diff.js <基準資料夾> <新的資料夾> [並排圖放哪裡]'); process.exit(1); }
  const r = folders(a, b, out);
  if (r.notes.length) console.log(r.notes.join('\n'));
  if (r.bad.length) { console.error(r.bad.join('\n')); process.exit(1); }
}
