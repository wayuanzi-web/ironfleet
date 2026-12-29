// 查合併請求內文有沒有固定的兩行：「做法簿：…」「引擎能力：…」。不是合併請求就略過。
// 做法簿還沒建立（沒有 docs/practices/VERSION）時可以寫「不適用」；建立以後一定要寫第幾號。
// 號碼有沒有低於最低號、必照的有沒有寫，由 1-1 建立做法簿時接在這裡。
'use strict';
const fs = require('fs');
const path = require('path');

function check(body, hasBook) {
  const text = String(body || '').replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const line = (k) => text.split('\n').map((s) => s.replace(/^[\s>*\-•]+|\*+/g, '').trim()).find((s) => s.startsWith(`${k}：`))?.slice(k.length + 1).trim();
  const bad = [];
  const book = line('做法簿');
  if (!book) bad.push('少了「做法簿：第 N 號；照了：BP-…；沒照：BP-…，因為…」那一行');
  else if (/^不適用/.test(book)) { if (hasBook) bad.push('做法簿已經建立，要寫第幾號，不能只寫不適用'); }
  else if (!/^第\s*\d+\s*號/.test(book)) bad.push('「做法簿：」後面要寫「第 N 號」或「不適用」');
  else if (hasBook && !(/照了：\s*\S/.test(book) && /沒照：\s*\S/.test(book))) bad.push('做法簿那一行要寫「照了：」和「沒照：」，沒有就寫「無」');
  if (!line('引擎能力')) bad.push('少了「引擎能力：用到 CAP-…，都已做好」那一行，沒有就寫「不適用」');
  return bad;
}
module.exports = { check };

if (require.main === module) {
  const ev = process.env.GITHUB_EVENT_PATH ? JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : {};
  if (!ev.pull_request) { console.log('不是合併請求，不查內文'); process.exit(0); }
  const bad = check(ev.pull_request.body, fs.existsSync(path.join('docs', 'practices', 'VERSION')));
  if (bad.length) { console.error(`合併請求內文沒過：\n${bad.join('\n')}`); process.exit(1); }
  console.log('合併請求內文的固定兩行都在');
}
