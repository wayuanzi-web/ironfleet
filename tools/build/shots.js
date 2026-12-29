// 把 out/ 的截圖放進 shots 分支的 <名字>/，讓對話線看得到（流程產物它們下載不到）。不在公開網站上。
// 用法 node tools/build/shots.js full　看圖：git fetch --depth 1 origin shots && git archive FETCH_HEAD full | tar x -C <暫存資料夾>
'use strict';
const fs = require('fs');
const path = require('path');
const { pushTo } = require('./push.js');

function shots(name, { root = process.cwd(), src = 'out', ...opt } = {}) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) throw new Error('名字只能用小寫英文、數字、橫線');
  const from = path.resolve(root, src);
  const files = fs.existsSync(from) ? fs.readdirSync(from).filter((f) => /\.(jpg|png|webp)$/.test(f)) : [];
  if (!files.length) return null;
  return pushTo('shots', `截圖：${name}`, (dir) => {
    fs.mkdirSync(path.join(dir, name), { recursive: true });
    for (const f of files) fs.copyFileSync(path.join(from, f), path.join(dir, name, f));
  }, { repo: root, create: true, ...opt });
}
module.exports = { shots };

if (require.main === module) {
  const r = shots(process.argv[2] || '');
  console.log(r ? `截圖放好了：shots 分支 ${r.sha}` : '沒有截圖可放');
}
