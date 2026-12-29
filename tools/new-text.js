// 補語言檔：戰役檔（或兵器表）用到、語言檔還沒有的句子，一句一句先放「（待填）」；另一種語言照 zh-TW 開一份。
// 用法：node tools/new-text.js packs/pacific/campaigns/example-1944.json　　　補 packs/pacific/lang/zh-TW/example-1944.json
//       node tools/new-text.js packs/pacific/lang/zh-TW/example-1944.json --lang en　開英文那一份（已經有的句子不動，zh-TW 沒有的列出來）
'use strict';
const fs = require('fs');
const path = require('path');
const { options, main } = require('./new-lib.js');
const TODO = '（待填）';

const json = (root, f) => (fs.existsSync(path.join(root, f)) ? JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')) : {});
const put = (root, f, o) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), `${JSON.stringify(o, null, 1)}\n`); };
/** 一份檔缺哪些句子：代號 → 用在哪一格 */
function missing(root, file) {
  const { open, checkOne } = require('./check/format/pack.js');
  const { report } = checkOne(open(root), file);
  const broken = report.list.filter((x) => x.level === 'bad');
  if (broken.length) throw new Error(`${file} 還有 ${broken.length} 個錯，先改好：node tools/check/draft.js ${file}`);
  const out = new Map();
  for (const x of report.list) {
    const id = /^語言檔沒有(?:這顆星的說明：)?\s?([a-z0-9][^\s，]*)/.exec(x.say)?.[1] ?? /另寫 (\S+)$/.exec(x.say)?.[1];
    if (id) out.set(id, x.path);
  }
  return out;
}
/** 補一份戰役（或兵器）的 zh-TW。回傳 { file, added } */
function fill(root, file) {
  const { kindOf } = require('./check/format/pack.js');
  const k = kindOf(file);
  if (!k || k.format === 'lang') throw new Error(`${file} 不是戰役檔或兵器表`);
  const to = k.format === 'campaign' ? `packs/${k.pack}/lang/zh-TW/${json(root, file).text}.json` : ['unit', 'weapon'].includes(k.format) ? `${path.posix.dirname(file)}/text.zh-TW.json` : `packs/${k.pack}/lang/zh-TW/pack.json`;
  const now = json(root, to);
  const need = [...missing(root, file)].filter(([id]) => now[id] === undefined);
  if (need.length) put(root, to, { ...now, ...Object.fromEntries(need.map(([id, at]) => [id, `${TODO}${at}`])) });
  return { file: to, added: need.map(([id]) => id) };
}
/** 照 zh-TW 開另一種語言：順序一樣，已經有的不動 */
function translate(root, file, lang) {
  if (!/\/zh-TW\/|text\.zh-TW\./.test(file)) throw new Error('要從 zh-TW 那一份開');
  if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(lang) || lang === 'zh-TW') throw new Error('--lang 寫語言代號，例如 en、ja');
  const to = file.replace('/zh-TW/', `/${lang}/`).replace('text.zh-TW.', `text.${lang}.`);
  const [base, now] = [json(root, file), json(root, to)];
  put(root, to, { ...Object.fromEntries(Object.entries(base).map(([id, s]) => [id, now[id] ?? `${TODO}${s}`])), ...now });
  return { file: to, added: Object.keys(base).filter((id) => now[id] === undefined), extra: Object.keys(now).filter((id) => base[id] === undefined) };
}
module.exports = { fill, translate, missing };

if (require.main === module) {
  main((argv) => {
    const o = options(argv, { lang: '' });
    const [file] = o._.map((f) => f.replace(/^\.\//, ''));
    if (!file) throw new Error('用法：node tools/new-text.js <戰役檔、兵器表或 zh-TW 語言檔> [--lang en]');
    const r = o.lang ? translate(process.cwd(), file, o.lang) : fill(process.cwd(), file);
    console.log(r.added.length ? `${r.file} 多了 ${r.added.length} 句待填：\n${r.added.join('\n')}` : `${r.file} 沒有缺的`);
    if (r.extra?.length) console.log(`zh-TW 沒有的（檢查會擋，刪掉或補回 zh-TW）：${r.extra.join('、')}`);
  });
}
