// 依賴方向（手冊4「兩層，加兩種可拆裝的零件」）：
// 內容包不含程式；玩法零件、座位包彼此不引用，只用引擎公開的入口；引擎不引用上面任何一層；不碰畫面的那幾塊也不引用畫面、不讀網頁。
'use strict';
const path = require('path').posix;
const { walk, read, line } = require('./lib.js');
const CODE = /\.(js|mjs|cjs|ts)$/;
const PACK_CODE = /\.(js|mjs|cjs|ts|jsx|tsx|wasm|html?|py|sh)$/i;
// 模擬那一半：沒有瀏覽器也要能跑（docs/plans/07-skeleton.md 第 2 節）。world/ 分兩半，等落地後再加
const SIM = /^engine\/(core|sense|air|ship|sub|land|weapons|schema)\//;
const DRAW = /^engine\/(base|fx|padkit|shell|save)\//;
const WEB = /(?<![\w$.])(?:document|window|localStorage|indexedDB|navigator)\s*[.[]/;
// 玩法零件與座位包可以指到的引擎檔，只有公開接口這一份宣告，而且只能當型別用（寫在註解的 import('…')）。執行時要用的一律由參數傳進來
const ENTRY = ['engine/public.d.ts'];

const bare = (t) => t.replace(/\/\*[^]*?\*\/|(?<![:'"`\\])\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));
function imports(src) {
  const t = bare(src);
  const out = [];
  for (const re of [/\b(?:import|export)\b[^'"`;()]*?\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*['"]([^'"]+)['"]/g, /\b(?:import|require)\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g, /\bnew\s+URL\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*import\.meta/g]) {
    for (const m of t.matchAll(re)) out.push([m[1], line(t, m.index)]);
  }
  for (const m of t.matchAll(/\b(?:import|require)\s*\(\s*(?!['"`][^'"`$]*['"`]\s*\))/g)) out.push([null, line(t, m.index)]);
  return out;
}
// 註解裡的型別引用：@type {import('…').X}
const typed = (src, t = bare(src)) => [...src.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].filter((m) => t[m.index] === ' ').map((m) => [m[1], line(src, m.index)]);
const resolve = (f, spec) => (spec.startsWith('/') ? spec.slice(1) : path.normalize(path.join(path.dirname(f), spec.replace(/[?#].*/, '')))).replace(/^engine\/public(\.d)?(\.ts|\.js)?$/, 'engine/public.d.ts');
function why(from, to) {
  const top = (f) => f.split('/')[0];
  const part = (f) => f.split('/').slice(0, 2).join('/');
  if (top(from) === 'engine') {
    if (top(to) !== 'engine') return `引擎不可以引用 ${top(to)}/`;
    if (SIM.test(from) && DRAW.test(to)) return `模擬不可以引用畫面那一邊（${part(to)}）`;
  }
  if (['modes', 'seats'].includes(top(from)) && part(to) !== part(from)) {
    if (top(to) !== 'engine') return `${part(from)} 不可以引用 ${part(to)}，要用的由參數傳進來`;
    if (!ENTRY.includes(to)) return `${part(from)} 只能用引擎公開的入口，${to} 不在名單上`;
  }
  return '';
}
function check(root) {
  const bad = [];
  const notes = [];
  for (const f of walk(root, 'packs')) if (PACK_CODE.test(f)) bad.push(`依賴方向：內容包不可以有程式，${f}`);
  for (const f of ['engine', 'modes', 'seats'].flatMap((d) => walk(root, d)).filter((x) => CODE.test(x))) {
    const src = read(root, f);
    const test = /\.test\.m?js$|\/test\//.test(f);
    for (const [spec, n] of imports(src)) {
      const at = `${f} 第 ${n} 行`;
      if (spec === null) { notes.push(`依賴方向：${at} 用變數決定要載入哪個檔，工具看不出來`); continue; }
      if (!/^[./]/.test(spec)) {
        if (!test && (SIM.test(f) || /^(modes|seats)\//.test(f)) && !spec.startsWith('data:')) bad.push(`依賴方向：${at} 不可以直接引用套件「${spec}」`);
        continue;
      }
      const to = resolve(f, spec);
      const w = to.startsWith('..') ? '引用到 repo 外面' : why(f, to) || (ENTRY.includes(to) && !/\.ts$/.test(f) ? `${to} 只有型別，寫在註解裡：@type {import('…').型別}；要用的東西由參數傳進來` : '');
      if (w) bad.push(`依賴方向：${at}，${w}`);
    }
    if (/^(modes|seats)\//.test(f)) for (const [spec, n] of typed(src)) {
      const w = /^[./]/.test(spec) ? why(f, resolve(f, spec)) : `不可以引用套件「${spec}」的型別`;
      if (w) bad.push(`依賴方向：${f} 第 ${n} 行，${w}`);
    }
    const web = !test && SIM.test(f) && WEB.exec(bare(src));
    if (web) bad.push(`依賴方向：${f} 第 ${line(src, web.index)} 行，模擬不可以讀網頁（${web[0].replace(/\W+$/, '')}）`);
  }
  return { bad, notes };
}
module.exports = { check, imports };
