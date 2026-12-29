// 發佈正式版首頁：把打包好的內容放到 gh-pages 的根目錄。只有正式發佈的工作（固定工作 P）用，沒有任何流程會自動跑它。
// 用法：node tools/build/release.js        只檢查、只列出會放上去什麼，不推
//       node tools/build/release.js --go   檢查全過才真的推
// 順序：①發佈的合併請求把兵器加進 tools/check/public.json，合併 ②在主線那一筆手動跑 check-full，等它綠 ③跑這支
// 只加不刪、不強制推；preview/、assets/ 不碰。要退回：把 public.json 那一筆還原，再發一次。
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { json } = require('../check/lib.js');
const { pack } = require('./pack.js');
const { guard } = require('./publish.js');
const { pushTo } = require('./push.js');
const version = require('./version.js');

const KEEP = ['preview', 'assets']; // 別的流程管的，正式版不准蓋到
// 可不可以發：回傳還差什麼，空的才可以
function ready(root, { status, open = json(root, 'tools/check/public.json').released } = {}) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  const bad = [];
  if (!open.length) bad.push('tools/check/public.json 是空的，還沒有任何兵器過完成門檢表');
  if (git('status', '--porcelain')) bad.push('有還沒提交的改動');
  if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) bad.push('不是最新主線那一筆');
  const now = version('HEAD', root).text;
  for (const [k, name] of [['main', '主線檢查'], ['full', '每日全套檢查']]) {
    const r = status[k];
    if (!r || r.result !== 'success') bad.push(`${name}不是綠的`);
    else if (r.version !== now) bad.push(`${name}看的是別筆（${r.version}），先在這一筆（${now}）跑一次`);
  }
  return bad;
}
function release(root, { go = false, status, open, scan = guard } = {}) {
  const bad = ready(root, { status, open });
  if (bad.length) throw new Error(`不能發佈：\n${bad.join('\n')}`);
  const { dst, v } = pack({ root, full: true });
  const files = fs.readdirSync(dst, { recursive: true }).filter((f) => fs.statSync(path.join(dst, f)).isFile());
  const wrong = files.filter((f) => KEEP.includes(f.split(path.sep)[0]) || f.split(path.sep).includes('_fake'));
  if (wrong.length) throw new Error(`正式版不可以有：${wrong.slice(0, 5).join('、')}`);
  scan(root, dst);
  if (!go) return { v, files, pushed: null };
  return { v, files, pushed: pushTo('gh-pages', `發佈正式版 ${v}`, (dir) => { fs.cpSync(dst, dir, { recursive: true }); fs.writeFileSync(path.join(dir, '.nojekyll'), ''); }, { repo: root }) };
}
module.exports = { release, ready };

if (require.main === module) {
  const root = process.cwd();
  try {
    for (const b of ['main', 'status']) execFileSync('git', ['fetch', '-q', 'origin', `+refs/heads/${b}:refs/remotes/origin/${b}`], { cwd: root });
    const status = JSON.parse(execFileSync('git', ['show', 'origin/status:status.json'], { cwd: root, encoding: 'utf8' }));
    const r = release(root, { go: process.argv.includes('--go'), status });
    console.log(r.pushed ? `正式版 ${r.v} 推上去了：${r.pushed.sha}` : `都過了，會放 ${r.files.length} 個檔（${r.v}）。現在只是看看，沒有推；真的要發加 --go`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
