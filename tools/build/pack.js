// 打包到 dist/。用法 node tools/build/pack.js [--full] [--out 資料夾]
// 沒有 --full 時看有沒有公開前掃描：package.json 還沒有 check:publish，就只產生一行「發佈測試」加版本字；
// 0-9 加上 check:publish 之後，同一個指令自動改成打包真正的內容，流程檔不用改。
'use strict';
const fs = require('fs');
const path = require('path');
const version = require('./version.js');

const TOP = ['engine', 'modes', 'seats', 'packs'];
const SKIP = (rel) => /(^|\/)(_fake|test|node_modules)(\/|$)|\.test\.m?js$|\.md$|\.d\.ts$|(^|\/)VERSION$|(^|\/)\.[^/]+$/.test(rel);
const canPublish = (root) => Boolean(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts?.['check:publish']);
const probe = (v) => `<!doctype html><meta charset="utf-8">發佈測試 ${v}\n`;
const isProbe = (s) => /^<!doctype html><meta charset="utf-8">發佈測試 [\d :-]+ [0-9a-f]{7}\n$/.test(s);

function pack({ root = process.cwd(), out = 'dist', full = canPublish(root), v = version('HEAD', root).text } = {}) {
  const dst = path.resolve(root, out);
  if (dst === path.resolve(root) || !dst.startsWith(path.resolve(root) + path.sep)) throw new Error('輸出資料夾要在 repo 底下');
  if (['.git', 'docs', 'hub', 'tools', 'test', '.github', '.claude', ...TOP].includes(path.relative(path.resolve(root), dst).split(path.sep)[0])) throw new Error('輸出資料夾不可以是來源資料夾');
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(dst, { recursive: true });
  if (!full) {
    fs.writeFileSync(path.join(dst, 'index.html'), probe(v));
    return { full, v, dst };
  }
  const copy = (from, to) => fs.cpSync(path.join(root, from), to, { recursive: true, filter: (s) => !SKIP(path.relative(root, s)) });
  copy('hub', dst);
  for (const d of TOP) if (fs.existsSync(path.join(root, d))) copy(d, path.join(dst, d));
  const index = path.join(dst, 'index.html');
  const html = fs.readFileSync(index, 'utf8');
  if (!html.includes('{{VERSION}}')) throw new Error('hub/index.html 少了 {{VERSION}}');
  fs.writeFileSync(index, html.replaceAll('{{VERSION}}', v));
  return { full, v, dst };
}
module.exports = { pack, canPublish, isProbe };

if (require.main === module) {
  const a = process.argv.slice(2);
  const i = a.indexOf('--out');
  const r = pack({ out: i < 0 ? 'dist' : a[i + 1], ...(a.includes('--full') && { full: true }) });
  console.log(`打包好了：${r.full ? '完整內容' : '只有一行發佈測試（還沒有 check:publish）'}，版本 ${r.v}`);
}
