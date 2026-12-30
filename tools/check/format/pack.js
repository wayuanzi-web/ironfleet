// 拿一個 repo 資料夾，回答「這個檔是哪一種」「它有哪些錯」。規則都在 engine/schema/，這裡只負責讀檔與湊齊旁邊的檔。
'use strict';
const fs = require('fs');
const path = require('path');
const { walk } = require('../lib.js');
const { checkCampaign } = require('../../../engine/schema/campaign.js');
const { checkFile, unsourced } = require('../../../engine/schema/checks/files.js');
const { makeLibrary, applyOverrides, checkOverrides } = require('../../../engine/schema/load.js');
const { upgrade } = require('../../../engine/schema/migrate.js');
const hidden = require('../hidden.js');
const { unitOf } = require('../../../engine/schema/run.js');
const { blocks, makeReport } = require('../../../engine/schema/report.js');
const { reach } = require('../../../engine/schema/reach.js');
const { checkLang, checkPair, checkUsed, unused, starIds, parse, widthOf } = require('../../../engine/schema/lang.js');
const { TODO } = require('../../../engine/schema/tables/lang.js');
const { used, ready } = require('../caps.js');
const { tryout } = require('./tryout.js');
const SPECIAL = require('./settings.json');
const { released } = require('../public.json');

const KINDS = [
  [/^packs\/([^/]+)\/campaigns\/([^/]+)\.json$/, 'campaign'], [/^packs\/([^/]+)\/overrides\/([^/]+)\.json$/, 'overrides'],
  [/^packs\/([^/]+)\/units\/([^/]+)\/(unit|weapon|hull|sink)\.json$/, null], [/^packs\/([^/]+)\/terrain\/([^/]+)\/(terrain|anchors)\.json$/, null],
  [/^packs\/([^/]+)\/(pack)\.json$/, 'pack'], [/^packs\/([^/]+)\/(timeline)\.json$/, 'timeline'],
  [/^packs\/(common)\/rules\/(ground|score|ammo)\.json$/, null], [/^packs\/(common)\/rules\/(sink)\.json$/, 'sink-kinds'], [/^packs\/([^/]+)\/rules\/([^/]+)\.json$/, 'rules'],
  [/^packs\/(common|_fake)\/fx\/([^/]+)\/fx\.json$/, 'fx'], [/^(modes)\/([^/]+)\/mode\.json$/, 'mode'], [/^packs\/(_fake)\/modes\/([^/]+)\/mode\.json$/, 'mode'],
  [/^packs\/([^/]+)\/lang\/([^/]+)\/[^/]+\.json$/, 'lang'], [/^packs\/([^/]+)\/units\/[^/]+\/text\.([^/]+)\.json$/, 'lang'],
];
/** 檔案路徑 → { format, pack, name }；不歸這裡管的回傳 null */
function kindOf(file) {
  for (const [re, format] of KINDS) {
    const m = re.exec(file);
    if (m) return { format: format ?? m[3] ?? m[2], pack: m[1], name: m[2] };
  }
  return null;
}
const own = (id) => id.split('.').pop();

