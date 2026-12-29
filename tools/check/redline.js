// 紅線掃描：對話網址、token、工作區路徑、個人信箱、手機號碼。
// 用法：node tools/check/redline.js            掃現在的檔案，加上這條分支每一筆提交的內容、檔名、訊息、信箱
//       node tools/check/redline.js --history  改掃整段歷史（每日全套檢查用）
// 在 GitHub 自動流程裡再掃合併請求的標題與內文（從事件檔讀，不經過指令列）。
// 為什麼要看每一筆：合併會把中間的提交一起帶進主線，後一筆刪掉也收不回來。
// 看不到的：壓縮過的內容（圖片裡的字、壓縮檔裡的檔）。公開前掃描 publish.js 另外看得更細，用的是同一份 RULES。
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');
const { looks } = require('./plain.js');

// 信箱開頭的 (?<!…)：只從一串字的最前面開始比。抓到的一樣，少了它，很長的重複字母會慢到幾分鐘
// 第三欄 text＝只掃文字檔（二進位檔的亂碼容易湊出假的信箱與號碼）
const RULES = [
  ['對話網址', /claude\.ai\/(?:code|chat|share|project|cowork)\/[A-Za-z0-9_\-/?=&%.]{6,}/i],
  ['對話代號', /\b(?:session|cse)_[A-Za-z0-9]{16,}/],
  ['對話連結註記', /^\s*Claude-Session:\s*\S+/im],
  ['token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-ant-[A-Za-z0-9_-]{10,})/],
  ['工作區路徑', /\/home\/(?:claude|user|runner)\b|\/Users\/[^/\s]+\/|[A-Z]:[\\/]+Users[\\/]+[^\\/\s]+/i],
  ['工作區路徑', /(?<![\w.~-])\/(?:home|Users)\/[A-Za-z_][\w.-]*|(?<![\w.-])\/root\/[\w.-]+/],
  ['個人信箱', /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com)(?!(?:anthropic|github)\.com)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/, 'text'],
  ['個人信箱', /(?<![A-Za-z0-9._%+-])[.%+-]*\b(?!noreply@)[A-Za-z0-9._%+-]+@(?:anthropic|github)\.com/, 'text'],
  ['手機號碼', /(?<![\w.+-])(?:09\d{2}|\+?886[- ]?\(?0?\)?9\d{2})[- ]?\d{3}[- ]?\d{3}(?![\w.-]*\d)/, 'text'],
];
const NOREPLY = /^(?:noreply@(?:anthropic|github)\.com|[^@]+@users\.noreply\.github\.com)$/;

const IDNO = /(?<![A-Za-z0-9])[A-Z][12]\d{8}(?![A-Za-z0-9])/; // 身分證字號的樣子。這兩條這裡不掃，公開前掃描會掃，遮字也要認得
const WORK = /(?<![\w.])\/(?:mnt|workspace|tmp|var\/folders)\/[\w.-]+|file:\/\/\/\w/;

