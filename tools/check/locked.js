// 鎖住與公開的名單（手冊5「敏感場次的鎖定」）：
// locked.json 上的場，戰役檔的 tier 一定是 locked；public.json 只列得進做完而且 tier 是 public 的兵器；兩份名單不可以重疊。
// 名單只准加不准拿掉：0-9c 做好以前沒有工具守，審核者與主控合併時看。頁面上有沒有露出，由 publish.js 在推之前掃。
'use strict';
const path = require('path').posix;
const { walk, json } = require('./lib.js');
const hidden = require('./hidden.js');

function campaigns(root) {
  return walk(root, 'packs').map((f) => [f, /^packs\/([^/]+)\/campaigns\/([^/]+)\.json$/.exec(f)]).filter(([, m]) => m && m[1] !== '_fake')
    .map(([file, m]) => ({ file, zone: m[1], id: m[2], code: `${m[1]}.${m[2]}`, data: json(root, file) }));
}
function check(root, { list = hidden.load(), open = json(__dirname, 'public.json').released } = {}) {
  const bad = hidden.listProblems(list);
  const all = campaigns(root);
  const byCode = new Map(all.map((c) => [c.code, c]));
  for (const { file, zone, id, code, data } of all) {
    const on = Boolean(list.campaigns[code]);
    if (!['public', 'preview', 'locked'].includes(data.tier)) bad.push(`名單：${file} 的 tier 要是 public、preview、locked 其中一個`);
    if (on && data.tier !== 'locked') bad.push(`名單：${file} 在鎖住名單上，tier 不是 locked`);
    if (!on && data.tier === 'locked') bad.push(`名單：${file} 的 tier 是 locked，但 locked.json 沒有它`);
    if (data.tier === 'public' && !open.some((x) => x.startsWith(`${code}/`))) bad.push(`名單：${file} 的 tier 是 public，但 public.json 沒有它`);
    if (data.id && ![id, code].includes(data.id)) bad.push(`名單：${file} 的 id 和檔名不同`);
    if (!on) continue;
    // 真的標題寫出來以後也要進雜湊名單，不然頁面露出時抓不到
    for (const f of walk(root, `packs/${zone}/lang`).filter((x) => path.basename(x) === `${id}.json`)) {
      const titles = Object.entries(json(root, f)).filter(([k, v]) => /(^|\.)title(@\w+)?$/.test(k) && typeof v === 'string').map(([, v]) => v);
      if (!titles.length) bad.push(`名單：${f} 找不到標題（代號結尾是 title 的那一句），沒辦法確認有沒有進雜湊名單`);
      if (titles.some((t) => !hidden.findTitles(t, list).has(code))) bad.push(`名單：${f} 的標題還沒進 locked.json，跑 node tools/check/hidden.js add ${code}`);
    }
  }
  const seen = new Set();
  for (const x of open) {
    const m = /^([a-z0-9_]+\.[a-z0-9-]+)\/([^/]+)\/(historic|breakthrough)$/.exec(x);
    if (!m) { bad.push(`名單：public.json 的「${x}」要寫成 戰役代號/場次/兵器`); continue; }
    if (seen.has(x)) bad.push(`名單：public.json 的「${x}」重複`);
    seen.add(x);
    if (list.campaigns[m[1]]) bad.push(`名單：public.json 列了鎖住的場（第 ${Object.keys(list.campaigns).indexOf(m[1]) + 1} 場）`);
    const c = byCode.get(m[1]);
    if (!c) bad.push(`名單：public.json 的 ${m[1]} 找不到戰役檔`);
    else {
      if (c.data.tier !== 'public') bad.push(`名單：${m[1]} 在 public.json，但 tier 是 ${c.data.tier}`);
      if (c.data.status?.[m[2]]?.[m[3]] !== 'done') bad.push(`名單：${x} 還沒做完（status 不是 done），不可以公開`);
    }
  }
  return { bad, notes: [] };
}
module.exports = { check, campaigns };