/** over：檔案路徑 → 內容，代替磁碟上的那一份（錯誤樣本、替換表用）；null＝當作沒有這個檔 */
function open(root, { over = {} } = {}) {
  const cache = new Map();
  const errors = [];
  const read = (f) => {
    if (Object.hasOwn(over, f)) return over[f] ?? undefined;
    if (!cache.has(f)) {
      let j;
      const p = path.join(root, f);
      if (fs.existsSync(p)) { try { j = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { errors.push([f, e.message]); } }
      cache.set(f, j);
    }
    return cache.get(f);
  };
  const files = [...new Set([...walk(root, 'packs'), ...walk(root, 'modes'), ...Object.keys(over)])].filter((f) => over[f] !== null);
  const packs = [...new Set(files.map((f) => /^packs\/([^/]+)\//.exec(f)?.[1]).filter(Boolean))];
  const engine = fs.existsSync(path.join(root, 'engine/VERSION')) ? fs.readFileSync(path.join(root, 'engine/VERSION'), 'utf8').trim() : null;
  const campaigns = files.filter((f) => kindOf(f)?.format === 'campaign');
  // 語言檔第一段准寫的戰役：代號裡的幾段照順序挑，midway-1942 可以寫 midway
  const shortOf = (head) => campaigns.some((f) => { const w = own(kindOf(f).name).split('-'); return head.split('-').every((x) => w.includes(x)); });
  const world = {
    root, files, read, errors, packs, campaigns, engine,
    library(pack, rules) {
      return {
        ...makeLibrary(read, { pack, others: packs, rules }), special: SPECIAL,
        pack: (id) => packs.includes(id),
        // "戰役/場次"：戰役在自己的包找。沒有就是 null
        scene(name) {
          const [id, scene] = name.split('/');
          const j = read(`packs/${pack}/campaigns/${id}.json`);
          const cs = j?.chains?.filter((c) => c.scene === scene);
          if (!cs?.length) return null;
          // 假的包不發佈，沒有公開名單可以對
          const open = read(`packs/${pack}/pack.json`)?.fake ? undefined : released.some((x) => x.startsWith(`${pack}.${id}/${scene}/`));
          const arms = [...new Set(cs.flatMap((c) => c.arms))];
          // 第一段選得到、這種兵器也有它的機種的
          const rolesOf = Object.fromEntries(arms.map((a) => [a, [...new Set(cs.filter((c) => c.arms.includes(a)).flatMap((c) => c.steps.find((s) => s.seg)?.roles ?? []))].filter((r) => fielded(j, cs, a, r))]));
          return { tier: j.tier, open, roles: [...new Set(cs.flatMap((c) => c.steps.flatMap((s) => s.roles ?? [])))], arms, rolesOf };
        },
      };
    },
    /** 找字的順序：這一場自己的檔、同包、共用。units 的字放在每個兵器自己的資料夾 */
    texts(pack, lang, only) {
      const mine = files.filter((f) => { const k = kindOf(f); return k?.format === 'lang' && k.name === lang && (k.pack === pack || k.pack === 'common'); });
      const of = (p) => mine.filter((f) => kindOf(f).pack === p);
      return [...only.filter((f) => files.includes(f)), ...of(pack), ...of('common')].map(read).filter(Boolean);
    },
    langs(pack) { return [...new Set(files.filter((f) => kindOf(f)?.format === 'lang' && kindOf(f).pack === pack).map((f) => kindOf(f).name))]; },
    isCampaign: shortOf,
  };
  return world;
}
/** 這種兵器在這幾條鏈的第一段，有沒有這個角色開的機種 */
const fielded = (j, cs, a, r) => cs.some((c) => { const S = j.segments?.find((x) => x.id === c.steps.find((s) => s.seg)?.seg); return S && c.arms.includes(a) && unitOf(j, S, a, r); });
/** 要過完整檢查的：公開的，或有任何一種兵器已經整合、做完。其他的還在寫，full 只提醒 */
const firm = (j) => j?.tier === 'public' || Object.values(j?.status ?? {}).some((s) => Object.values(s ?? {}).some((x) => x === 'trial' || x === 'done'));

function campaign(w, file, k, j) {
  const lib = w.library(k.pack, Array.isArray(j.rules) ? j.rules : []);
  const now = upgrade('campaign', j).file;
  const r = checkCampaign(now, lib);
  const { report } = r;
  if (typeof now.id === 'string' && ![k.name, `${k.pack}.${k.name}`].includes(now.id)) report.bad('id', `要和檔名同名：${k.pack}.${k.name}`);
  if (now.tier === 'locked') hiddenText(w, k, now, report);
  // 格子本身還有錯，先改那些：下面幾項要整份看得懂才查得了
  if (report.count('bad')) return { ...r, firm: firm(now), lib, file: now };
  const files = text(w, k, r, [`packs/${k.pack}/lang/zh-TW/${now.text}.json`]);
  stars(now, files, report);
  pickedWords(now, files, report);
  pageWords(now, files, r);
  if (now.tier === 'public') facts(w, file, report);
  // 指到的東西都在了，才組得起來
  if (!blocks(report.list).length) for (const x of tryout(now, w.read, `${k.pack}.${k.name}`, w.packs)) report.bad(x.path, x.say);
  const path2 = `packs/${k.pack}/overrides/${k.name}.json`;
  const table = w.read(path2);
  if (table) {
    const t = checkFile('overrides', table, lib, { name: k.name }).report;
    const usedAt = (terrain) => new Set(now.segments.filter((S) => S.world?.terrain === terrain).flatMap((S) => JSON.stringify(S).match(/"@[a-z]+_[a-z0-9_-]+"/g) ?? []).map((s) => s.slice(2, -1)).filter((n) => !n.startsWith('tide_')));
    for (const id of Object.keys(table.text ?? {})) if (!files.some((f) => f[id] !== undefined)) t.bad(`text.${id}`, '語言檔沒有這一句，換不到');
    if (!t.count('bad')) checkOverrides(table, now, lib, usedAt, t);
    report.put(t.list.map((x) => ({ ...x, path: `（替換表）${x.path}` })));
    // 套上去以後再跑一次完整檢查：原檔本來就有的不重講
    const said = new Set(report.list.map((x) => x.say));
    if (!t.count('bad')) report.put(checkCampaign(applyOverrides(now, { ...table, on: true }), lib).report.list.filter((x) => x.level !== 'info' && !said.has(x.say)).map((x) => ({ ...x, path: `（換過以後）${x.path}` })));
  }
  return { ...r, firm: firm(now), lib, file: now };
}
/** 鎖住的場：標題只准放在和代號同名的語言檔。標題有沒有進雜湊名單（locked.js）是照檔名去看的，放別處就看不到 */
function hiddenText(w, k, j, report) {
  if (j.text !== k.name) report.bad('text', `鎖住的場，語言檔名一定要和代號相同（${k.name}），現在是 ${j.text}；不同的話，標題就查不到有沒有藏好`);
  const mine = (id) => [k.name, j.text].some((n) => id === `${n}.title` || id.startsWith(`${n}.title@`));
  for (const f of w.files) {
    const o = kindOf(f);
    if (o?.format !== 'lang' || path.posix.basename(f) === `${k.name}.json`) continue;
    if (Object.keys(w.read(f) ?? {}).some(mine)) report.bad('text', `鎖住的場，標題只准放在 ${k.name}.json，${f} 裡也有`);
  }
}
/** 公開的場：用到的兵器、武器，每個數字要有出處或列成假設 */
function facts(w, file, report) {
  for (const f of filesOf(w, file)) {
    if (!/\/(unit|weapon)\.json$/.test(f)) continue;
    const { missing } = unsourced(w.read(f));
    if (missing.length) report.full('tier', `公開的場用到 ${f}，還有數字沒標出處，也沒列成假設：${missing.join('、')}`);
  }
}
/** 天氣、時間那三句的長度：按鈕、報紙、簡報的位置是固定的（docs/plans/06-weather.md 第 2.1 節） */
const PICKED_MAX = { text: 4, word: 8, brief: 24 };
function pickedWords(j, files, report) {
  for (const v of j.variants ?? []) if (v.set === 'weather' || v.set === 'time') for (const [k, max] of Object.entries(PICKED_MAX)) {
    const s = files.find((f) => typeof f[v[k]] === 'string')?.[v[k]];
    if (s && widthOf(s) > max) report.bad(`variants.${v.id}.${k}`, `「${s}」太長：約 ${+widthOf(s).toFixed(1)} 個字，上限 ${max}`);
  }
}
/** 戰役頁那三句：<語言檔名>.who、.goal、.care。缺了只列出；寫了就要一行、手機讀得完 */
const PAGE = { who: '你是誰', goal: '要做什麼', care: '小心什麼' };
const PAGE_MAX = 24;
function pageWords(j, files, { report, texts }) {
  for (const [k, what] of Object.entries(PAGE)) {
    const id = `${j.text}.${k}`;
    const s = files.find((f) => typeof f[id] === 'string')?.[id];
    texts.set(id, 'text');
    if (s === undefined) report.info('text', `語言檔沒有 ${id}，戰役頁「${what}」那一句`);
    else if (s.startsWith(TODO)) report.info('text', `${id} 那一句還是「${TODO}」`);
    else if (s.includes('\n') || widthOf(s) > PAGE_MAX) report.bad('text', `${id} 要一行、${PAGE_MAX} 個字以內，現在約 ${+widthOf(s).toFixed(1)} 個字`);
  }
}
/** 每顆星要有一句說明。代號照 starIds，戰役檔不用寫；共用的那一句只有條件都一樣時能用 */
function stars(j, files, report) {
  const have = (id) => files.some((f) => f[id] !== undefined);
  const goals = [...(j.chains ?? []).map((c) => [c.id, `chains.${c.id}.goal`, c.goal]), ...(j.segments ?? []).flatMap((S) => Object.entries(S.roles ?? {}).map(([r, R]) => [`${S.id}.${r}`, `segments.${S.id}.roles.${r}.goal`, R.goal]))];
  const shared = new Map();
  for (const [at, path, g] of goals) for (const [slot, v] of Object.entries(g ?? {})) (Array.isArray(v?.stars) ? v.stars : []).forEach((when, i) => {
    const [own1, all] = starIds(j.text, at, slot, i + 1);
    if (have(own1)) return;
    const p = `${path}.${slot}.stars.${i}`;
    if (!have(all)) { report.full(p, `語言檔沒有這顆星的說明：${all}，或只給這裡用的 ${own1}`); return; }
    const said = JSON.stringify(when);
    if (!shared.has(all)) shared.set(all, [said, p]);
    else if (shared.get(all)[0] !== said) report.full(p, `條件和 ${shared.get(all)[1]} 不同，不能共用 ${all} 那一句；另寫 ${own1}`);
  });
}
function text(w, k, r, only) {
  const files = w.texts(k.pack, 'zh-TW', only);
  if (r.texts.size) r.report.put(checkUsed(r.texts, files).list);
  return files;
}
/** 一個語言檔：代號與長度、和 zh-TW 對、多餘的列出。used＝這個包所有檔用到的代號，沒算就不列 */
function lang(w, file, k, j, used) {
  const report = checkLang(j, { known: w.isCampaign });
  if (k.name !== 'zh-TW') report.put(checkPair(w.read(file.replace(`/${k.name}/`, '/zh-TW/').replace(`text.${k.name}.`, 'text.zh-TW.')) ?? {}, j).list);
  const files = w.texts(k.pack, 'zh-TW', []);
  for (const [id, s] of Object.entries(j)) for (const x of typeof s === 'string' ? parse(s) : []) {
    const need = x.kind === 'key' ? `key.${x.name}` : x.kind === 'at' ? `ui.at.${x.name}` : null;
    if (need && !files.some((f) => f[need] !== undefined)) report.full(id, `裡面的 {${x.kind}:${x.name}} 找不到 ${need}`);
  }
  // 過場卡最容易提到旁邊那一場：進 repo 以前就掃，不等到推網站
  const names = hidden.load();
  for (const [id, s] of Object.entries(j)) if (id.startsWith('line.card.') && typeof s === 'string') for (const code of new Set([...hidden.findTitles(s, names), ...hidden.findCodes(s, names)])) report.bad(id, `這一句露出鎖住的場（名單第 ${Object.keys(names.campaigns).indexOf(code) + 1} 場）`);
  // 同一句寫在兩個檔：後面改了一邊，另一邊還是舊的
  for (const f of w.files) {
    const o = f < file && kindOf(f);
    if (o && o.format === 'lang' && o.pack === k.pack && o.name === k.name) for (const id of Object.keys(w.read(f) ?? {})) if (Object.hasOwn(j, id)) report.bad(id, `${f} 也寫了這一句`);
  }
  // 有第二種語言的包，中文有的檔那種語言也要有；檔裡的每一句由上面的 checkPair 對
  if (k.name === 'zh-TW') for (const other of w.langs(k.pack)) {
    const twin = file.replace('/zh-TW/', `/${other}/`).replace('text.zh-TW.', `text.${other}.`);
    if (!w.files.includes(twin)) report.full('', `${other} 少了這一整個檔：${twin}`);
  }
  // 共用句可以分在好幾個檔，都在 lang/ 底下；寫在某個兵器自己的文字檔不算
  if (k.pack === 'common' && k.name === 'zh-TW' && Object.keys(j).some((id) => id.startsWith('why.'))) report.put(checkUsed(new Map(), [j, ...w.files.filter((f) => f.startsWith('packs/common/lang/zh-TW/')).map(w.read)], { why: true }).list);
  if (used && k.pack !== 'common') { const l = unused(j, used); if (l.length) report.info('', `沒有人用到：${l.slice(0, 12).join('、')}${l.length > 12 ? `…共 ${l.length} 句` : ''}`); }
  return { report, texts: new Map(), refs: new Map(), firm: true };
}
/** 時間線的訊息不印鎖住的場的代號，連寫錯格式、寫在不該寫的格子裡的也遮掉：檢查的紀錄是公開的 */
function maskLocked(w, pack, report) {
  const mine = w.files.filter((f) => kindOf(f)?.format === 'campaign' && kindOf(f).pack === pack && w.read(f)?.tier === 'locked').map((f) => kindOf(f).name);
  const ids = [...new Set([...mine, ...Object.keys(hidden.load().campaigns).filter((x) => x.startsWith(`${pack}.`)).map((x) => x.slice(pack.length + 1))])].sort((a, b) => b.length - a.length);
  for (const x of report.list) for (const k of ['path', 'say']) x[k] = ids.reduce((s, id) => s.replaceAll(id, '（鎖住的）'), x[k]);
}
/** 查一個檔。回傳 { report, texts, refs, firm, … }；不歸這裡管的回傳 null */
function checkOne(w, file, used) {
  const k = kindOf(file);
  if (!k) return null;
  const j = w.read(file);
  if (j === undefined) { const report = makeReport(); report.bad('', `讀不懂：${w.errors.find(([f]) => f === file)?.[1] ?? '沒有這個檔'}`); return { report, texts: new Map(), refs: new Map(), firm: true }; }
  if (k.format === 'lang') return lang(w, file, k, j, used);
  if (k.format === 'campaign') return campaign(w, file, k, j);
  const dir = path.posix.dirname(file);
  const near = (n) => (n === k.format ? undefined : w.read(`${dir}/${n}.json`));
  const by = { name: k.name, unit: near('unit') ?? near('weapon'), hull: near('hull'), sink: near('sink'), terrain: near('terrain'), ground: w.read('packs/common/rules/ground.json'), engine: w.engine };
  if (['pack', 'timeline'].includes(k.format)) by.name = k.pack;
  const r = checkFile(k.format, upgrade(k.format, j).file, w.library(k.pack === 'modes' ? 'common' : k.pack), by);
  text(w, k, r, []);
  if (k.format === 'timeline') maskLocked(w, k.pack, r.report);
  return { ...r, firm: true };
}
/** 一場戰役（或一個兵器、武器）連同它用得到的檔：檔案路徑。要收哪些和開場的包同一個答案（engine/schema/reach.js） */
function filesOf(w, file) {
  const k = kindOf(file);
  const j = w.read(file);
  if (!k || j === undefined) return [];
  return [file, ...(['campaign', 'unit', 'weapon'].includes(k.format) ? reach(k.format, upgrade(k.format, j).file, { read: w.read, pack: k.pack, others: w.packs }) : [])].filter((f, i, l) => l.indexOf(f) === i);
}
/** 這些檔用了哪些還沒做的能力：[{ id, field, file }] */
const capsOf = (w, file, caps) => filesOf(w, file).flatMap((f) => {
  const kind = CAP_KIND[kindOf(f)?.format];
  return kind ? used(w.read(f), kind, caps).filter(([id, field]) => !ready(caps[id], field)).map(([id, field]) => ({ id, field, file: f })) : [];
});
const CAP_KIND = { campaign: 'campaign', unit: 'unit', weapon: 'unit', hull: 'hull', terrain: 'terrain' };
module.exports = { open, checkOne, kindOf, firm, capsOf };
