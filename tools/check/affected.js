// 只跑受影響的測試。用法：npm run check:affected　　拿不準就全部跑：寧可多跑，不可以漏。
// 現在 npm run check 還是全部跑（全部只要十幾秒）；測試變慢以後要切換，單獨開一筆，由主控決定。
'use strict';
const path = require('path').posix;
const { spawnSync } = require('child_process');
const { walk, read, changes } = require('./lib.js');
const { imports } = require('./deps.js');
const ALL = /^(package(-lock)?\.json|\.github\/|packs\/|test\/lib\.js$)|(^|\/)test\/_[^/]+$/; // 大家都用到的，改了就全部跑
const NONE = /\.md$|^docs\/|^\.gitignore$|^packs\/.*\/refs\.json$/; // 測試不會讀的

function pick(root, files) {
  const all = walk(root);
  const has = new Set(all);
  const tests = all.filter((f) => /\.test\.m?js$/.test(f));
  const next = new Map(all.filter((f) => /\.m?js$/.test(f)).map((f) => [f, imports(read(root, f)).filter(([x]) => x && x.startsWith('.')).map(([x]) => {
    const p = path.normalize(path.join(path.dirname(f), x));
    return [p, `${p}.js`, `${p}.json`, `${p}/index.js`].find((y) => has.has(y));
  }).filter(Boolean)]));
  const reach = (f) => {
    const out = new Set([f]);
    for (const x of out) for (const y of next.get(x) || []) out.add(y);
    return out;
  };
  const deps = new Map(tests.map((t) => [t, reach(t)]));
  // 測試管的範圍：自己引用到的檔，加上它那個 test/ 外面那一層資料夾
  const home = (t) => (/\/test\//.test(t) ? t.replace(/\/test\/.*/, '/') : `${path.dirname(t)}/`);
  const hit = new Set();
  for (const f of files) {
    if (NONE.test(f) && f !== 'docs/caps.json') continue; // 能力總表會被檢查工具讀
    const mine = ALL.test(f) ? tests : tests.filter((t) => deps.get(t).has(f) || f.startsWith(home(t)));
    if (!mine.length) return { tests, why: `${f} 看不出是哪個測試在管，全部跑` };
    mine.forEach((t) => hit.add(t));
  }
  return { tests: [...hit].sort(), why: '' };
}
module.exports = { pick };

if (require.main === module) {
  const c = changes(process.cwd());
  const r = c ? pick(process.cwd(), c.map((x) => x.file)) : { tests: walk(process.cwd()).filter((f) => /\.test\.m?js$/.test(f)), why: '不是合併請求，全部跑' };
  console.log(r.why || `受影響的測試 ${r.tests.length} 個`);
  if (r.tests.length) process.exit(spawnSync(process.execPath, ['--test', ...r.tests], { stdio: 'inherit' }).status ?? 1);
}
