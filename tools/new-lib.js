// 產生器 tools/new-* 共用的底：檢查代號、不蓋掉已有的檔、一次寫完。
// 加一種產生器：寫 tools/new-<種類>.js，組出 { 路徑: 內容 } 交給 write()。戰役、兵器、玩法、文字的樣板等格式定了（0-5b）由 1-2 加。
'use strict';
const fs = require('fs');
const path = require('path');

function options(argv, known) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { o._.push(argv[i]); continue; }
    const k = argv[i].slice(2);
    if (!(k in known)) throw new Error(`沒有 --${k} 這個選項；有的是 ${Object.keys(known).map((x) => `--${x}`).join(' ')}`);
    if (known[k] === true) o[k] = true;
    else { o[k] = argv[++i]; if (o[k] === undefined) throw new Error(`--${k} 後面要有值`); }
  }
  return o;
}
function needId(id) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id || '')) throw new Error('代號只能用小寫英文、數字、橫線，例如 example-1944');
  return id;
}
const text = (v) => (typeof v === 'string' || Buffer.isBuffer(v) ? v : `${JSON.stringify(v, null, 1)}\n`);
// files：{ 相對路徑: 字串、Buffer 或物件（寫成 JSON） }。有一個已經存在就全部不寫
function write(root, files) {
  const full = Object.entries(files).map(([f, v]) => {
    const p = path.resolve(root, f);
    if (!p.startsWith(path.resolve(root) + path.sep)) throw new Error(`${f} 不在 repo 裡`);
    return [f, p, text(v)];
  });
  const there = full.filter(([, p]) => fs.existsSync(p)).map(([f]) => f);
  if (there.length) throw new Error(`已經有了，沒有寫任何檔：${there.join('、')}`);
  for (const [, p, v] of full) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, v); }
  return full.map(([f]) => f);
}
function main(fn) {
  try { fn(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { options, needId, write, main };
