// 比對經典版的模型與資料從固定版本以後有沒有變。只讀：抓到暫存資料夾，推送網址先改成 DISABLED。
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { repo, sha } = require('./classic.json');

function summarize(head, files) {
  if (head === sha) return { result: 'success', note: '和固定版本相同' };
  const data = files.filter((f) => /^(assets|tools|sub)\/|\.(glb|json)$/.test(f));
  return data.length
    ? { result: 'changed', note: `模型與資料變了 ${data.length} 個檔，另有 ${files.length - data.length} 個別的檔；排固定工作 M` }
    : { result: 'success', note: `主線有新提交，模型與資料沒變（別的檔 ${files.length} 個）` };
}
module.exports = { summarize, sha };

if (require.main === module) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'classic-'));
  try {
    const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
    git('clone', '-q', '--filter=blob:none', '--no-checkout', '--branch', 'main', repo, '.');
    git('remote', 'set-url', '--push', 'origin', 'DISABLED');
    const head = git('rev-parse', 'HEAD');
    const r = summarize(head, head === sha ? [] : git('diff', '--name-only', sha, head).split('\n').filter(Boolean));
    console.log(`${head.slice(0, 7)}：${r.note}`);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `result=${r.result}\nversion=${head.slice(0, 7)}\nnote=${r.note}\n`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
