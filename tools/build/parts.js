// 合併前檢查分成幾台機器同時跑。跑什麼只認 package.json 的 check 與 check:models，這裡只決定「哪一支在哪一台」：
// 裡面跑測試的步驟，每個測試檔剛好分到一份；其他步驟照原本順序跑在 static（模型的跑在 models 那個工作）。
// 用法：node tools/build/parts.js run <份名>　　　　　跑那一份測試，最後列出每個檔花幾秒，跑了哪些寫進 out/ran/<份名>.json
//       node tools/build/parts.js ran <資料夾> <模型要不要：true｜false>　把各份的 out/ran 收在一起，repo 裡有哪個測試檔沒有任何一份跑到就紅
//       node tools/build/parts.js steps <指令名>　　　跑那個指令裡不是測試的步驟
//       node tools/build/parts.js plan　　　　　　　　印出怎麼分、每一份估幾秒
//       node tools/build/parts.js learn < 流程紀錄　　用紀錄裡的秒數更新 parts.json（可以好幾份接在一起）
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { read, json, walk } = require('../check/lib.js');
const { imports } = require('../check/deps.js');
const { suite } = require('./index.js');

const CONFIG = 'tools/build/parts.json';
const GLOB = /^node --test "([^"]+)"$/;
const SUITE = 'node tools/build/index.js --test';
const isTest = (s) => GLOB.test(s) || s === SUITE;
const steps = (root, script) => {
  const all = String(json(root, 'package.json').scripts?.[script] || '').split('&&').map((s) => s.trim()).filter(Boolean);
  if (!all.length) throw new Error(`package.json 沒有 ${script}`);
  // 看不懂的測試寫法不猜：猜錯就會少跑
  for (const s of all) if (/--test\b/.test(s) && !isTest(s)) throw new Error(`${script} 的「${s}」是測試，但 parts.js 不知道它會跑哪些檔`);
  return all;
};
const files = (root, script) => [...new Set(steps(root, script).filter(isTest).flatMap((s) => (s === SUITE ? suite(root)
  : fs.globSync(GLOB.exec(s)[1], { cwd: root }).map((f) => f.split(path.sep).join('/')).filter((f) => !f.includes('node_modules/')))))].sort();

