// npm run check 裡「程式與名單」那一段：字表、依賴方向、鎖住名單、引擎能力、把關的標準。
// 要多查一項：寫一個匯出 check(root) → { bad, notes } 的檔，加進 LIST，再附一個故意寫錯的樣本。
'use strict';
const LIST = { 字表: './words.js', 依賴方向: './deps.js', 鎖住與公開名單: './locked.js', 引擎能力: './caps.js', 把關的標準: './standards.js' };

function finish(what, { bad, notes }) {
  if (notes.length) console.log(`${what}，只列出不擋：\n${notes.join('\n')}`);
  if (bad.length) { console.error(`${what}沒過（${bad.length} 項）：\n${bad.join('\n')}`); process.exit(1); }
  console.log(`${what}通過`);
}
function all(root) {
  const bad = [];
  const notes = [];
  for (const [name, file] of Object.entries(LIST)) {
    try { const r = require(file).check(root); bad.push(...r.bad); notes.push(...r.notes); } catch (e) { bad.push(`${name}檢查自己壞了：${e.message}`); } // 檢查當掉不可以算通過
  }
  return { bad, notes };
}
module.exports = { all, finish };
if (require.main === module) finish(Object.keys(LIST).join('、'), all(process.cwd()));
