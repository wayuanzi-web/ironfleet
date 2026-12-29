'use strict';
// 公開前掃描：模型檔裡的幾何（壓縮、沒壓縮）不誤認成信箱，其他地方照掃。樣本在執行時拼出來
const test = require('node:test');
const assert = require('node:assert');
const { tree } = require('./_tree.js');
const { scanFolder, geometry } = require('../publish.js');
const licenses = require('../licenses.js');

const mail = (...x) => x.join('@');
const REAL = mail('someone', 'example.org');
const NOISE = mail('0', 't.aHs'); // 大和真的湊出來的那 7 個字（壓縮過）
const NOISE2 = mail('S.S.S', 'SAS.SAS'); // 翔鶴真的湊出來的那 13 個字（沒壓縮）
const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
const long = (t) => `\x01\x02qwertyuiopas\x03 ${t} zxcvbnmasdfg\x04\x05`; // 連著可讀的字，不然本來就不看
const seg = (t, head = 0xa0) => pad(Buffer.concat([Buffer.from([head]), Buffer.from(long(t), 'latin1'), Buffer.from([0, 1, 2, 0])]), 0);
// parts：[內容, 哪一種]。null＝沒人引用的段落；GEO＝沒壓縮的幾何；物件＝壓縮的幾何，可以蓋掉任何一格。edit 改 JSON，其他改檔頭
const GEO = 'geo';
const KEY = 'EXT_meshopt_compression';
function glb(parts, { edit = () => {}, magic = 'glTF', version = 2, tag = 'JSON', bin2 = 'BIN\0', binSize, cut = 0 } = {}) {
  let bin = Buffer.alloc(0);
  const [accessors, primitives] = [[], []];
  const bufferViews = parts.map(([data, how], i) => {
    const at = { buffer: 0, byteOffset: bin.length, byteLength: data.length };
    bin = pad(Buffer.concat([bin, data]), 0);
    if (!how) return at;
    accessors.push({ bufferView: i, componentType: 5121, type: 'VEC4', normalized: true, count: how === GEO ? data.length >> 2 : 1024 });
    primitives.push({ attributes: { COLOR_0: accessors.length - 1 } });
    return how === GEO ? at : { buffer: 1, byteOffset: 0, byteLength: 4096, extensions: { [how.key || KEY]: { ...at, byteStride: 16, count: 256, mode: 'ATTRIBUTES', ...how } } };
  });
  const json = { asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }, { byteLength: 4096 }], bufferViews, accessors, meshes: [{ primitives }] };
  edit(json);
  const j = pad(Buffer.from(JSON.stringify(json)), 32);
  const n = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  return Buffer.concat([Buffer.from(magic), n(version, 28 + j.length + bin.length, j.length), Buffer.from(tag), j, n(binSize ?? bin.length), Buffer.from(bin2), bin.subarray(0, bin.length - cut)]);
}
const scan = (buf, name = 'm.glb') => tree({ [name]: buf }, (dir) => scanFolder(dir, { book: new Map([[licenses.sha(buf), { file: 'x', by: '自己做的', license: '本專案自製', from: '自製' }]]) }).bad);
const hits = (buf, name) => scan(buf, name).filter((b) => b.startsWith('個人信箱'));
const name = (t) => ({ edit: (j) => { j.nodes = [{ name: `說明文字說明文字 ${t}` }]; } });
const raw = (t) => Buffer.from(t).toString('latin1'); // seg() 照位元組寫，中文與看不見的字先拆成 UTF-8 的位元組

