// 把內容包裡舊版的檔改寫成現在這一版。引擎讀到舊檔本來就會在記憶體裡升，這一支是讓檔案自己跟上。
// 用法：node tools/check/format/migrate.js [檔 …]　不寫檔名＝全部；只印會改哪些，加 --write 才寫
'use strict';
const fs = require('fs');
const path = require('path');
const { open, kindOf } = require('./pack.js');
const { upgrade } = require('../../../engine/schema/migrate.js');

function migrate(root, files, { write = false, ...opts } = {}) {
  const w = open(root);
  const out = [];
  for (const f of files?.length ? files : w.files) {
    const k = kindOf(f);
    if (!k || k.format === 'lang') continue;
    const j = w.read(f);
    if (j === undefined) throw new Error(`讀不懂 ${f}`);
    const r = upgrade(k.format, j, opts);
    if (r.file === j) continue;
    out.push(`${f}：第 ${r.from} 版 → 第 ${r.to} 版`);
    if (write) fs.writeFileSync(path.join(root, f), `${JSON.stringify(r.file, null, 1)}\n`);
  }
  return out;
}
module.exports = { migrate };
if (require.main === module) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const l = migrate(process.cwd(), args.filter((a) => !a.startsWith('--')), { write });
  console.log(l.length ? `${l.join('\n')}\n${write ? '改好了。再跑一次 npm run check:content' : '只是列出來，加 --write 才會改檔'}` : '每一份都是現在的版本');
}
