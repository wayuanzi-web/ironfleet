// 把 dist/ 加進 gh-pages 的 preview/<名字>/。用法 node tools/build/publish.js main
// 推上 gh-pages 就等於公開。還沒有 check:publish 以前，只放行一行「發佈測試」；有了以後，這裡一定先跑它。
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { canPublish, isProbe } = require('./pack.js');
const { pushTo } = require('./push.js');

function guard(root, src) {
  if (canPublish(root)) {
    execFileSync('npm', ['run', 'check:publish', '--', src], { cwd: root, stdio: 'inherit' });
    return;
  }
  const files = fs.readdirSync(src, { recursive: true });
  if (files.length !== 1 || files[0] !== 'index.html' || !isProbe(fs.readFileSync(path.join(src, 'index.html'), 'utf8'))) {
    throw new Error('還沒有 check:publish，只准推一行「發佈測試」');
  }
}
function publish(name, { root = process.cwd(), src = 'dist' } = {}) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) throw new Error('試玩頁的名字只能用小寫英文、數字、橫線');
  const from = path.resolve(root, src);
  guard(root, from);
  return pushTo('gh-pages', `發佈 preview/${name}`, (dir) => {
    fs.cpSync(from, path.join(dir, 'preview', name), { recursive: true });
    fs.writeFileSync(path.join(dir, '.nojekyll'), '');
  }, { repo: root });
}
module.exports = { publish, guard };

if (require.main === module) {
  const r = publish(process.argv[2] || '');
  console.log(`gh-pages ${r.changed ? '更新了' : '沒有變'}：${r.sha}（第 ${r.tries} 次推成）`);
}
