// 只看一份：戰役、兵器、武器、場景、語言檔都可以。還沒做的能力、還沒有的檔只提醒；加 --full 就和合併前一樣擋。
// 用法：node tools/check/draft.js packs/…/campaigns/….json [--full] [--all]　（--all 連「只列出」的也印）
'use strict';
const { json } = require('./lib.js');
const { open, checkOne, kindOf, capsOf } = require('./format/pack.js');
const { lines, blocks } = require('../../engine/schema/report.js');

function draft(root, file, { full = false, all = false } = {}) {
  if (!kindOf(file)) throw new Error(`不認得這個位置：${file}。放對資料夾才知道是哪一種檔，位置見 docs/howto/check/format.md`);
  const w = open(root);
  const { report } = checkOne(w, file);
  // 用到還沒做的能力：一項一行，連它指到的兵器、武器、場景一起看
  const { caps } = json(root, 'docs/caps.json');
  const todo = new Map();
  for (const x of capsOf(w, file, caps)) todo.set(x.id, [...(todo.get(x.id) ?? []), `${x.field}（${x.file === file ? '這一份' : x.file}）`]);
  const mark = full ? '✗' : '△';
  const need = [...todo].sort().map(([id, at]) => `${mark} ${id} ${caps[id].name}：還沒做，由 ${caps[id].by} 完成。用在 ${[...new Set(at)].join('、')}`);
  const list = report.list.filter((x) => all || x.level !== 'info');
  const stop = blocks(report.list, { draft: !full }).length + (full ? need.length : 0);
  const n = (l) => report.count(l);
  return { ok: !stop, todo: [...todo.keys()].sort(), report, text: [...lines(list, file, { draft: !full }), ...need, `${stop ? '沒過' : '通過'}：會擋 ${stop}、提醒 ${n('warn') + (full ? 0 : n('full') + need.length)}、只列出 ${n('info')}`].join('\n') };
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
