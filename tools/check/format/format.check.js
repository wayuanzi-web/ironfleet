// 內容包每一個檔的格式檢查：npm run check:content 會跑。只看一份用 node tools/check/draft.js <檔>。
'use strict';
const { open, checkOne, kindOf } = require('./pack.js');
const { lines } = require('../../../engine/schema/report.js');

function check(root) {
  const bad = [];
  const notes = [];
  const w = open(root);
  const files = w.files.filter(kindOf);
  const used = new Set();
  // 語言檔最後看：先知道哪些代號有人用
  const done = new Map(files.filter((f) => kindOf(f).format !== 'lang').map((f) => [f, checkOne(w, f)]));
  for (const r of done.values()) for (const id of r.texts.keys()) used.add(id);
  for (const f of files) if (!done.has(f)) done.set(f, checkOne(w, f, used));
  for (const [f, r] of done) {
    const draft = !r.firm;
    for (const x of r.report.list) (x.level === 'bad' || (x.level === 'full' && !draft) ? bad : notes).push(...lines([x], f, { draft }));
  }
  return { bad, notes: short(notes) };
}
/** 只列出的太多會蓋掉要看的：每個檔最多印 12 行 */
function short(notes) {
  const by = new Map();
  for (const n of notes) { const f = n.split(' ')[1]; by.set(f, [...(by.get(f) ?? []), n]); }
  return [...by].flatMap(([f, l]) => (l.length > 12 ? [...l.slice(0, 12), `・ ${f} 還有 ${l.length - 12} 行，看全部：node tools/check/draft.js ${f}`] : l));
}
module.exports = { check };
