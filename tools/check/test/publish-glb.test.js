'use strict';
// 公開前掃描：模型檔裡壓縮過的網格不誤認成信箱，其他地方照掃。樣本在執行時拼出來
const test = require('node:test');
const assert = require('node:assert');
const { tree } = require('./_tree.js');
const { scanFolder, packed } = require('../publish.js');
const licenses = require('../licenses.js');

const mail = (...x) => x.join('@');
const REAL = mail('someone', 'example.org');
const NOISE = mail('0', 't.aHs'); // 大和真的湊出來的那 7 個字
const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
const long = (t) => `\x01\x02qwertyuiopas\x03 ${t} zxcvbnmasdfg\x04\x05`; // 連著可讀的字，不然本來就不看
const seg = (t, head = 0xa0) => Buffer.concat([Buffer.from([head]), Buffer.from(long(t), 'latin1'), Buffer.from([0, 1, 2, 0])]);
// parts：[內容, 壓縮的寫法 | null]。寫法可以蓋掉任何一格
function glb(parts, { json = {}, tweak = (x) => x } = {}) {
  let bin = Buffer.alloc(0);
  const views = parts.map(([data, ext]) => {
    const at = { buffer: 0, byteOffset: bin.length, byteLength: data.length };
    bin = pad(Buffer.concat([bin, data]), 0);
    return ext ? { buffer: 1, byteOffset: 0, byteLength: 4096, extensions: { [ext.key || 'EXT_meshopt_compression']: { ...at, byteStride: 16, count: 256, mode: 'ATTRIBUTES', ...ext } } } : at;
  });
  const j = pad(Buffer.from(JSON.stringify(tweak({ asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }, { byteLength: 4096 }], bufferViews: views, ...json }))), 32);
  const n = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  return Buffer.concat([Buffer.from('glTF'), n(2, 28 + j.length + bin.length, j.length), Buffer.from('JSON'), j, n(bin.length), Buffer.from('BIN\0'), bin]);
}
const scan = (buf, name = 'm.glb') => tree({ [name]: buf }, (dir) => scanFolder(dir, { book: new Map([[licenses.sha(buf), { file: 'x', by: '自己做的', license: '本專案自製', from: '自製' }]]) }).bad);
const hits = (buf, name) => scan(buf, name).filter((b) => b.startsWith('個人信箱'));

test('壓縮的網格湊出來的短亂碼不算信箱', () => {
  for (const [mode, head] of [['ATTRIBUTES', 0xa0], ['ATTRIBUTES', 0xa1], ['TRIANGLES', 0xe1], ['INDICES', 0xd1]]) assert.deepStrictEqual(scan(glb([[seg(NOISE, head), { mode }]])), []);
  assert.deepStrictEqual(scan(glb([[seg(NOISE), { key: 'KHR_meshopt_compression' }]])), []);
});
test('同樣的亂碼在別的地方照擋：文字區、沒壓縮的段落、別種檔', () => {
  const ok = [seg('沒事'), {}];
  assert.strictEqual(hits(glb([ok], { json: { asset: { version: '2.0', copyright: `前面一段說明 ${NOISE} 後面` } } })).length, 1);
  assert.strictEqual(hits(glb([ok, [seg(NOISE), null]])).length, 1);
  assert.strictEqual(hits(Buffer.concat([Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]), seg(NOISE)]), 'm.wasm').length, 1);
});
test('真的信箱在哪裡都擋，壓縮的段落裡也是', () => {
  for (const m of [REAL, REAL.toUpperCase(), mail('abc', 'qq.com'), mail('a.b-c1', 'mail.example.co.jp'), `${REAL}Zq7`, `${NOISE} ${REAL}`, `${NOISE}${mail('', 'example.org')}`]) {
    assert.strictEqual(hits(glb([[seg(m), {}]])).length, 1, '壓縮的段落');
    assert.strictEqual(hits(glb([[seg('沒事'), {}], [seg(m), null]])).length, 1, '沒壓縮的段落');
    assert.strictEqual(hits(glb([[seg(NOISE), {}]], { json: { nodes: [{ name: `說明文字說明文字 ${m}` }] } })).length, 1, '文字區');
  }
});
test('說自己壓縮過、但對不上的，當成沒壓縮', () => {
  const s = seg(NOISE);
  const same = (x) => { x.bufferViews.push({ buffer: 0, byteOffset: 4, byteLength: 8 }); return x; };
  const wrong = {
    開頭的位元組不對: glb([[seg(NOISE, 0x41), {}]]), 種類不對: glb([[s, { mode: 'TRIANGLES' }]]), 沒寫種類: glb([[s, { mode: undefined }]]),
    沒有變小: glb([[s, { count: 1 }]]), 超出檔尾: glb([[s, { byteLength: 4000 }]]), 位置是負的: glb([[Buffer.alloc(8), null], [s, { byteOffset: -4 }]]),
    和別的段落疊在一起: glb([[s, {}]], { tweak: same }), 兩段壓縮的疊在一起: glb([[s, {}], [s, { byteOffset: 4 }]]),
    別的擴充: glb([[s, { key: 'EXT_other' }]]), 資料在別的檔: glb([[s, {}]], { json: { buffers: [{ uri: 'a.bin', byteLength: 9 }] } }),
  };
  for (const [name, g] of Object.entries(wrong)) assert.strictEqual(hits(g).length, 1, name);
});
test('壓縮的段落只放行信箱這一條，而且只看檔案自己寫的範圍', () => {
  const token = `${['gh', 'p_'].join('')}${'a1B2'.repeat(6)}`;
  assert.ok(scan(glb([[seg(token), {}]])).some((b) => b.startsWith('token')));
  const [g, plain] = [glb([[seg('沒事'), {}], [seg('沒事'), null]]), glb([[seg('沒事'), null]])];
  assert.strictEqual(packed(g).length, 1);
  assert.strictEqual(packed(plain).length, 0);
  assert.deepStrictEqual(packed(Buffer.from('glTF 壞掉的檔')), []);
});
