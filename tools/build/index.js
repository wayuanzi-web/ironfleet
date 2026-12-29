// 引擎現在有哪些模組：自動產生 engine/INDEX.md。這個檔不進主線（大家都會動到，一定互撞），要看就自己產生；流程也放一份在 status 分支。
// 用法：npm run index　產生　｜　node tools/build/index.js --check　每個模組都要有說明和測試（npm run check 會跑）
//       node tools/build/index.js --test　跑引擎、零件、首頁的測試（npm run check 會跑）。算「有測試」的和真的跑的是同一份名單
//       node tools/build/index.js --status　放一份到 status 分支的 INDEX.md（主線合併後由流程跑）
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { walk, read, json } = require('../check/lib.js');
const { owner } = require('../check/upgrade-level.js');

const OUT = 'engine/INDEX.md';
const CODE = /\.m?js$/;
const TEST = /\.test\.m?js$/;
// 算測試的：檔名對，而且真的叫了 node:test。TOOLS 是另外兩步跑的（npm run check 的工具測試、check:models）
const HOME = ['engine', 'modes', 'seats', 'hub', 'test'];
const TOOLS = /^tools\/(?:.*\.test\.js|check\/models\/[^/]+\.test\.mjs)$/;
const LIKE = /\.(?:test|spec)\.[cm]?[jt]sx?$|[-_]test\.[cm]?[jt]sx?$/;
const uses = (s) => /['"]node:test['"]/.test(s);
const real = (root, f) => { const s = read(root, f); return uses(s) && /\b(?:test|it|describe)\s*\(/.test(s); };
const suite = (root) => HOME.flatMap((d) => walk(root, d)).filter((f) => TEST.test(f) && real(root, f)).sort();
const of = (f) => /^(engine\/weapons\/[^/]+|engine\/[^/]+|modes\/[^/]+|seats\/[^/]+)\/./.exec(f)?.[1]; // 這個檔屬於哪個模組

// 說明的第二段＝第一個不是標題的非空行
const say = (md) => md.split('\n').map((s) => s.trim()).find((s) => s && !s.startsWith('#')) || '';
function modules(root) {
  const all = new Map();
  for (const f of ['engine', 'modes', 'seats'].flatMap((d) => walk(root, d))) {
    const m = of(f);
    if (!m || (m === 'engine/weapons' && !CODE.test(f))) continue;
    if (!all.has(m)) all.set(m, []);
    all.get(m).push(f);
  }
  const tests = suite(root);
  return [...all].sort(([a], [b]) => (a < b ? -1 : 1)).map(([dir, files]) => {
    const md = files.includes(`${dir}/README.md`) ? read(root, `${dir}/README.md`) : null;
    const code = files.filter((f) => CODE.test(f) && !TEST.test(f) && !f.includes('/test/'));
    const names = code.flatMap((f) => [...read(root, f).matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:const|let|function\*?|class)\s+([\w$]+)/gm)].map((x) => x[1]));
    return { dir, lane: owner(`${dir}/x.js`) || '—', say: md === null ? null : say(md), code, names, tests: tests.filter((f) => f.startsWith(`${dir}/`) || f.startsWith(`test/${dir}/`) || f.startsWith(`test/${dir.replace(/^engine\//, '')}/`)).length };
  });
}
function render(root, list = modules(root)) {
  const cell = (s) => String(s).replace(/\|/g, '\\|');
  const caps = fs.existsSync(path.join(root, 'docs/caps.json')) ? Object.values(json(root, 'docs/caps.json').caps || {}) : [];
  const n = (s) => caps.filter((c) => c.state === s).length;
  return ['# 引擎現在有哪些模組', '', '自動產生（`npm run index`），來源是各模組的 `README.md` 與程式。不手改、不進主線。', '',
    '約定看 [CONTRACT.md](CONTRACT.md)，函式與型別看 [public.d.ts](public.d.ts)。', '',
    ...(list.length ? ['| 模組 | 做什麼 | 主人 | 匯出 | 測試檔 |', '|---|---|---|---|---|', ...list.map((m) => `| \`${m.dir}/\` | ${cell(m.say || '（沒有說明）')} | ${m.lane} | ${m.names.slice(0, 12).map((x) => `\`${x}\``).join(' ') || '—'}${m.names.length > 12 ? ` …共 ${m.names.length} 個` : ''} | ${m.tests} |`)] : ['還沒有任何模組，只有接口宣告。']),
    ...(caps.length ? ['', `引擎能力：做完 ${n('done')} 項、做了一部分 ${n('part')} 項、還沒做 ${n('todo')} 項。清單在 \`docs/caps.json\`。`] : []), ''].join('\n');
}
function check(root) {
  const bad = [];
  for (const m of modules(root)) {
    if (!m.code.length) continue; // 只有資料檔的不算模組
    if (m.say === null) bad.push(`模組：${m.dir}/ 沒有 README.md，寫怎麼叫、要給什麼、最小範例（engine/CONTRACT.md 第 8 節）`);
    else if (!m.say) bad.push(`模組：${m.dir}/README.md 標題下面要有一句話說它做什麼`);
    if (!m.tests) bad.push(`模組：${m.dir}/ 沒有測試（*.test.js 或 *.test.mjs，用 node:test 寫，放在模組裡或 test/${m.dir}/）`);
  }
  // 寫了測試卻沒有哪一步會跑
  const run = new Set(suite(root));
  for (const f of walk(root)) {
    if (!/\.[cm]?[jt]sx?$/.test(f) || run.has(f) || TOOLS.test(f)) continue;
    if (LIKE.test(f) || uses(read(root, f))) bad.push(`模組：${f} 不會被跑到。測試叫 *.test.js（或 .mjs）、用 node:test 寫、放在 ${HOME.join('、')} 或 tools 底下`);
  }
  return { bad, notes: [] };
}
module.exports = { modules, render, check, suite };

if (require.main === module) {
  const root = process.cwd();
  if (process.argv.includes('--check')) require('../check/run.js').finish('模組的說明與測試', check(root));
  else if (process.argv.includes('--test')) {
    const files = suite(root);
    if (!files.length) console.log('引擎、零件、首頁還沒有測試');
    else process.exit(spawnSync(process.execPath, ['--test', ...files], { cwd: root, stdio: 'inherit' }).status ?? 1);
  }
  else if (process.argv.includes('--status')) {
    const text = render(root).replaceAll('](', '](https://github.com/wayuanzi-web/ironfleet/blob/main/engine/');
    console.log(require('./push.js').pushTo('status', '模組目錄', (dir) => fs.writeFileSync(path.join(dir, 'INDEX.md'), text), { create: true }).sha);
  }
  else { fs.writeFileSync(path.join(root, OUT), render(root)); console.log(`寫好 ${OUT}`); }
}
