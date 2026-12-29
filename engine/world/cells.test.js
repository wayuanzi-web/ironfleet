import test from 'node:test';
import assert from 'node:assert/strict';
import { constants, crc32, deflateSync } from 'node:zlib';
import { groundCells } from './cells.js';
import { makeWorld } from './index.js';
import { battle, island } from './test/island.js';

const N = 400, isle = island(), info = isle.info, cells = isle.ground;
/** 用系統的壓縮包成 PNG：三種壓法都要解得開 */
function png(/** @type {any} */ { px = cells, w = N, h = N, depth = 8, type = 3, lace = 0, filter = 0, opt = {}, cut = 0 } = {}) {
  const raw = Buffer.alloc((w + 1) * h); for (let j = 0; j < h; j++) { raw[j * (w + 1)] = filter; raw.set(px.subarray(j * w, (j + 1) * w), j * (w + 1) + 1); }
  const chunk = (/** @type {string} */ id, /** @type {Buffer} */ b) => { const c = Buffer.alloc(b.length + 12); c.writeUInt32BE(b.length); c.write(id, 4, 'latin1'); b.copy(c, 8); c.writeUInt32BE(typeof crc32 === 'function' ? crc32(c.subarray(4, b.length + 8)) : 0, b.length + 8); return c; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([depth, type, 0, 0, lace], 8); const z = deflateSync(raw, opt), half = z.length >> 1;
  const all = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.alloc(15)), chunk('IDAT', z.subarray(0, half)), chunk('IDAT', z.subarray(half)), chunk('IEND', Buffer.alloc(0))]);
  return all.subarray(0, all.length - cut);
}
test('三種壓法、切成好幾段的檔，都解得和原來一模一樣', () => { for (const opt of [{}, { strategy: constants.Z_FIXED }, { level: 0 }, { strategy: constants.Z_HUFFMAN_ONLY }, { level: 9 }]) assert.ok(Buffer.from(groundCells(png({ opt }), info)).equals(Buffer.from(cells)), JSON.stringify(opt)); });
test('亂的內容也解得對；給 ArrayBuffer 或一段陣列都可以', () => {
  let k = 5; const px = Uint8Array.from({ length: N * N }, () => (k = k * 48271 % 2147483647) % 5), b = png({ px }); assert.deepEqual(groundCells(b, info), px); assert.deepEqual(groundCells(new Uint8Array(b).buffer, info), px);
});
test('給原檔和給解好的號碼，世界的答案一樣；同樣輸入每次一樣，也不改到輸入', () => {
  const file = png(), before = Buffer.from(file), a = makeWorld({ terrain: isle }).create(battle()), b = makeWorld({ terrain: { info, height: isle.height, anchors: isle.anchors, png: file } }).create(battle()), seen = new Set();
  for (let i = 0; i < 4000; i++) { const x = (i * 37 % 4400) - 2200, z = (i * 91 % 4400) - 2200, g = b.ground(x, z); seen.add(g); assert.equal(g, a.ground(x, z)); assert.equal(b.cover(x, z), a.cover(x, z)); } assert.ok(seen.size >= 4, [...seen].join()); assert.ok(before.equals(file));
});
test('不對的檔說得出哪裡不對，不猜', () => {
  const bad = /** @type {[any, RegExp][]} */ ([[Buffer.from('GIF89a'.padEnd(60)), /不是 PNG/], [png({ depth: 4 }), /8 位元索引色/], [png({ type: 2 }), /8 位元索引色/], [png({ lace: 1 }), /不交錯/], [png({ filter: 1 }), /濾波/], [png({ w: 200, h: 200 }), /200×200 格.*400×400/], [png({ px: new Uint8Array(N * N).fill(9) }), /第 1 列第 1 格是 9 號.*只有 5 種/]]);
  for (const [f, say] of bad) assert.throws(() => groundCells(f, info), say);
  const whole = png(); for (const cut of [20, 60, whole.length >> 1, whole.length - 40]) assert.throws(() => groundCells(png({ cut }), info), /壞了|沒有下載完整/, `少 ${cut}`);
  let k = 11; for (let i = 0; i < 60; i++) { k = k * 48271 % 2147483647; const f = Buffer.from(whole), at = 90 + k % (whole.length - 130); f[at] ^= 1 << (k % 8); try { assert.ok(Buffer.from(groundCells(f, info)).equals(Buffer.from(cells)), `第 ${at} 個位元組壞了卻收下`); } catch (e) { if (/** @type {any} */ (e).code === 'ERR_ASSERTION') throw e; assert.match(/** @type {Error} */ (e).message, /^地面圖：/); } }
});