test('幾何湊出來的亂碼不算信箱，壓縮、沒壓縮都一樣', () => {
  for (const [mode, head] of [['ATTRIBUTES', 0xa0], ['ATTRIBUTES', 0xa1], ['TRIANGLES', 0xe1], ['INDICES', 0xd1]]) assert.deepStrictEqual(scan(glb([[seg(NOISE, head), { mode }]])), []);
  assert.deepStrictEqual(scan(glb([[seg(NOISE), { key: 'KHR_meshopt_compression' }]])), []);
  for (const noise of [NOISE, NOISE2, mail('a.b', 'SASQ.SASx'), mail('ab', 'SASQ.SASx'), mail('abc', 'd.efg')]) for (const how of [GEO, {}]) assert.deepStrictEqual(scan(glb([[seg(noise), how]])), [], `${noise.length} 個字`);
});
test('同樣的亂碼在別的地方照擋：文字區、沒人引用的段落、別種檔', () => {
  for (const noise of [NOISE, NOISE2]) {
    for (const ok of [[seg('沒事'), {}], [seg('沒事'), GEO]]) {
      assert.strictEqual(hits(glb([ok], name(noise))).length, 1, '文字區');
      assert.strictEqual(hits(glb([ok, [seg(noise), null]])).length, 1, '沒人引用的段落');
    }
    assert.strictEqual(hits(Buffer.concat([Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]), seg(noise)]), 'm.wasm').length, 1, '別種檔');
  }
});
const z = raw('\u200b');
const REALS = {
  原樣: REAL, 大寫: REAL.toUpperCase(), 短的: mail('abc', 'qq.com'), 有點和橫線: mail('a.b-c1', 'mail.example.co.jp'), 單字母網域: mail('someone', 'x.com'),
  旁邊有亂碼: `${NOISE} ${REAL}`, 黏在亂碼後面: `${NOISE}${mail('', 'example.org')}`,
  後面黏字母: `${REAL}Zq7`, 後面黏點小寫大寫: `${REAL}.aBq`, 後面黏單字母再一段: `${REAL}.q.aBq`, 後面黏橫線: `${REAL}-q.aBq`,
  十進位實體: REAL.replace('ne', '&#110;e'), 十六進位實體: REAL.replace('ne', '&#x6e;e'), 具名實體: REAL.replace('e@', 'e&period;abc@').replace('some', 's'), 大括號跳脫: REAL.replace('ne', '\\u{6e}e'), 樣式表跳脫: REAL.replace('ne', '\\006e e'),
  零寬空格: REAL.replace('ne', `${z}ne`), 軟連字號: REAL.replace('ne', `${raw('\u00ad')}ne`), 網域裡的零寬空格: mail('someone', `e.${z}example.org`), 標籤隔開: REAL.replace('ne', '<b>ne'),
};
for (const [what, m] of Object.entries(REALS)) {
  test(`真的信箱在哪裡都擋，幾何裡也是：${what}`, () => {
    assert.ok(hits(glb([[seg(m), {}]])).length, '壓縮的段落');
    assert.ok(hits(glb([[seg(m), GEO]])).length, '沒壓縮的幾何');
    assert.ok(hits(glb([[seg('沒事'), {}], [seg(m), null]])).length, '沒人引用的段落');
    assert.ok(hits(glb([[seg(NOISE), {}]], name(Buffer.from(m, 'latin1').toString('utf8')))).length, '文字區');
  });
}
test('信箱切在兩段幾何中間，切在哪裡都擋', () => {
  for (const m of [REAL, REALS.十進位實體, mail('abc', 'qq.com')]) {
    for (let k = 0; k <= m.length; k++) {
      const [a, b] = [Buffer.from(`${'qwertyuiopas '.repeat(2)}${m.slice(0, k)}`), Buffer.from(`${m.slice(k)} qwertyuiopas`)];
      const all = pad(Buffer.concat([a, b]), 0);
      const two = (j) => { // 兩段都是一個位元組一個數字的索引，長度剛好用完
        j.bufferViews = [{ buffer: 0, byteLength: a.length }, { buffer: 0, byteOffset: a.length, byteLength: all.length - a.length }];
        j.accessors = j.bufferViews.map((v, i) => ({ bufferView: i, componentType: 5121, type: 'SCALAR', count: v.byteLength }));
        j.meshes = [{ primitives: [{ attributes: {}, indices: 0 }, { attributes: {}, indices: 1 }] }];
      };
      const g = glb([[all, null]], { edit: two });
      assert.strictEqual(geometry(g).length, 2);
      assert.strictEqual(hits(g).length, 1, `切在第 ${k} 個字`);
    }
  }
});
const s0 = seg(NOISE);
const ext = (j) => j.bufferViews[0].extensions[KEY];
const more = (...v) => ({ edit: (j) => { j.bufferViews.push(...v); } });
const acc = (x) => ({ edit: (j) => { Object.assign(j.accessors[0], x); } });
const both = { // 壓縮、沒壓縮都要核對的
  檔頭不是模型檔: { magic: 'glTX' }, 檔頭版本不對: { version: 1 }, 文字區的標記不對: { tag: 'JSOM' }, 二進位區的標記不對: { bin2: 'BIM\0' },
  二進位區寫得比較短: { binSize: 8 }, 緩衝區寫得比段落短: { edit: (j) => { j.buffers[0].byteLength = 8; } }, 緩衝區沒寫長度: { edit: (j) => { delete j.buffers[0].byteLength; } }, 資料在別的檔: { edit: (j) => { j.buffers[0].uri = 'a.bin'; } },
  緩衝區寫成字串: more({ buffer: '0', byteOffset: 0, byteLength: 8 }), 別的段落沒寫長度: more({ buffer: 0 }), 別的段落位置寫成字串: more({ buffer: 0, byteOffset: '0', byteLength: 8 }), 和別的段落疊在一起: more({ buffer: 0, byteOffset: 4, byteLength: 8 }),
  位置是負的: more({ buffer: 0, byteOffset: -4, byteLength: 2 }), 位置是小數: more({ buffer: 1, byteOffset: 0.5, byteLength: 2 }),
  沒有人引用: { edit: (j) => { j.accessors = []; } }, 引用的不是網格: { edit: (j) => { j.meshes[0].primitives = []; } }, 圖片直接指到它: { edit: (j) => { j.images = [{ mimeType: 'image/webp', bufferView: 0 }]; } },
  另外被動畫用到: { edit: (j) => { j.accessors.push({ ...j.accessors[0] }); } }, 另外被稀疏資料用到: { edit: (j) => { j.accessors.push({ componentType: 5121, type: 'VEC4', count: 1, sparse: { count: 1, indices: { bufferView: 0, componentType: 5121 }, values: { bufferView: 9 } } }); } },
  不認得的頂點欄位: { edit: (j) => { j.meshes[0].primitives[0].attributes = { _NOTE: 0 }; } }, 型別不是那一種該有的: { edit: (j) => { j.meshes[0].primitives[0].attributes = { NORMAL: 0 }; } }, 索引的型別不對: { edit: (j) => { j.meshes[0].primitives = [{ attributes: {}, indices: 0 }]; } },
  不認得的數字格式: acc({ componentType: 9999 }), 個數寫成字串: { edit: (j) => { j.accessors[0].count += ''; } }, 有一段沒用到: { edit: (j) => { j.accessors[0].count -= 1; } }, 用超過段落: { edit: (j) => { j.accessors[0].count += 1; } }, 間隔不對: { edit: (j) => { j.bufferViews[0].byteStride = 8; } },
};
for (const [what, opt] of Object.entries(both)) {
  test(`幾何段落對不上的照一般內容掃：${what}`, () => {
    assert.strictEqual(hits(glb([[s0, {}]], opt)).length, 1, '壓縮的');
    assert.strictEqual(hits(glb([[s0, GEO]], opt)).length, 1, '沒壓縮的');
  });
}
test('壓縮的段落另外要核對的，和重疊', () => {
  const wrong = {
    開頭的位元組不對: glb([[seg(NOISE, 0x41), {}]]), 開頭的版本不認得: glb([[seg(NOISE, 0xa2), {}]]), 種類不對: glb([[s0, { mode: 'TRIANGLES' }]]), 沒寫種類: glb([[s0, { mode: undefined }]]),
    解開的大小不對: glb([[s0, { count: 255 }]]), 別的擴充: glb([[s0, { key: 'EXT_other' }]]), 在別的緩衝區: glb([[s0, { buffer: 1 }]]), 位置寫成字串: glb([[s0, { byteOffset: '0' }]]),
    兩段沒壓縮的疊在一起: glb([[s0, GEO], [s0, GEO]], { edit: (j) => { j.bufferViews[1].byteOffset = 0; } }),
    沒有變小: glb([[Buffer.concat([s0, Buffer.alloc(4096)]), {}]]), 二進位區比檔案長: glb([[s0, {}], [Buffer.alloc(8), null]], { cut: 4 }),
    兩段壓縮的疊在一起: glb([[s0, {}], [s0, { byteOffset: 0, byteLength: 8 }]]),
    同時掛兩種擴充: glb([[s0, {}]], { edit: (j) => { j.bufferViews[0].extensions.KHR_meshopt_compression = { ...ext(j), byteLength: 0 }; } }),
    沒解開的那一份也在同一塊: glb([[s0, {}]], { edit: (j) => { Object.assign(j.bufferViews[0], { buffer: 0 }); } }),
  };
  for (const [what, g] of Object.entries(wrong)) assert.strictEqual(hits(g).length, 1, what);
});
test('幾何段落只放行信箱這一條；範圍剛好是那幾段', () => {
  const token = `${['gh', 'p_'].join('')}${'a1B2'.repeat(6)}`;
  for (const how of [GEO, {}]) assert.ok(scan(glb([[seg(token), how]])).some((b) => b.startsWith('token')));
  const g = glb([[seg('沒事'), {}], [seg('沒事'), GEO], [seg('沒事'), null]]);
  const at = g.length - 3 * seg('沒事').length;
  assert.deepStrictEqual(geometry(g), [0, 1].map((k) => [at + k * seg('沒事').length, seg('沒事').length]));
  assert.deepStrictEqual(geometry(Buffer.from('glTF 壞掉的檔')), []);
});
test('幾何裡有三十萬個重複的字，也在 20 秒內掃完，後面的信箱照擋', () => {
  const start = Date.now();
  const [ok, bad] = [NOISE, REAL].map((t) => hits(glb([[seg(`${'a'.repeat(300000)} ${t}`), GEO]])));
  assert.deepStrictEqual([ok.length, bad.length], [0, 1]);
  assert.ok(Date.now() - start < 20000, `掃了 ${Date.now() - start} 毫秒`);
});
test('幾何裡一直重複很短的假信箱，3 MB 也在 20 秒內掃完', () => {
  const start = Date.now();
  const noise = Buffer.from(`${mail('0', 'a.bc')}\x01`.repeat(3 * 131072), 'latin1');
  assert.deepStrictEqual(hits(glb([[noise, GEO]])), []);
  assert.ok(Date.now() - start < 20000, `掃了 ${Date.now() - start} 毫秒`);
});
