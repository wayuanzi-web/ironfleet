// 檢查工具共用的小東西：列檔、讀 JSON、這次改了什麼。每一種檢查都交出 check(root) → { bad: [會擋的], notes: [只列出的] }
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const git = (root, ...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
const SKIP = new Set(['node_modules', '.git', 'dist', 'out']);
function walk(root, sub = '', out = []) {
  const dir = path.join(root, sub);
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = sub ? `${sub}/${e.name}` : e.name;
    if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(root, rel, out); } else out.push(rel);
  }
  return out;
}
const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');
const json = (root, f) => { try { return JSON.parse(read(root, f)); } catch (e) { throw new Error(`${f} 讀不懂：${e.message}`); } };
const line = (text, i) => text.slice(0, i).split('\n').length;
const event = () => (process.env.GITHUB_EVENT_PATH ? JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : null);

// 和主線比，這次改了哪些檔：[{ file, old, now }]，old 或 now 是 null 表示新增或刪掉。now 一律讀硬碟上的
// 合併請求：流程先把分支併進最新主線（tools/build/merged.js），那一筆的第一個上層就是主線；沒併的用事件裡的起點。在對話線的機器上用 origin/main，連還沒提交的一起算；推到主線、排程時回傳 null（合併請求那時已經查過）
function changes(root, ev = event()) {
  if (ev && !ev.pull_request) return null;
  const parents = git(root, 'log', '-1', '--format=%P').trim().split(' ');
  const merged = ev && parents.length === 2 && parents[1] === ev.pull_request.head?.sha;
  const base = merged ? parents[0] : git(root, 'merge-base', ev ? ev.pull_request.base.sha : 'origin/main', 'HEAD').trim();
  const files = new Set([
    ...git(root, 'diff', '--name-only', '--no-renames', '-z', base).split('\0'),
    ...git(root, 'ls-files', '-o', '--exclude-standard', '-z').split('\0'),
  ].filter(Boolean));
  return [...files].map((file) => {
    let old = null;
    try { old = execFileSync('git', ['show', `${base}:${file}`], { cwd: root, maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* 新增的 */ }
    const f = path.join(root, file);
    return { file, old, now: fs.existsSync(f) ? fs.readFileSync(f) : null };
  });
}
// 資料夾對萬用字元：一段一段比，* 是一段、** 是後面全部。兩邊有可能碰到同一個檔就算重疊
function overlap(glob, dir) {
  const segs = (s) => s.replace(/^\.?\//, '').split('/').filter(Boolean);
  const one = (g, d) => {
    for (let i = 0; i < g.length && i < d.length; i++) {
      if (g[i] === '**' || d[i] === '**') return true;
      if (g[i] !== '*' && d[i] !== '*' && !new RegExp(`^${g[i].replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(d[i])) return false;
    }
    return true;
  };
  const d = segs(dir);
  // 做法簿的「適用」可以省略 packs/<戰區>/，例如 models/sea/**
  return one(segs(glob), d) || (d[0] === 'packs' && !/^packs\//.test(glob) && one(['packs', '*', ...segs(glob)], d));
}
module.exports = { git, walk, read, json, line, event, changes, overlap };
