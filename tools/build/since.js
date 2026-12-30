// 主線這一次要從哪一筆比起：上一次整個跑綠的那一筆，不是前一筆提交。
// 連續合併時中間的提交會略過不跑（check.yml 的 concurrency），只比前一筆的話，中間那幾筆動到的模型與內容就沒有人查、也不會公開。
// 用法 node tools/build/since.js <這一筆>，結果寫進 GITHUB_OUTPUT 的 sha；找不到就留空，changes.js 會當作全部都動到（寧可多跑）。
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');

// greens：跑綠的提交，新的在前面。同一筆重跑時不能和自己比，不然什麼都沒動到
function since(root, head, greens) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const full = git('rev-parse', '--verify', `${head}^{commit}`);
  return greens.find((sha) => {
    if (sha === full) return false;
    try { git('merge-base', '--is-ancestor', sha, full); return true; } catch { return false; }
  }) || '';
}
module.exports = { since };

if (require.main === module) {
  let greens = [];
  try {
    const url = `repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/check.yml/runs?branch=main&event=push&status=success&per_page=50`;
    greens = JSON.parse(execFileSync('gh', ['api', url], { encoding: 'utf8', maxBuffer: 1 << 28 })).workflow_runs.map((r) => r.head_sha);
  } catch (e) { console.log(`查不到上一次綠的是哪一筆，全部都跑：${String(e.stderr || e.message).slice(0, 300)}`); }
  const sha = since(process.cwd(), process.argv[2], greens);
  console.log(sha ? `從上一次跑綠的 ${sha.slice(0, 7)} 比起` : '沒有可以比的，當作全部都動到');
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `sha=${sha}\n`);
}
