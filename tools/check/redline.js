// 最小紅線掃描：對話網址、token、工作區路徑、個人信箱。用法 node tools/check/redline.js
// 掃：版控中的文字檔、提交訊息與作者信箱；在 GitHub 自動流程裡再掃合併請求的標題與內文（從事件檔讀，不經過指令列）。
// 完整版（check:publish）由 0-9 做；這一支只擋最明顯的。
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');

const RULES = [
  ['對話網址', /claude\.ai\/(?:code|chat|share|project|cowork)\/[A-Za-z0-9_\-/?=&%.]{6,}/i],
  ['對話代號', /\b(?:session|cse)_[A-Za-z0-9]{16,}/],
  ['對話連結註記', /^\s*Claude-Session:\s*\S+/im],
  ['token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-ant-[A-Za-z0-9_-]{10,})/],
  ['工作區路徑', /\/home\/(?:claude|user|runner)\/|\/Users\/[^/\s]+\/|[A-Z]:\\Users\\[^\\\s]+/],
  ['個人信箱', /[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com)(?!(?:anthropic|github)\.com)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/],
  ['個人信箱', /\b(?!noreply@)[A-Za-z0-9._%+-]+@(?:anthropic|github)\.com/],
];

const found = [];
function scan(text, where) {
  for (const [name, re] of RULES) {
    const m = re.exec(text);
    if (!m) continue;
    const line = text.slice(0, m.index).split('\n').length;
    found.push(`${name}：${where} 第 ${line} 行`); // 只報位置，不把命中的內容再印進公開的紀錄
  }
}
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });

for (const f of git('ls-files', '-z').split('\0').filter(Boolean)) {
  scan(f, `檔名 ${f}`);
  const b = fs.readFileSync(f);
  if (!b.includes(0)) scan(b.toString('utf8'), f);
}

const ev = process.env.GITHUB_EVENT_PATH
  ? JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
  : null;
let range;
if (ev && ev.pull_request) {
  scan(ev.pull_request.title || '', '合併請求標題');
  scan(ev.pull_request.body || '', '合併請求內文');
  range = [`${ev.pull_request.base.sha}..${ev.pull_request.head.sha}`];
} else if (ev && ev.after) {
  range = /^0+$/.test(ev.before) ? ['-1', ev.after] : [`${ev.before}..${ev.after}`];
} else {
  range = ['origin/main..HEAD'];
}
for (const rec of git('log', '--format=%h%x00%ae%x00%ce%x00%B%x01', ...range).split('\x01')) {
  const [h, ae, ce, msg] = rec.replace(/^\n/, '').split('\0');
  if (!h) continue;
  scan(msg, `提交 ${h} 的訊息`);
  for (const [who, mail] of [['作者', ae], ['提交者', ce]]) {
    if (!/^(?:noreply@(?:anthropic|github)\.com|[^@]+@users\.noreply\.github\.com)$/.test(mail)) {
      found.push(`個人信箱：提交 ${h} 的${who}信箱不是 noreply`);
    }
  }
}

if (found.length) {
  console.error('紅線掃描沒過：\n' + found.join('\n'));
  process.exit(1);
}
console.log('紅線掃描通過');
