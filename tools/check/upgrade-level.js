// 升級分級（手冊1 第 7.4 節）：一＝只影響自己那條線；二＝碰到共用的，沒動已鎖的接口；三＝地基鎖住後改或刪已鎖的接口。
// 用法：node tools/check/upgrade-level.js　看這條分支和主線的差別　｜　… <檔案 …>　只看檔名（判不出第三級的刪改，保守算）
// 工具看不出「別的編號會不會做到同一種事」「玩家看到的有沒有變」，主控取人與工具判的最高那一級，拿不準就往上一級。
'use strict';
const fs = require('fs');
const path = require('path');
const { json, overlap, changes, walk } = require('./lib.js');
const OWN = json(__dirname, 'owners.json');
const inside = (glob, file) => overlap(glob, file) && (glob.includes('*') || glob === file);

// 誰負責：寫得最細的那一條算數（packs/common/fx/** 比 packs/common/** 細）；大家都能加的檔回傳 null
function owner(file, owners = OWN.owners) {
  let best = [0, null];
  for (const [no, globs] of Object.entries(owners)) for (const g of globs) if (inside(g, file) && g.replace(/\*+/g, '').length > best[0]) best = [g.replace(/\*+/g, '').length, no];
  return best[1];
}
// LOCKED.json 的 formats（檔案格式）、public（公開接口）各有自己的比對：format/lock.js、public.js，少了改了會說是哪一格。
// 其他的認「裡面任何一個字串」：是檔案路徑就比檔名，是名稱就看它有沒有從改過的檔裡消失
function strings(v, out = new Set()) {
  if (typeof v === 'string') out.add(v);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) out.add(k); strings(x, out); }
  return out;
}
const word = (w, t) => new RegExp(`(?<![\\w$])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`).test(t);
function lockedHits(list, locked) {
  const { formats, public: api, ...rest } = locked;
  const names = strings(rest);
  const hit = [];
  for (const { file, old, now } of list) {
    if (names.has(file) && (old === undefined || (old && String(now ?? '') !== String(old)))) hit.push(`${file} 列在 LOCKED.json`);
    if (!/^(engine|packs\/common\/fx)\//.test(file) || !old) continue;
    const [a, b] = [String(old), String(now ?? '')];
    for (const n of names) if (n.length > 1 && !n.includes('/') && word(n, a) && !word(n, b)) hit.push(`${file} 少了已鎖的「${n}」`);
  }
  return hit;
}
// 用到同一個玩法零件、座位包的戰役有幾份
function usedBy(root, file) {
  const m = /^(modes|seats)\/([^/]+)\//.exec(file);
  if (!m) return 0;
  return walk(root, 'packs').filter((f) => /^packs\/(?!_fake)[^/]+\/campaigns\/[^/]+\.json$/.test(f) && JSON.stringify(json(root, f)).includes(`"${m[2]}"`)).length;
}
// list：[{ file, old, now }]，只有檔名時 old、now 是 undefined
function level(root, list) {
  const files = list.map((c) => c.file);
  const lock = path.join(root, 'engine/LOCKED.json');
  const three = fs.existsSync(lock) ? lockedHits(list.filter((c) => c.file !== 'engine/LOCKED.json'), JSON.parse(fs.readFileSync(lock, 'utf8'))) : [];
  if (fs.existsSync(lock) && files.some((f) => f.startsWith('engine/schema/'))) three.push(...require('./format/lock.js').check(root).bad);
  if (fs.existsSync(lock) && files.includes('engine/public.d.ts')) {
    const { surface, lost } = require('./public.js');
    const was = JSON.parse(fs.readFileSync(lock, 'utf8')).public;
    if (was) three.push(...lost(was, surface(fs.readFileSync(path.join(root, 'engine/public.d.ts'), 'utf8')).out));
  }
  if (three.length) return { level: 3, why: three };
  const two = [];
  for (const f of files) {
    const g = OWN.shared.find((x) => inside(x, f));
    if (g) two.push(`${f} 是共用的（${g}）`);
    else if (usedBy(root, f) >= 2) two.push(`${f} 被兩場以上用到`);
  }
  const who = new Set(files.map((f) => owner(f)).filter(Boolean));
  if (who.size > 1) two.push(`動到 ${who.size} 個編號的資料夾（${[...who].sort().join('、')}）`);
  return two.length ? { level: 2, why: two } : { level: 1, why: [`只動到${who.size ? ` ${[...who][0]} 自己` : '沒有主人'}的檔`] };
}
module.exports = { level, owner, inside };

if (require.main === module) {
  const files = process.argv.slice(2);
  const list = files.length ? files.map((file) => ({ file })) : changes(process.cwd(), null);
  const r = level(process.cwd(), list);
  console.log(`工具判第${' 一二三'[r.level]}級：\n${[...new Set(r.why)].slice(0, 20).join('\n')}\n還要人看：別的編號會不會做到同一種事？玩家看到的有沒有變？會的話至少第二級。`);
}
