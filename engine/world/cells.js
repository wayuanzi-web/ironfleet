// 地面圖（`ground.png`）解成每一格的號碼。自己解，不用瀏覽器的看圖功能：那個只給顏色、不給號碼，也沒辦法在沒有畫面的地方跑。
// 只收場景工具產生的那一種：8 位元索引色、不交錯、沒有濾波、正方形，第一列在最北。號碼＝`terrain.json` 的 `ground[]` 第幾個。

const SIGN = [137, 80, 78, 71, 13, 10, 26, 10], ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
/** 長度與距離的代號：起點、多讀幾位 */
const LEN = steps(28, 3, i => i < 8 ? 0 : (i >> 2) - 1), DIST = steps(30, 1, i => i < 4 ? 0 : (i >> 1) - 1); LEN.push([258, 0]);
/** @param {number} n @param {number} from @param {(i: number) => number} more */
function steps(n, from, more) { const l = []; for (let i = 0, b = from; i < n; i++) { const x = more(i); l.push([b, x]); b += 1 << x; } return l; }
const broken = () => new Error('地面圖：檔案壞了，或沒有下載完整');

/** 每一種長度的代號有幾個、照順序是誰 @param {number[]} bits */
function codes(bits) { const count = new Uint16Array(16), at = new Uint16Array(16), who = new Uint16Array(bits.length); for (const b of bits) count[b]++; count[0] = 0; for (let i = 1; i < 16; i++) at[i] = at[i - 1] + count[i - 1]; bits.forEach((b, i) => { if (b) who[at[b]++] = i; }); return { count, who }; }

/** 解壓縮（zlib 包起來的 deflate） @param {Uint8Array} src @param {number} size 解開應該多大 */
function inflate(src, size) {
  const out = new Uint8Array(size); let p = 2, hold = 0, have = 0, o = 0;
  const bit = () => { if (!have) { if (p >= src.length) throw broken(); hold = src[p++]; have = 8; } const b = hold & 1; hold >>= 1; have--; return b; };
  const read = (/** @type {number} */ n) => { let v = 0; for (let i = 0; i < n; i++) v |= bit() << i; return v; };
  const next = (/** @type {{ count: Uint16Array, who: Uint16Array }} */ t) => { let code = 0, first = 0, at = 0; for (let i = 1; i < 16; i++) { code |= bit(); const n = t.count[i]; if (code - n < first) return t.who[at + code - first]; at += n; first = (first + n) << 1; code <<= 1; } throw broken(); };
  if ((src[0] & 15) !== 8 || ((src[0] << 8) | src[1]) % 31 || src[1] & 32) throw broken();
  for (let last = 0; !last;) {
    last = read(1); const kind = read(2);
    if (kind === 0) { have = 0; const n = src[p] | (src[p + 1] << 8); p += 4; if (!(p + n <= src.length && o + n <= size)) throw broken(); out.set(src.subarray(p, p + n), o); p += n; o += n; continue; }
    if (kind === 3) throw broken();
    let lit, dist;
    if (kind === 1) { lit = codes(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dist = codes(Array(30).fill(5)); } else {
      const a = read(5) + 257, b = read(5) + 1, c = read(4) + 4, small = Array(19).fill(0); for (let i = 0; i < c; i++) small[ORDER[i]] = read(3);
      const t = codes(small), all = /** @type {number[]} */ ([]); while (all.length < a + b) { const s = next(t); if (s < 16) all.push(s); else { const v = s === 16 ? all[all.length - 1] : 0; if (v === undefined) throw broken(); for (let n = s === 16 ? 3 + read(2) : s === 17 ? 3 + read(3) : 11 + read(7); n; n--) all.push(v); } }
      if (all.length > a + b) throw broken(); lit = codes(all.slice(0, a)); dist = codes(all.slice(a));
    }
    for (;;) {
      const s = next(lit); if (s === 256) break; if (s < 256) { if (o >= size) throw broken(); out[o++] = s; continue; }
      const l = LEN[s - 257]; if (!l) throw broken(); const n = l[0] + read(l[1]), d = DIST[next(dist)]; if (!d) throw broken(); const back = d[0] + read(d[1]); if (back > o || o + n > size) throw broken();
      for (let i = 0; i < n; i++, o++) out[o] = out[o - back];
    }
  }
  let a = 1, b = 0; for (let i = 0; i < size;) { for (const end = Math.min(size, i + 3800); i < end; i++) { a += out[i]; b += a; } a %= 65521; b %= 65521; }
  if (o !== size || p + 4 > src.length || ((src[p] << 24 | src[p + 1] << 16 | src[p + 2] << 8 | src[p + 3]) >>> 0) !== b * 65536 + a) throw broken();
  return out;
}

/**
 * 每一格的號碼（第一列在最北，一列由西到東）。圖和場景檔對不上就丟例外，不猜
 * @param {ArrayBuffer | Uint8Array} file `ground.png` 原檔 @param {{ radiusM: number, groundM: number, ground: readonly { id: string }[] }} info `terrain.json`
 */
export function groundCells(file, info) {
  const f = file instanceof Uint8Array ? file : new Uint8Array(file), u32 = (/** @type {number} */ i) => (f[i] << 24 | f[i + 1] << 16 | f[i + 2] << 8 | f[i + 3]) >>> 0;
  if (f.length < 33 || SIGN.some((b, i) => f[i] !== b)) throw new Error('地面圖：不是 PNG 檔');
  const n = u32(16), want = Math.round(2 * info.radiusM / info.groundM);
  if (f[24] !== 8 || f[25] !== 3 || f[28] !== 0) throw new Error('地面圖：要 8 位元索引色、不交錯的 PNG。請用場景工具產生的原檔，不要再轉檔或壓縮');
  if (n !== want || u32(20) !== want) throw new Error(`地面圖：${n}×${u32(20)} 格，照場景檔應該是 ${want}×${want}`);
  const parts = []; let total = 0;
  for (let p = 8; p + 12 <= f.length;) { const l = u32(p); if (p + 12 + l > f.length) throw broken(); if (u32(p + 4) === 0x49444154) { parts.push(f.subarray(p + 8, p + 8 + l)); total += l; } p += 12 + l; }
  const packed = new Uint8Array(total); let at = 0; for (const p of parts) { packed.set(p, at); at += p.length; }
  const raw = inflate(packed, (n + 1) * n), cells = new Uint8Array(n * n), kinds = info.ground.length;
  for (let j = 0; j < n; j++) { const s = j * (n + 1); if (raw[s]) throw new Error('地面圖：有濾波。請用場景工具產生的原檔，不要再轉檔或壓縮'); cells.set(raw.subarray(s + 1, s + 1 + n), j * n); }
  for (let i = 0; i < cells.length; i++) if (cells[i] >= kinds) throw new Error(`地面圖：第 ${Math.floor(i / n) + 1} 列第 ${i % n + 1} 格是 ${cells[i]} 號，場景檔只有 ${kinds} 種地面`);
  return cells;
}