// 遮字用的寬規則，不拿來擋：「字＠字」不管是誰的都遮（含官方信箱、＠ 寫成全形或 %40、前面黏著中文字或撇號）；號碼、身分證字號、token、對話代號黏在字母或數字旁邊也遮
const WIDE = [/gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-ant-[A-Za-z0-9_-]{10,}|(?:session|cse)_[A-Za-z0-9]{16,}/g, /(?:09\d{2}|\+?886[- ]?\(?0?\)?9\d{2})[- ]?\d{3}[- ]?\d{3}/g, /[A-Z][12]\d{8}/g, /(?<![\p{L}\p{M}\p{N}._%+'’＊-])[\p{L}\p{M}\p{N}._%+'’＊-]+(?:[@＠]|%(?:25)*40)[A-Za-z0-9.＊-]*/gu];
const HIDE = [...RULES.map(([, re]) => re), IDNO, WORK, ...WIDE].map((re) => new RegExp(re.source, `${re.flags.replace('g', '')}g`));
function cover(s) { // 只看原樣。每一條都對同一段字找，疊在一起的合起來遮（一條一條換的話，前一條會吃掉後一條的開頭，剩下的就留著）；重來到不再變為止
  const at = HIDE.flatMap((re) => [...s.matchAll(re)].map((m) => [m.index, m.index + m[0].length])).sort((a, b) => a[0] - b[0]);
  let [t, end] = ['', 0];
  for (const [from, to] of at) {
    if (from >= end) t += `${s.slice(end, from)}＊＊＊`;
    end = Math.max(end, to);
  }
  t += s.slice(end);
  return t === s ? t : cover(t);
}
// 檔名本身也可能是外洩，印出來以前先遮。公開前掃描會還原跳脫寫法、拿掉標籤再看，這裡用同一份看法（looks）：
// 換過寫法才看得到的，那一層資料夾整段遮；跨兩層才看得到的（中間有斜線，或標籤裡有斜線），全部遮；其他只遮那幾個字
const hits = (t) => HIDE.flatMap((re) => t.match(re) || []);
const other = (t) => looks(t).slice(1).flatMap(hits); // 第一種看法是原樣，不算
function mask(s) {
  const found = other(s);
  if (found.some((m) => m.includes('/')) || (found.length && looks(s).some((t) => /<[^>]*\//.test(t)))) return '＊＊＊';
  const done = cover(s.split('/').map((x) => (other(x).length ? '＊＊＊' : x)).join('/'));
  return looks(done).some((x) => hits(x).length) ? '＊＊＊' : done;
}
function scan(found, text, where, binary) {
  for (const [name, re, only] of RULES) {
    if (binary && only === 'text') continue;
    const m = re.exec(text);
    if (!m) continue;
    const at = binary ? '' : ` 第 ${text.slice(0, m.index).split('\n').length} 行`;
    found.add(`${name}：${mask(where)}${at}`); // 只報位置，不把命中的內容再印進公開的紀錄
  }
}
function scanBytes(found, buf, where) {
  if (!buf.includes(0)) return scan(found, buf.toString('utf8'), where);
  const raw = buf.toString('latin1');
  scan(found, raw, `${where}（二進位）`, true);
  scan(found, raw.replace(/\0/g, ''), `${where}（二進位）`, true); // UTF-16 寫的字，拿掉 0 就讀得到
}
module.exports = { scan, scanBytes, mask, IDNO, WORK };
if (require.main === module) main();

function main() {
  const found = new Set();
  const git = (args, opt) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 30, ...opt });
  const lines = (s, sep = '\n') => s.split(sep).filter(Boolean);

  // 1. 現在的檔案
  for (const f of lines(git(['ls-files', '-z']), '\0')) {
    scan(found, f, `檔名 ${f}`);
    if (fs.existsSync(f) && fs.lstatSync(f).isFile()) scanBytes(found, fs.readFileSync(f), f);
  }

  // 2. 要看哪一段提交
  const ev = process.env.GITHUB_EVENT_PATH
    ? JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
    : null;
  let range;
  if (ev && ev.pull_request) {
    scan(found, ev.pull_request.title || '', '合併請求標題');
    scan(found, ev.pull_request.body || '', '合併請求內文');
    range = `${ev.pull_request.base.sha}..${ev.pull_request.head.sha}`;
  } else if (ev && ev.after && !/^0+$/.test(ev.before)) {
    range = `${ev.before}..${ev.after}`;
  } else {
    range = 'origin/main..HEAD';
  }
  // 新分支、手動或排程觸發時沒有前一筆可比：看整段歷史，寧可多看
  if (process.argv.includes('--history') || (ev && !ev.pull_request && range === 'origin/main..HEAD')) range = 'HEAD';

  // 3. 每一筆的訊息、信箱、動到的檔名
  const commits = lines(git(['rev-list', range]));
  const names = new Set();
  const blobs = new Map(); // 內容編號 → [檔名, 第一次看到的提交]
  for (const c of commits) {
    const h = c.slice(0, 7);
    const [ae, ce, an, cn, ...msg] = git(['log', '-1', '--format=%ae%x00%ce%x00%an%x00%cn%x00%B', c]).split('\0');
    scan(found, msg.join('\0'), `提交 ${h} 的訊息`);
    scan(found, `${an}\n${cn}`, `提交 ${h} 的作者名`);
    for (const [who, mail] of [['作者', ae], ['提交者', ce]]) {
      if (!NOREPLY.test(mail)) found.add(`個人信箱：提交 ${h} 的${who}信箱不是 noreply`);
    }
    // 每一筆新增或改過的檔：-m 讓合併提交也逐個上層比，--root 讓第一筆也算
    const raw = git(['diff-tree', '-r', '-m', '--root', '--no-renames', '--no-commit-id', '-z', '--diff-filter=d', c]).split('\0');
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const [, mode, , oid] = raw[i].split(' ');
      const file = raw[i + 1];
      if (mode === '160000') continue; // 子模組沒有內容可看
      if (!names.has(file)) { names.add(file); scan(found, file, `提交 ${h} 的檔名 ${file}`); }
      if (!blobs.has(oid)) blobs.set(oid, [file, h]);
    }
  }
  // 4. 每一筆帶進來的內容（同樣內容只看一次）
  for (const [oid, [file, h]] of blobs) {
    scanBytes(found, git(['cat-file', 'blob', oid], { encoding: 'buffer' }), `提交 ${h} 的 ${file}`);
  }

  if (found.size) {
    console.error('紅線掃描沒過：\n' + [...found].join('\n'));
    process.exit(1);
  }
  console.log(`紅線掃描通過（看了 ${commits.length} 筆提交、${blobs.size} 份內容）`);
}