// 這個檔直接或間接引用到的：repo 裡的檔，和套件的名字
function reach(root, file) {
  const seen = new Set([file]);
  for (const f of seen) {
    if (!/\.m?js$/.test(f) || !fs.existsSync(path.join(root, f))) continue;
    for (const [x] of imports(read(root, f))) {
      if (!x) continue;
      if (!x.startsWith('.')) { seen.add(x); continue; }
      const p = path.posix.normalize(path.posix.join(path.posix.dirname(f), x));
      seen.add([p, `${p}.js`, `${p}/index.js`].find((y) => /\.m?js$/.test(y) && fs.existsSync(path.join(root, y))) || p);
    }
  }
  return seen;
}
// 用到瀏覽器的測試檔：瀏覽器用處理器算畫面，好幾個一起開會互相拖慢好幾倍，所以和其他的分開放、一次只開少數幾個
const browser = (root, file) => reach(root, file).has('playwright');
// 慢的先放，每次放進目前最閒的那一份。同樣的檔與秒數，每台機器算出來都一樣
function split(list, n, seconds) {
  const out = Array.from({ length: n }, () => ({ files: [], sum: 0 }));
  const cost = (f) => seconds[f] ?? 5;
  for (const f of [...list].sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : 1))) {
    const to = out.reduce((a, b) => (b.sum < a.sum ? b : a));
    to.files.push(f); to.sum += cost(f);
  }
  return out;
}
function plan(root, config = json(root, CONFIG)) {
  const all = files(root, 'check');
  const slow = new Set(all.filter((f) => browser(root, f)));
  const of = { browser: [...slow], node: all.filter((f) => !slow.has(f)), models: files(root, 'check:models') };
  return Object.fromEntries(Object.entries(of).flatMap(([kind, list]) => {
    const { machines, together } = config.kinds[kind];
    return split(list, machines, config.seconds).map((p, i) => [`${kind}-${i + 1}`, { ...p, together }]);
  }));
}
// 跑完的紀錄（parts-report.mjs 寫的）→ 每個檔花幾秒、過幾條、跳過誰；分到了卻一條都沒跑的要紅
function sum(root, list, events) {
  const by = new Map(list.map((f) => [f, { ms: 0, n: 0 }]));
  const skip = [];
  const other = new Set();
  const names = [];
  for (const e of events) {
    const f = path.relative(root, e.file || '').split(path.sep).join('/');
    const at = by.get(f);
    if (e.name !== e.file && e.name !== f) names.push(e.name);
    if (!at) { other.add(f); continue; }
    at.ms += e.ms;
    if (e.name === e.file || e.name === f) continue; // 整個檔的那一筆，不是測試
    at.n++;
    if (e.skip) skip.push(`${e.name}${e.skip === true ? '' : `（${e.skip}）`}`);
  }
  return {
    time: [...by].map(([f, x]) => [f, Math.round(x.ms / 1000)]).sort((a, b) => b[1] - a[1]),
    n: [...by.values()].reduce((a, x) => a + x.n, 0),
    skip,
    // 測試寫在共用檔裡的，紀錄上是共用檔的名字：引用了那個檔就算有跑
    none: [...by].filter(([f, x]) => !x.n && !(other.size && [...reach(root, f)].some((y) => other.has(y)))).map(([f]) => f), other: [...other],
    names: names.sort(),
  };
}
function run(root, name) {
  const p = plan(root)[name];
  if (!p) throw new Error(`沒有「${name}」這一份，有的是：${Object.keys(plan(root)).join('、')}`);
  const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'parts-')), 'events');
  const r = spawnSync(process.execPath, ['--test', ...(p.together ? [`--test-concurrency=${p.together}`] : []),
    '--test-reporter=spec', '--test-reporter-destination=stdout', `--test-reporter=${path.join(__dirname, 'parts-report.mjs')}`, `--test-reporter-destination=${log}`,
    ...p.files], { cwd: root, stdio: 'inherit' });
  const s = sum(root, p.files, fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  for (const [f, sec] of s.time) console.log(`秒數 ${sec} ${f}`);
  const text = [`${name}：${p.files.length} 個檔、${s.n} 條測試，跳過 ${s.skip.length} 條`, ...s.skip.map((x) => `- 跳過：${x}`), ...(s.other.length ? [`沒算進秒數的：${s.other.join('、')}`] : [])].join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n\n`);
  const ran = path.join(root, 'out/ran');
  fs.mkdirSync(ran, { recursive: true });
  fs.writeFileSync(path.join(ran, `${name}.json`), JSON.stringify({ files: p.files.filter((f) => !s.none.includes(f)), tests: s.names }));
  // 要開瀏覽器的測試只准「每日全套才跑」這一種跳過。開不了瀏覽器就跳過的話，流程是綠的，等於沒測（海天雲那 13 條發生過）
  const quiet = /^browser-/.test(name) ? s.skip.filter((x) => !x.endsWith('（每日全套才跑）')) : [];
  if (quiet.length) { console.error(`要開瀏覽器的測試不可以跳過：\n${quiet.join('\n')}`); return 1; }
  if (s.none.length) { console.error(`分到這一份、卻一條測試都沒跑：\n${s.none.join('\n')}`); return 1; }
  return r.status ?? 1;
}
// 最後對一次帳：不看分法，直接數 repo 裡叫 *.test.* 的檔，每一個都要在某一份的紀錄裡
const MODELS = /^tools\/check\/models\/[^/]+\.test\.mjs$/;
function ran(root, records, models) {
  const count = new Map();
  for (const r of records) for (const f of r.files) count.set(f, (count.get(f) || 0) + 1);
  const all = walk(root).filter((f) => /\.test\.[cm]?[jt]sx?$/.test(f) && (models || !MODELS.test(f)));
  return { all: all.length, tests: records.reduce((a, r) => a + r.tests.length, 0),
    bad: [...all.filter((f) => !count.has(f)).map((f) => `${f} 沒有任何一台跑到`), ...[...count].filter(([, n]) => n > 1).map(([f, n]) => `${f} 跑了 ${n} 次`)] };
}
// 同一個檔出現好幾次取最大的
function learn(root, text) {
  const c = json(root, CONFIG);
  const now = new Set([...files(root, 'check'), ...files(root, 'check:models')]);
  const got = {};
  for (const [, sec, f] of text.matchAll(/秒數 (\d+) (\S+)/g)) if (now.has(f)) got[f] = Math.max(got[f] || 0, +sec);
  const all = { ...c.seconds, ...got };
  c.seconds = Object.fromEntries(Object.keys(all).filter((f) => now.has(f) && all[f] !== 5).sort().map((f) => [f, all[f]]));
  return c;
}
module.exports = { steps, files, reach, browser, split, plan, sum, run, ran, learn, isTest };

if (require.main === module) {
  const root = process.cwd();
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'run') process.exitCode = run(root, arg);
  else if (cmd === 'steps') {
    for (const s of steps(root, arg).filter((x) => !isTest(x))) {
      console.log(`\n> ${s}`);
      const r = spawnSync(s, { cwd: root, stdio: 'inherit', shell: true });
      if (r.status) { process.exitCode = r.status; break; }
      if (r.status === null) { process.exitCode = 1; break; }
    }
  } else if (cmd === 'plan') for (const [k, p] of Object.entries(plan(root))) console.log(`${k}　${p.files.length} 個檔，加起來約 ${p.sum} 秒${process.argv.includes('-v') ? `\n  ${p.files.join('\n  ')}` : ''}`);
  else if (cmd === 'ran') {
    const got = walk(path.resolve(arg)).filter((f) => f.endsWith('.json')).sort();
    const r = ran(root, got.map((f) => json(path.resolve(arg), f)), process.argv[4] !== 'false');
    if (r.bad.length) { console.error(`測試對不起來（收到 ${got.length} 份）：\n${r.bad.join('\n')}`); process.exitCode = 1; } else console.log(`${got.length} 份合起來：${r.all} 個測試檔、${r.tests} 條測試，一個檔都沒少`);
  } else if (cmd === 'learn') { fs.writeFileSync(path.join(root, CONFIG), `${JSON.stringify(learn(root, fs.readFileSync(0, 'utf8')), null, 1)}\n`); console.log(`寫好 ${CONFIG}`); }
  else { console.error('用法：node tools/build/parts.js run <份名>｜ran <資料夾> <true｜false>｜steps <指令名>｜plan [-v]｜learn'); process.exitCode = 1; }
}
