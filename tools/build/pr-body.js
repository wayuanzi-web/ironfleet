// 查合併請求內文有沒有固定的兩行：「做法簿：…」「引擎能力：…」。不是合併請求就略過。
// 做法簿還沒建立（沒有 docs/practices/VERSION）時可以寫「不適用」；建立以後一定要寫第幾號。
// 建立以後還查：號碼有沒有低於最低號、這次改到的檔屬於哪幾條必照、有沒有都寫到（規則在 practices.js）。
'use strict';
const fs = require('fs');
const practices = require('./practices.js');
const { changes } = require('../check/lib.js');

// book、files：做法簿整本與這次改到的檔；沒給就只看格式
function check(body, hasBook, book, files = []) {
  const text = String(body || '').replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const line = (k) => text.split('\n').map((s) => s.replace(/^[\s>*\-•]+|\*+/g, '').trim()).find((s) => s.startsWith(`${k}：`))?.slice(k.length + 1).trim();
  const bad = [];
  const said = line('做法簿');
  if (!said) bad.push('少了「做法簿：第 N 號；照了：BP-…；沒照：BP-…，因為…」那一行');
  else if (/^不適用/.test(said)) { if (hasBook) bad.push('做法簿已經建立，要寫第幾號，不能只寫不適用'); }
  else if (!/^第\s*\d+\s*號/.test(said)) bad.push('「做法簿：」後面要寫「第 N 號」或「不適用」');
  else if (hasBook && !(/照了：\s*\S/.test(said) && /沒照：\s*\S/.test(said))) bad.push('做法簿那一行要寫「照了：」和「沒照：」，沒有就寫「無」');
  else if (book) bad.push(...practices.line(said, book, files));
  if (!line('引擎能力')) bad.push('少了「引擎能力：用到 CAP-…，都已做好」那一行，沒有就寫「不適用」');
  return bad;
}
module.exports = { check };

if (require.main === module) {
  const ev = process.env.GITHUB_EVENT_PATH ? JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : {};
  if (!ev.pull_request) { console.log('不是合併請求，不查內文'); process.exit(0); }
  const book = practices.book(process.cwd());
  const bad = check(ev.pull_request.body, Boolean(book), book, changes(process.cwd(), ev).map((c) => c.file));
  if (bad.length) { console.error(`合併請求內文沒過：\n${bad.join('\n')}`); process.exit(1); }
  console.log('合併請求內文的固定兩行都在');
}
