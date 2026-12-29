// 素材的授權登記。素材＝圖、聲音、模型、字型、影片、地形資料；用「檔案內容的 SHA-256」認，改名、搬家都認得，內容變了就要重新登記。
// 登記檔叫 licenses.json，放在自己負責的資料夾，哪裡都可以（docs/ 除外），掃描時全部收齊。模型管線產生的 out/licenses.json 也讀。
// 登記：node tools/check/licenses.js add <登記檔> <素材檔> --by 作者 --license 授權 --from 來源 [--url 授權連結] [--changed 改過什麼]
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const NEED = ['file', 'by', 'license', 'from'];
const UNCLEAR = /^\s*$|待查|待確認|不明|不清|查不到|未知|沒寫|未標|推估|推定|未授權|無授權|沒有授權|版權所有|保留(?:所有|一切)權利|\?|？|\bunknown\b|\bunclear\b|\b(?:un|not )specified\b|\bn[/.]?a\b|\btb[cd]\b|\bnone\b|all rights reserved/i;
// 先整理成同一種寫法再看：全形變半形，看不見的字拿掉，空白併成一個
const tidy = (v) => (typeof v === 'string' ? v.normalize('NFKC').replace(/\s+/g, ' ').replace(/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\u2800]/gu, '').trim() : '');
const words = (v) => (tidy(v).match(/[\p{L}\p{N}]/gu) || []).length; // 真的有幾個字，符號不算
// 只有這幾種寫法算自己做的（一字不差），其他一律當成別人的，要附授權連結。不列「認得的授權」去猜，換一種寫法就猜不到
const OWN = ['自己做的', '自己做的，用程式產生', '本專案自製'].map(tidy);
const LINK = /^https:\/\/(?:[\w-]+\.)+[a-z]{2,}(?:[/?#]\S*)?$/i;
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
  const miss = NEED.filter((k) => !words(e[k]));
  if (miss.length) return `少了 ${miss.join('、')}`;
  const license = tidy(e.license);
  if (UNCLEAR.test(e.license) || UNCLEAR.test(license) || words(license) < 2) return '授權寫得不清楚';
  if (OWN.includes(license) || (tidy(e.url) && tidy(e.url).split(' ').every((u) => LINK.test(u)))) return '';
  return /\bCC[ -]?BY|creative ?commons/i.test(license) ? 'CC BY 類的要附授權連結 url' : `不是自己做的，要附授權連結 url（自己做的只能寫：${OWN.join('、')}）`;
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
