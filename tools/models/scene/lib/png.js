// 8 位元索引色的 PNG：寫與讀。壓縮自己寫，不用內建的 zlib：不同版本、不同機器的 zlib 壓出來的位元組會不一樣，產物就比不了。
'use strict';
const zlib = require('zlib');

const TABLE = Int32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const adler = (b) => { let a = 1; let s = 0; for (const x of b) { a = (a + x) % 65521; s = (s + a) % 65521; } return ((s << 16) | a) >>> 0; };
const LEN = []; const DIST = [];
for (let i = 0, base = 3; i < 28; i++) { const x = i < 8 ? 0 : (i >> 2) - 1; LEN.push([base, x]); base += 1 << x; }
LEN.push([258, 0]);
for (let i = 0, base = 1; i < 30; i++) { const x = i < 4 ? 0 : (i >> 1) - 1; DIST.push([base, x]); base += 1 << x; }
const pick = (list, v) => { let i = list.length - 1; while (list[i][0] > v) i--; return i; };

// deflate，固定的霍夫曼表，重複的地方往前找：同一列前面幾格、上一列。地面種類圖大片相同，夠用
function deflate(data, width) {
  const out = [];
  let bits = 0; let n = 0;
  const put = (v, c) => { bits |= v << n; n += c; while (n >= 8) { out.push(bits & 255); bits >>>= 8; n -= 8; } };
  const code = (v, c) => { let r = 0; for (let i = 0; i < c; i++) r |= ((v >> i) & 1) << (c - 1 - i); put(r, c); };
  const lit = (v) => (v < 144 ? code(48 + v, 8) : v < 256 ? code(400 + v - 144, 9) : v < 280 ? code(v - 256, 7) : code(192 + v - 280, 8));
  put(1, 1); put(1, 2);
  const back = [1, 2, width - 1, width, width + 1, 2 * width];
  for (let i = 0; i < data.length;) {
    let best = 0; let from = 0;
    for (const d of back) {
      if (d > i || d > 32768) continue;
      let l = 0;
      while (l < 258 && i + l < data.length && data[i + l] === data[i + l - d]) l++;
      if (l > best) { best = l; from = d; }
    }
    if (best < 3) { lit(data[i++]); continue; }
    const a = pick(LEN, best); lit(257 + a); put(best - LEN[a][0], LEN[a][1]);
    const b = pick(DIST, from); code(b, 5); put(from - DIST[b][0], DIST[b][1]);
    i += best;
  }
  lit(256);
  if (n) out.push(bits & 255);
  const tail = Buffer.alloc(4); tail.writeUInt32BE(adler(data));
  return Buffer.concat([Buffer.from([0x78, 0x01]), Buffer.from(out), tail]);
}
const chunk = (type, body) => { const b = Buffer.alloc(12 + body.length); b.writeUInt32BE(body.length); b.write(type, 4, 'latin1'); body.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + body.length)), 8 + body.length); return b; };
// pixels：一格一個號碼，第一列在最上面（北邊）。palette：[[r, g, b], …]
function write(width, height, pixels, palette) {
  const head = Buffer.alloc(13); head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([8, 3, 0, 0, 0], 8);
  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) raw.set(pixels.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from(palette.flat())), chunk('IDAT', deflate(raw, width + 1)), chunk('IEND', Buffer.alloc(0))]);
}
// 只讀自己寫的這一種
function read(buf) {
  const width = buf.readUInt32BE(16); const height = buf.readUInt32BE(20);
  if (buf[24] !== 8 || buf[25] !== 3 || buf[28] !== 0) throw new Error('只讀得懂 8 位元索引色的 PNG');
  const parts = [];
  for (let p = 8; p < buf.length;) { const l = buf.readUInt32BE(p); if (buf.toString('latin1', p + 4, p + 8) === 'IDAT') parts.push(buf.subarray(p + 8, p + 8 + l)); p += 12 + l; }
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) { if (raw[y * (width + 1)] !== 0) throw new Error('只讀得懂沒有濾波的 PNG'); pixels.set(raw.subarray(y * (width + 1) + 1, (y + 1) * (width + 1)), y * width); }
  return { width, height, pixels };
}
module.exports = { write, read };
