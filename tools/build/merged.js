// 合併請求要檢查「併進最新主線之後的樣子」：各自是綠的，合起來可能是紅的。不是合併請求就什麼都不做。
// 併出來的那一筆只在流程的機器上，不推。第一個上層是最新主線、第二個是分支，check/lib.js 的 changes() 靠這個認出這次改了什麼。
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');
const { BOT } = require('./push.js');

function merge(root, head) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main');
  const main = git('rev-parse', 'origin/main');
  git('checkout', '-q', '--detach', main);
  try { git(...BOT, 'merge', '-q', '--no-ff', '--no-edit', head); } catch (e) {
    const files = git('diff', '--name-only', '--diff-filter=U');
    if (files) git('merge', '--abort');
    throw new Error(files ? `和最新主線（${main.slice(0, 7)}）合不起來，先把主線併進分支、解掉衝突：\n${files}` : String(e.stderr || e.message));
  }
  return main;
}
module.exports = { merge };

if (require.main === module) {
  const ev = process.env.GITHUB_EVENT_PATH ? JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : {};
  if (!ev.pull_request) console.log('不是合併請求，照現在這一筆檢查');
  else {
    try { console.log(`檢查的是併進最新主線 ${merge(process.cwd(), ev.pull_request.head.sha).slice(0, 7)} 之後的樣子`); } catch (e) { console.error(e.message); process.exit(1); }
  }
}
