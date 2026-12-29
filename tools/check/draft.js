// 只看一份：戰役、兵器、武器、場景、語言檔都可以。還沒做的能力、還沒有的檔只提醒；加 --full 就和合併前一樣擋。
// 用法：node tools/check/draft.js packs/…/campaigns/….json [--full] [--all]　（--all 連「只列出」的也印）
'use strict';
const { open, checkOne, kindOf } = require('./format/pack.js');
const { lines, blocks } = require('../../engine/schema/report.js');

function draft(root, file, { full = false, all = false } = {}) {
  if (!kindOf(file)) throw new Error(`不認得這個位置：${file}。放對資料夾才知道是哪一種檔，位置見 docs/howto/check/format.md`);
  const { report } = checkOne(open(root), file);
  const list = report.list.filter((x) => all || x.level !== 'info');
  const stop = blocks(report.list, { draft: !full }).length;
  const n = (l) => report.count(l);
  return { ok: !stop, text: [...lines(list, file, { draft: !full }), `${stop ? '沒過' : '通過'}：會擋 ${stop}、提醒 ${n('warn') + (full ? 0 : n('full'))}、只列出 ${n('info')}`].join('\n') };
}
module.exports = { draft };
if (require.main === module) {
  const args = process.argv.slice(2);
  const files = args.filter((a) => !a.startsWith('--')).map((f) => f.replace(/^\.\//, ''));
  if (!files.length) { console.error('用法：node tools/check/draft.js <檔> [--full] [--all]'); process.exit(1); }
  let ok = true;
  for (const f of files) { const r = draft(process.cwd(), f, { full: args.includes('--full'), all: args.includes('--all') }); console.log(r.text); ok &&= r.ok; }
  process.exit(ok ? 0 : 1);
}
