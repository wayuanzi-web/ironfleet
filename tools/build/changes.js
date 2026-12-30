// 這次動到哪幾類檔，決定前置工作要不要跑。用法 node tools/build/changes.js <起點> <終點>，結果寫進 GITHUB_OUTPUT。
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');
const KINDS = {
  // engine/ship/flood/：沉沒驗收用的物理（tools/models/lib/sinkcheck.mjs）
  models: /^(tools\/(models|check\/models)\/|engine\/ship\/flood\/|packs\/[^/]+\/(models|liveries|materials|terrain|units|campaigns)\/|package(-lock)?\.json$|\.github\/workflows\/check\.yml$)/,
  content: /^(packs\/|engine\/schema\/|\.github\/workflows\/check\.yml$)/,
};
const kinds = (files) => Object.fromEntries(Object.entries(KINDS).map(([k, re]) => [k, files.some((f) => re.test(f))]));
module.exports = { kinds };

if (require.main === module) {
  const [from, to] = process.argv.slice(2);
  // 沒有起點可比（新分支、手動觸發）就當作全部都動到
  const files = !from || /^0+$/.test(from) ? null
    : execFileSync('git', ['diff', '--name-only', '-z', '--no-renames', `${from}...${to}`], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean);
  const r = files ? kinds(files) : { models: true, content: true };
  const out = Object.entries(r).map(([k, v]) => `${k}=${v}`).join('\n');
  console.log(out);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${out}\n`);
}
