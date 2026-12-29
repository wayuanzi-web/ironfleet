// 做法簿 docs/practices/ 的核對與目錄。一條一個檔 BP-類別-三碼.md；VERSION 是第幾號，MIN 是合併請求最低要照第幾號。
// 用法：node tools/build/practices.js　　　　核對（npm run check 會跑）：格式、目錄、號碼，再把生效那幾條的「自動檢查」各跑一次
//       node tools/build/practices.js --write　重新產生 INDEX.md
//       node tools/build/practices.js --for 01　這個編號的資料夾要照哪幾條
// 合併請求內文那一行（照了、沒照）由 pr-body.js 用這裡的 due()、line() 查。怎麼改做法簿：docs/upgrades/README.md
'use strict';
const fs = require('fs');
const path = require('path');
const { practices, match } = require('../new-task.js');
const { changes, read, json } = require('../check/lib.js');
const { inside } = require('../check/upgrade-level.js');

const DIR = 'docs/practices';
const KINDS = { MODEL: '模型', AIR: '空戰', SHIP: '水面艦', SUB: '潛艦', LAND: '陸戰', CORE: '引擎核心', LOOK: '畫面與聲音', SCENE: '戰場場景', FX: '爆炸與特效', PAD: '操控與介面', DATA: '戰役與資料', TEST: '測試', FLOW: '流程' };
const NAME = /^BP-([A-Z]+)-(\d{3})$/;
const SELF = '只能靠人看';
const FORM = {
  一句話: [/\S/, '一句話'], 狀態: [/^(生效|已撤回|已被取代：BP-[A-Z]+-\d{3})$/, '「生效」「已撤回」或「已被取代：BP-…」'], 必照: [/^[是否]$/, '是或否'], 適用: [/\S/, '資料夾'],
  生效日期: [/^\d{4}-\d{2}-\d{2}$/, '年-月-日'], 生效提交: [/^([0-9a-f]{40}|#[1-9]\d*)$/, '40 碼，或「#合併請求編號」'], 做法簿第幾號起: [/^[1-9]\d*$/, '數字'],
  升級時機: [/^(立刻|這一段做完|下一件才用)$/, '立刻、這一段做完、下一件才用'], 自動檢查: [/\S/, `檢查程式的路徑，或「${SELF}」`], 來自: [/\S/, '提案或手冊哪一節'],
};
const PARTS = ['怎麼做', '為什麼比較好', '不適用的情況', '怎麼看得出沒照做', '取代了哪一條'];

const num = (root, f) => { const t = fs.existsSync(path.join(root, DIR, f)) ? read(root, `${DIR}/${f}`).trim() : ''; return /^[1-9]\d*$/.test(t) ? Number(t) : null; };
// 整本：{ no 第幾號, min 最低號, list }。還沒建立是 null
function book(root) {
  if (!fs.existsSync(path.join(root, DIR, 'VERSION'))) return null;
  const { list } = practices(root);
  const files = fs.readdirSync(path.join(root, DIR)).filter((f) => /^BP-[A-Z]+-\d{3}\.md$/.test(f)).sort(); // 和 practices() 同一個順序
  for (const [i, p] of list.entries()) {
    p.name = files[i].replace('.md', '');
    const head = /^---\n([^]*?)\n---/.exec(read(root, `${DIR}/${files[i]}`))[1];
    p.head = Object.fromEntries(head.split('\n').map((l) => /^([^:：]+)[:：]\s*(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1].trim(), m[2].trim()]));
    p.since = Number(p.head.做法簿第幾號起);
  }
  return { no: num(root, 'VERSION'), min: num(root, 'MIN'), list };
}
function index({ no, min, list }) {
  const cell = (s) => String(s).replace(/\|/g, '\\|');
  return [`# 做法簿：第 ${no} 號`, '', '自動產生，來源是同資料夾的 `BP-*.md`。不手改；改完跑 `node tools/build/practices.js --write`。', '',
    '- 開工先找「適用」碰到自己資料夾的，打開那幾條看。「必照」不照要寫理由並經主控同意，「建議」不用。',
    `- 合併請求內文寫一行：\`做法簿：第 ${no} 號；照了：BP-…；沒照：BP-…，因為…\`。最低可以寫第 ${min} 號。`,
    '- 有更好的做法，不直接改這裡，寫提案：[docs/upgrades/README.md](../upgrades/README.md)。', '',
    '| 編號 | 一句話 | 適用 | 必照 | 生效日期 | 狀態 |', '|---|---|---|---|---|---|',
    ...list.map((p) => `| [${p.id}](${p.id}.md) | ${cell(p.say)} | ${p.globs.map((g) => `\`${g}\``).join('、')} | ${p.must ? '必照' : '建議'} | ${p.head.生效日期} | ${p.state} |`), ''].join('\n');
}
// 這次改到的檔，照第 no 號要照哪幾條（只算必照、還生效的）
const due = (list, files, no) => list.filter((p) => p.must && p.state === '生效' && p.since <= no && p.globs.some((g) => files.some((f) => inside(g, f)))).map((p) => p.id);
// 合併請求那一行：text 是「做法簿：」後面的字
function line(text, { no, min, list }, files) {
  const bad = [];
  const n = Number(/^第\s*(\d+)\s*號/.exec(text)?.[1]);
  if (n > no) bad.push(`做法簿只到第 ${no} 號，寫成第 ${n} 號`);
  if (n < min) bad.push(`做法簿第 ${n} 號太舊，最低要照第 ${min} 號。看 ${DIR}/INDEX.md 換完再改這一行`);
  const cut = text.indexOf('沒照：');
  const [did, not] = [text.slice(0, cut), text.slice(cut)].map((s) => new Set(s.match(/BP-[A-Z]+-\d+/g)));
  const known = new Set(list.map((p) => p.id));
  for (const id of new Set([...did, ...not])) if (!known.has(id)) bad.push(`做法簿沒有 ${id}`);
  for (const id of did) if (not.has(id)) bad.push(`${id} 同時寫在照了和沒照`);
  if (not.size && !/因為\s*\S/.test(not.size ? text.slice(cut) : '')) bad.push('沒照的要寫「因為…」');
  const miss = due(list, files, n).filter((id) => !did.has(id) && !not.has(id));
  if (miss.length) bad.push(`這次改到的檔要照 ${miss.join('、')}（必照），寫進「照了」；沒照的寫進「沒照」加理由`);
  return bad;
}

function form(root, p) {
  const f = `${DIR}/${p.name}.md`;
  const bad = [];
  const m = NAME.exec(p.name);
  if (!m || !KINDS[m[1]]) bad.push(`${f}：編號要是 BP-類別-三碼，類別只有 ${Object.keys(KINDS).join(' ')}`);
  if (p.head.id !== p.name) bad.push(`${f}：id 和檔名不同`);
  for (const [k, [re, want]] of Object.entries(FORM)) if (!re.test(p.head[k] || '')) bad.push(`${f}：「${k}」要寫${want}`);
  for (const h of PARTS) if (!new RegExp(`^${h}：\\s*\\S`, 'm').test(p.body)) bad.push(`${f}：少了「${h}：」那一段`);
  return bad;
}
function run(root, p) { // 「自動檢查」真的跑一次。測試檔由 npm run check 的測試那一步、或 check:models 跑，這裡只看它在不在
  const f = p.head.自動檢查;
  if (f === SELF) return [];
  if (!f || !fs.existsSync(path.join(root, f))) return [`${p.id}：找不到自動檢查 ${f}`];
  if (/\.test\.m?js$/.test(f)) return [];
  const m = require(path.resolve(root, f));
  if (typeof m.check !== 'function') return [`${p.id}：${f} 沒有匯出 check(root)`];
  return m.check(root).bad.map((s) => `${p.id}：${s}`);
}
function check(root, list = changes(root)) {
  const at = (s) => `做法簿：${s}`;
  let b;
  try { b = book(root); } catch (e) { return { bad: [at(e.message)], notes: [] }; }
  if (!b) return { bad: [at('找不到 docs/practices/VERSION')], notes: [] };
  const bad = [];
  if (!b.no) bad.push('VERSION 只能是一個數字，從 1 起');
  if (!b.min || b.min > b.no) bad.push('MIN（最低號）要是 1 到現在的第幾號');
  for (const f of fs.readdirSync(path.join(root, DIR))) if (!['INDEX.md', 'VERSION', 'MIN'].includes(f) && !NAME.test(f.replace(/\.md$/, ''))) bad.push(`${DIR}/${f} 不該在這裡，做法一條一個檔，叫 BP-類別-三碼.md`);
  const ids = new Set(b.list.map((p) => p.id));
  for (const p of b.list) {
    const flaw = form(root, p);
    bad.push(...flaw);
    if (p.since > b.no) bad.push(`${p.id}：第 ${p.since} 號起，可是做法簿才第 ${b.no} 號`);
    const to = /BP-.*/.exec(p.state)?.[0];
    if (to && !ids.has(to)) bad.push(`${p.id}：說被 ${to} 取代，找不到那一條`);
    if (p.state === '生效' && !flaw.length) bad.push(...run(root, p));
  }
  const idx = path.join(root, DIR, 'INDEX.md');
  if (!bad.length && (!fs.existsSync(idx) || read(root, `${DIR}/INDEX.md`) !== index(b))) bad.push('INDEX.md 和各條不同，跑 node tools/build/practices.js --write');
  // 和主線比：改了任何一條，號碼就要加；號碼只往前走；不刪檔
  const mine = (list || []).filter((c) => c.file.startsWith(`${DIR}/`));
  const was = (f) => { const c = mine.find((x) => x.file === `${DIR}/${f}`); return c ? (c.old === null ? null : Number(String(c.old))) : undefined; };
  const [v, m] = [was('VERSION'), was('MIN')];
  const moved = mine.filter((c) => NAME.test(path.basename(c.file, '.md')));
  for (const c of moved) if (c.now === null) bad.push(`${c.file} 刪掉了。不用的標「已撤回」，不刪`);
  if (moved.length && !(v === null || v < b.no)) bad.push('改了做法就要把 VERSION 加 1');
  if (typeof v === 'number' && v > b.no) bad.push('VERSION 只准往前走');
  if (typeof m === 'number' && m > b.min) bad.push('MIN 只准往前走');
  return { bad: bad.map(at), notes: [] };
}
module.exports = { check, book, index, due, line };

if (require.main === module) {
  const lane = process.argv[process.argv.indexOf('--for') + 1];
  if (process.argv.includes('--for')) {
    const dirs = json(process.cwd(), 'tools/check/owners.json').owners[lane];
    if (!dirs) { console.error('--for 後面寫編號，例如 01'); process.exit(1); }
    for (const p of match(book(process.cwd()).list, dirs)) console.log(`${p.id}　${p.must ? '必照' : '建議'}　${p.say}`);
  } else if (process.argv.includes('--write')) { const b = book(process.cwd()); fs.writeFileSync(path.join(DIR, 'INDEX.md'), index(b)); console.log(`目錄寫好了：第 ${b.no} 號，${b.list.length} 條`); } else require('../check/run.js').finish('做法簿', check(process.cwd()));
}
