// 素材的授權登記。素材＝圖、聲音、模型、字型、影片、地形資料；用「檔案內容的 SHA-256」認，改名、搬家都認得，內容變了就要重新登記。
// 登記檔叫 licenses.json，放在自己負責的資料夾，哪裡都可以（docs/ 除外），掃描時全部收齊。模型管線產生的 out/licenses.json 也讀。
// 登記：node tools/check/licenses.js add <登記檔> <素材檔> --by 作者 --license 授權 --from 來源 [--url 授權連結] [--changed 改過什麼]
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const NEED = ['file', 'by', 'license', 'from'];
const UNCLEAR = /^\s*$|待查|待確認|不明|不清|查不到|未知|沒寫|推估|推定|未授權|\?|？|\bunknown\b|\bunclear\b|\bn\/?a\b|\btbd\b|\bnone\b|all rights reserved/i;
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function* find(dir, name, root = dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'dist', 'out'].includes(e.name) || (dir === root && e.name === 'docs')) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) yield* find(f, name, root);
    else if (e.name === name && e.isFile()) yield f;
  }
}
// 一筆登記哪裡不對；沒問題回傳空字串
function flaw(e) {
  if (!e || typeof e !== 'object') return '不是一筆登記';
  const miss = NEED.filter((k) => typeof e[k] !== 'string' || !e[k].trim());
  if (miss.length) return `少了 ${miss.join('、')}`;
  if (UNCLEAR.test(e.license)) return '授權寫得不清楚';
  if (/\bCC[ -]?BY/i.test(e.license) && !/^https:\/\//.test(e.url || '')) return 'CC BY 類的要附授權連結 url';
  return '';
}
// 其他來源的登記（例如模型的 meta.json）格式定了以後，在 SOURCES 加一個函式：(root) => [[內容雜湊, 登記], …]
const SOURCES = [
  function* (root) {
    const made = path.join(root, 'out', 'licenses.json'); // 模型產物的登記，每次建模重新產生，不進 repo
    for (const f of [...find(root, 'licenses.json'), ...(fs.existsSync(made) ? [made] : [])]) for (const pair of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')).files || {})) yield pair;
  },
];
function register(root) {
  const all = new Map();
  for (const s of SOURCES) for (const [k, e] of s(root)) if (!all.has(k) || flaw(all.get(k))) all.set(k, e);
  return all;
}
module.exports = { register, flaw, sha, SOURCES };

if (require.main === module) {
  const [cmd, book, file, ...rest] = process.argv.slice(2);
  const opt = {};
  for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
  if (cmd !== 'add' || path.basename(book || '') !== 'licenses.json' || !file) { console.error('用法見檔頭；登記檔要叫 licenses.json'); process.exit(1); }
  const e = { file: path.basename(file), ...opt };
  const bad = flaw(e);
  if (bad) { console.error(`沒有登記：${bad}`); process.exit(1); }
  const j = fs.existsSync(book) ? JSON.parse(fs.readFileSync(book, 'utf8')) : { files: {} };
  j.files[sha(fs.readFileSync(file))] = e;
  fs.writeFileSync(book, `${JSON.stringify(j, null, 1)}\n`);
  console.log(`登記好了：${e.file}`);
}
