// 故意寫錯的樣本：packs/_fake/bad/*.json。一筆＝把 packs/_fake 裡一份寫對的檔改壞一格，看抓不抓得到、說不說得出是哪一格。
// { name, of: 檔（packs/_fake 底下，不寫 .json；common/ 開頭的是共用包）, patch: 補丁, path, say, level?, row? }
//   path　訊息指到的那一格　say　訊息裡要有的字　level　full＝只有完整檢查才擋；沒寫是一定擋　row　規定 31 的哪一列
//   as　放到別的包（_fake 有些規矩放行）
//   also　旁邊的檔也要改：{ 檔: 補丁 }；補丁寫 null＝當作沒有那個檔
'use strict';
const fs = require('fs');
const path = require('path');
const { json } = require('../lib.js');
const { open, checkOne } = require('./pack.js');
const { applyOne } = require('../../../engine/schema/patch.js');
const DIR = 'packs/_fake/bad';
const fileOf = (of) => (of.startsWith('common/') ? `packs/${of}.json` : `packs/_fake/${of}.json`);

/** 全部樣本：[{ file, name, … }] */
const load = (root) => fs.readdirSync(path.join(root, DIR)).filter((f) => f.endsWith('.json')).flatMap((f) => json(root, `${DIR}/${f}`).samples.map((s) => ({ file: f, ...s })));
function broken(root, of, patch) {
  if (patch === null) return null;
  const j = json(root, fileOf(of));
  for (const x of patch) {
    // 語言檔的代號有點，不能當路徑走
    if (of.includes('lang/')) { const k = x.set ?? x.remove; if ('to' in x) j[k] = x.to; else delete j[k]; continue; }
    const why = applyOne(j, x);
    if (why) throw new Error(`樣本改不動 ${of}：${why}`);
  }
  return j;
}
/** 跑一筆。回傳 { ok, list }；list 是這份檔全部的訊息 */
function run(root, s) {
  const file = s.as ? `packs/${s.as}.json` : fileOf(s.of);
  const over = { [file]: broken(root, s.of, s.patch) };
  for (const [of, patch] of Object.entries(s.also ?? {})) over[fileOf(of)] = broken(root, of, patch);
  const { report } = checkOne(open(root, { over }), file);
  const list = report.list.filter((x) => x.level === (s.level ?? 'bad'));
  return { ok: list.some((x) => x.path === s.path && x.say.includes(s.say)), list };
}
module.exports = { load, run, fileOf };
