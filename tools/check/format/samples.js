// 故意寫錯的樣本：packs/_fake/bad/*.json。一筆＝把 packs/_fake 裡一份寫對的檔改壞一格，看抓不抓得到、說不說得出是哪一格。
// { name, of: 檔（packs/_fake 底下，不寫 .json；common/ 開頭的是共用包）, patch: 補丁, path, say, level?, row? }
//   path　訊息指到的那一格　say　訊息裡要有的字　level　full＝只有完整檢查才擋；沒寫是一定擋　row　規定 31 的哪一列
//   as　放到別的包（_fake 有些規矩放行）
//   of 寫 seats/ 開頭的是座位檔，拿整套按鍵資料用 engine/padkit/check.js 查；path 是訊息開頭的「座位檔 座位/預設：」
//   also　旁邊的檔也要改：{ 檔: 補丁 }；補丁寫 null＝當作沒有那個檔
'use strict';
const fs = require('fs');
const path = require('path');
const { json } = require('../lib.js');
const { open, checkOne } = require('./pack.js');
const { applyOne } = require('../../../engine/schema/patch.js');
const { checkPad } = require('../../../engine/padkit/check.js');
const DIR = 'packs/_fake/bad';
const isSeat = (of) => of.startsWith('seats/');
const fileOf = (of) => (isSeat(of) ? `${of}.json` : of.startsWith('common/') ? `packs/${of}.json` : `packs/_fake/${of}.json`);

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
/** 整套按鍵資料：動作、格子、鍵名、座位、版面。over＝改過的座位檔。座位包自己的 package.json 不是座位檔，其他的 .json 都當座位檔查 */
function pad(root, over = {}) {
  const dir = (d) => fs.readdirSync(path.join(root, d)).sort();
  const seats = {};
  for (const d of dir('seats')) for (const f of dir(`seats/${d}`)) if (f.endsWith('.json') && f !== 'package.json') seats[`${d}/${f.slice(0, -5)}`] = over[`seats/${d}/${f}`] ?? json(root, `seats/${d}/${f}`);
  const { cells, deckMaySwap } = json(root, 'engine/schema/pad/cells.json');
  const { labels, subs } = json(root, 'engine/schema/pad/labels.json');
  return {
    actions: json(root, 'engine/schema/pad/actions.json').actions, cells, deckMaySwap, labels, subs, vocab: json(root, 'engine/schema/pad/vocab.json').vocab, seats,
    layouts: Object.fromEntries(dir('engine/padkit/layouts').map((f) => [f.slice(0, -5), json(root, `engine/padkit/layouts/${f}`)])),
    type: json(root, 'engine/padkit/type.json'), lang: json(root, 'packs/common/lang/zh-TW/seats.json'),
  };
}
/** 跑一筆。回傳 { ok, list }；list 是這份檔全部的訊息 */
function run(root, s) {
  const file = s.as ? `packs/${s.as}.json` : fileOf(s.of);
  const over = { [file]: broken(root, s.of, s.patch) };
  if (isSeat(s.of)) {
    const { bad } = checkPad(pad(root, over));
    return { ok: bad.some((x) => x.startsWith(s.path) && x.includes(s.say)), list: bad };
  }
  for (const [of, patch] of Object.entries(s.also ?? {})) over[fileOf(of)] = broken(root, of, patch);
  const { report } = checkOne(open(root, { over }), file);
  const list = report.list.filter((x) => x.level === (s.level ?? 'bad'));
  return { ok: list.some((x) => x.path === s.path && x.say.includes(s.say)), list };
}
module.exports = { load, run, fileOf, pad };
