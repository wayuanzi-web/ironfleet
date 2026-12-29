// 改動前後，實際跑過的測試有沒有變少（手冊1 第 5.3 節）。standards.js 看的是文字，這裡看的是真的跑了哪些：
// 測試檔改名成不會跑的、跳過、變成 todo、包進沒人呼叫的函式、把要跑的檔案範圍縮小，都會讓名稱或數量變少。
// 同一筆改了功能就紅；單獨一筆會過，但列出來由主控決定。測試改名也算少一個，所以改名要單獨一筆。
// 用法：node tools/check/ran.js　　在 npm run check 的最後跑；推到主線、排程時略過（合併請求那時已經比過）
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { git, changes, event } = require('./lib.js');
const { isFunc } = require('./standards.js');

// check 那條指令裡，node --test 後面寫的檔案範圍
const globs = (dir) => {
  const m = /node --test ((?:"[^"]+"|[^\s&|;"]+)(?: (?:"[^"]+"|[^\s&|;"]+))*)/.exec(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).scripts?.check || '');
  return m ? m[1].match(/"[^"]+"|\S+/g).map((s) => s.replace(/"/g, '')) : [];
};
// 跑一遍，回傳真的跑過的測試名稱（含上一層）。跳過與 todo 的不算；結果是過或沒過不管，那是前一步的事
function run(dir) {
  const files = globs(dir);
  if (!files.length) return Promise.resolve([]);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return new Promise((done, fail) => {
    const p = spawn(process.execPath, ['--test', `--test-reporter=${path.join(__dirname, 'ran-reporter.js')}`, ...files], { cwd: dir, env, stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.setEncoding('utf8').on('data', (s) => { out += s; });
    p.on('error', fail).on('close', () => { try { done(out.split('\n').filter(Boolean).map((l) => JSON.parse(l))); } catch (e) { fail(e); } });
  });
}
function fewer(old, now) {
  const left = new Map();
  for (const n of now) left.set(n, (left.get(n) || 0) + 1);
  return old.filter((n) => { const k = left.get(n) || 0; if (k) left.set(n, k - 1); return !k; });
}
function judge(old, now, files) {
  const gone = fewer(old, now).map((n) => `實際跑過的測試少了「${n}」`);
  if (!now.length) gone.push('一個測試都沒有跑到');
  const func = files.filter(isFunc);
  if (!gone.length) return { bad: [], notes: [] };
  if (func.length || !now.length) return { bad: [...gone, `改動前跑了 ${old.length} 個，現在 ${now.length} 個。同一筆改了功能（${func[0] || '沒有'} 等 ${func.length} 個檔），測試不可以變少；要拿掉或改名，單獨開一筆由主控決定`], notes: [] };
  return { bad: [], notes: gone.map((s) => `這一筆讓測試變少，主控要決定並記錄。${s}`) };
}
async function check(root, ev = event()) {
  const list = changes(root, ev);
  if (!list) return { bad: [], notes: ['不是合併請求，合併前已經比過'] };
  if (!list.length) return { bad: [], notes: ['和主線一樣，不用比'] };
  const base = git(root, 'merge-base', ev ? ev.pull_request.base.sha : 'origin/main', 'HEAD').trim();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ran-'));
  const dir = path.join(tmp, 'base');
  try {
    git(root, 'worktree', 'add', '-q', '--detach', dir, base);
    const mods = path.join(root, 'node_modules');
    if (fs.existsSync(mods)) fs.symlinkSync(mods, path.join(dir, 'node_modules'));
    const [old, now] = await Promise.all([run(dir), run(root)]);
    const r = judge(old, now, list.map((c) => c.file));
    return { ...r, say: `改動前 ${old.length} 個，現在 ${now.length} 個` };
  } finally {
    try { git(root, 'worktree', 'remove', '--force', dir); } catch { /* 沒建起來 */ }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
module.exports = { check, judge, run, globs };

if (require.main === module) {
  check(process.cwd()).then((r) => {
    if (r.say) console.log(`實際跑過的測試：${r.say}`);
    require('./run.js').finish('測試有沒有變少', r);
  }).catch((e) => { console.error(`測試有沒有變少：這個檢查自己壞了，${e.message}`); process.exit(1); });
}
