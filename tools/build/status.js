// 一眼看完的狀態：寫進 status 分支的 STATUS.md（不在公開網站上）。主控沒有 GitHub 權限也讀得到：
//   git fetch origin status && git show origin/status:STATUS.md
// 用法 node tools/build/status.js <main|full|preview|models|classic> <success|failure|…> "<版本字>" "<一句說明>"
'use strict';
const fs = require('fs');
const path = require('path');
const { pushTo } = require('./push.js');

const ROWS = { main: '主線檢查', full: '每日全套檢查', preview: '試玩頁 preview/main', models: '模型放上公開網站', classic: '經典版有沒有變' };
const ICON = { success: '🟢 綠', failure: '🔴 紅', cancelled: '🟡 取消', skipped: '⚪ 略過', changed: '🟡 有變' };

// 版本字開頭的提交時間（version.js）；沒有時間的（經典版只有編號）不比先後
const day = (v) => /^\d{4}-\d\d-\d\d \d\d:\d\d/.exec(v || '')?.[0] || '';
function render(all) {
  const out = ['# 狀態（自動產生，來源是 GitHub 自動流程；不手改）', '', '| 項目 | 結果 | 看的版本 | 時間（UTC） | 說明 |', '|---|---|---|---|---|'];
  for (const [k, label] of Object.entries(ROWS)) {
    const r = all[k];
    out.push(r ? `| ${label} | ${ICON[r.result] || r.result} | ${r.version} | ${r.at} | ${r.note} |` : `| ${label} | 還沒跑過 | — | — | — |`);
  }
  out.push('', '- 主線有新的合併、主線檢查卻超過 1 小時沒更新，當成紅燈。', '- 每日全套檢查超過 48 小時沒更新，手動跑一次。', '- 試玩頁的版本落後主線、而且最近一次合併超過 1 小時，當成紅燈。', '');
  return out.join('\n');
}
function set(key, result, version, note, opt) {
  if (!ROWS[key]) throw new Error(`沒有這一項：${key}`);
  const clean = (s) => String(s || '—').replace(/[|\r\n]+/g, ' ').slice(0, 200);
  const at = `${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
  return pushTo('status', `狀態：${ROWS[key]}`, (dir) => {
    const f = path.join(dir, 'status.json');
    const all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
    // 流程的快慢不一定：舊的那一次比較晚做完，不可以蓋掉新的
    if (day(all[key]?.version) > day(version)) return;
    all[key] = { result: clean(result), version: clean(version), at, note: clean(note) };
    fs.writeFileSync(f, `${JSON.stringify(all, null, 1)}\n`);
    fs.writeFileSync(path.join(dir, 'STATUS.md'), render(all));
  }, { create: true, ...opt });
}
module.exports = { set, render };

if (require.main === module) {
  const r = set(...process.argv.slice(2, 6));
  console.log(`狀態寫好了：${r.sha}`);
}
