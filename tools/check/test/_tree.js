// 測試共用：在暫存資料夾擺一棵假的 repo，跑完就刪。內容可以是字串、Buffer 或物件（寫成 JSON）
'use strict';
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

function tree(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-'));
  try {
    for (const [f, v] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v));
    }
    return fn(dir);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const hit = (r, ...words) => { for (const w of words) assert.ok(r.bad.some((s) => s.includes(w)), `沒抓到「${w}」：${JSON.stringify(r)}`); };
const clean = (r) => assert.deepStrictEqual(r.bad, []);
module.exports = { tree, hit, clean };
