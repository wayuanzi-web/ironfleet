'use strict';
// repo 裡真的場景：和來源重做的相同、六項比對、授權；接點凍結的另外和主線比。這裡讀得到完整的歷史，內容檢查那個工作讀不到主線
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { audit } = require('../lib/audit.js');
const B = require('../lib/build.js');

const root = path.resolve(__dirname, '../../../..');
for (const s of B.list(root)) test(`場景 ${s.id}`, () => assert.deepStrictEqual(audit(root, { ids: [s.id] }).bad, []));
