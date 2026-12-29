// 依賴方向（手冊4「兩層，加兩種可拆裝的零件」）：
// 內容包不含程式；玩法零件、座位包彼此不引用，只用引擎公開的入口；引擎不引用上面任何一層；不碰畫面的那幾塊也不引用畫面、不讀網頁。
'use strict';
const path = require('path').posix;
const { walk, read, line } = require('./lib.js');
const { refs, impure } = require('./syntax.js');
const CODE = /\.[cm]?[jt]sx?$/;
const PLAIN = /\.m?js$/; // 引擎與零件的程式只有這兩種；別種型別檢查與測試都看不到
const PACK_CODE = /\.([cm]?[jt]sx?|wasm|html?|py|sh)$/i;
// 模擬那一半：沒有瀏覽器也要能跑（docs/plans/07-skeleton.md 第 2 節）。world/ 分兩半：draw/ 是畫，其餘是模擬在問的
const SIM = /^engine\/(?:(?:core|sense|air|ship|sub|land|weapons|schema)\/|world\/(?!draw\/))/;
const DRAW = /^engine\/(base|fx|padkit|shell|save|world\/draw)\//;
// 玩法零件與座位包可以指到的引擎檔，只有公開接口這一份宣告，而且只能當型別用（寫在註解的 import('…') 或 @import）。執行時要用的一律由參數傳進來
const ENTRY = ['engine/public.d.ts'];

const TEST = /\.test\.[cm]?[jt]s$|\/test\//;

const bare = (t) => t.replace(/\/\*[^]*?\*\/|(?<![:'"`\\])\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));
// 給 affected.js 找「誰引用誰」用的快版；擋不擋一律看 syntax.js 的 refs()
function imports(src) {
  const t = bare(src);
  const out = [];
  for (const re of [/\b(?:import|export)\b[^'"`;()]*?\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*['"]([^'"]+)['"]/g, /\b(?:import|require)\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g, /\bnew\s+URL\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*import\.meta/g]) {
    for (const m of t.matchAll(re)) out.push([m[1], line(t, m.index)]);
  }
  for (const m of t.matchAll(/\b(?:import|require)\s*\(\s*(?!['"`][^'"`$]*['"`]\s*\))/g)) out.push([null, line(t, m.index)]);
  return out;
}
const resolve = (f, spec) => (spec.startsWith('/') ? spec.slice(1) : path.normalize(path.join(path.dirname(f), spec.replace(/[?#].*/, '')))).replace(/^engine\/public(\.d)?(\.ts|\.js)?$/, 'engine/public.d.ts');
function why(from, to) {
  const top = (f) => f.split('/')[0];
  const part = (f) => f.split('/').slice(0, 2).join('/');
  if (top(from) === 'engine') {
    if (top(to) !== 'engine') return `引擎不可以引用 ${top(to)}/`;
    // 世界自己的測試要拿查到的和畫出來的比，才放行
    if (SIM.test(from) && DRAW.test(to) && !(/^engine\/world\/test\//.test(from) && /^engine\/world\/draw\//.test(to))) return `模擬不可以引用畫面那一邊（${DRAW.exec(to)[0].slice(0, -1)}）`;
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
  const files = ['engine', 'modes', 'seats'].flatMap((d) => walk(root, d)).filter((x) => CODE.test(x));
  const inside = new Map(); // 檔 → 它真的載入的檔
  for (const f of files) {
    const src = read(root, f);
    const test = TEST.test(f);
    const part = /^(modes|seats)\//.test(f);
    if (!PLAIN.test(f) && !ENTRY.includes(f)) bad.push(`依賴方向：${f}，程式只用 .js（或 .mjs），別種檔檢查看不到`);
    if (f.startsWith('engine/') && !SIM.test(f) && !DRAW.test(f) && !ENTRY.includes(f)) bad.push(`依賴方向：${f} 不在任何一層，查不到它引用什麼。先在 deps.js 的 SIM（模擬）或 DRAW（畫面）登記這個資料夾`);
    inside.set(f, []);
    for (const { spec, line: n, type, open } of refs(f, src)) {
      const at = `依賴方向：${f} 第 ${n} 行`;
      if (open) {
        const say = `${at} 用變數決定要載入哪個檔，工具看不出來`;
        if (!test && (part || SIM.test(f))) bad.push(`${say}；寫成固定的字`); else notes.push(say);
      }
      if (spec === null) continue;
      if (spec.startsWith('${')) {
        if (!open && !test && (part || SIM.test(f))) bad.push(`${at}，路徑的開頭要是固定的字（例：./），才看得出往哪個資料夾`);
        continue;
      }
      if (!/^[./]/.test(spec)) {
        if (type ? part : !test && (SIM.test(f) || part) && !spec.startsWith('data:')) bad.push(type ? `${at}，不可以引用套件「${spec}」的型別` : `${at} 不可以直接引用套件「${spec}」`);
        continue;
      }
      const to = resolve(f, spec);
      if (!type) inside.get(f).push(to);
      const w = (to.startsWith('..') && '引用到 repo 外面') || why(f, to)
        || (!type && ENTRY.includes(to) && !/\.ts$/.test(f) && `${to} 只有型別，寫在註解裡：@type {import('…').型別}；要用的東西由參數傳進來`)
        || (!type && !test && TEST.test(to) && `不可以引用測試用的檔 ${to}`);
      if (w) bad.push(`${at}，${w}`);
    }
    if (!test && SIM.test(f)) for (const x of impure(f, src)) bad.push(x.what === '網頁' ? `依賴方向：${f} 第 ${x.line} 行，模擬不可以讀網頁（${x.name}）` : `依賴方向：${f} 第 ${x.line} 行，模擬不可以用${x.what}（${x.name}）`);
  }
  // rules.js 和它載入的檔都在模擬裡跑
  const sim = new Set(files.filter((f) => /^modes\/[^/]+\/rules\.m?js$/.test(f)));
  for (const f of sim) for (const to of inside.get(f) || []) if (inside.has(to)) sim.add(to);
  for (const f of sim) for (const x of impure(f, read(root, f), true)) bad.push(`依賴方向：${f} 第 ${x.line} 行，結算規則不可以有${x.what}（${x.name}）。時間用步數、亂數與狀態由參數給`);
  return { bad, notes };
}
module.exports = { check, imports };
