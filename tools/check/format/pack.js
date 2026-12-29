// 拿一個 repo 資料夾，回答「這個檔是哪一種」「它有哪些錯」。規則都在 engine/schema/，這裡只負責讀檔與湊齊旁邊的檔。
'use strict';
const fs = require('fs');
const path = require('path');
const { walk } = require('../lib.js');
const { checkCampaign } = require('../../../engine/schema/campaign.js');
const { checkFile } = require('../../../engine/schema/checks/files.js');
const { makeLibrary, applyOverrides, checkOverrides } = require('../../../engine/schema/load.js');
const { upgrade } = require('../../../engine/schema/migrate.js');
const { makeReport } = require('../../../engine/schema/report.js');
const { checkLang, checkPair, checkUsed, unused } = require('../../../engine/schema/lang.js');
const SPECIAL = require('./settings.json');

const KINDS = [
  [/^packs\/([^/]+)\/campaigns\/([^/]+)\.json$/, 'campaign'], [/^packs\/([^/]+)\/overrides\/([^/]+)\.json$/, 'overrides'],
  [/^packs\/([^/]+)\/units\/([^/]+)\/(unit|weapon|hull|sink)\.json$/, null], [/^packs\/([^/]+)\/terrain\/([^/]+)\/(terrain|anchors)\.json$/, null],
  [/^packs\/([^/]+)\/(pack)\.json$/, 'pack'], [/^packs\/([^/]+)\/(timeline)\.json$/, 'timeline'],
  [/^packs\/(common)\/rules\/(ground|score|ammo)\.json$/, null], [/^packs\/(common)\/rules\/(sink)\.json$/, 'sink-kinds'], [/^packs\/([^/]+)\/rules\/([^/]+)\.json$/, 'rules'],
  [/^packs\/(common)\/fx\/([^/]+)\/fx\.json$/, 'fx'], [/^(modes)\/([^/]+)\/mode\.json$/, 'mode'],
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

function open(root) {
  const cache = new Map();
  const errors = [];
  const read = (f) => {
    if (!cache.has(f)) {
      let j;
      const p = path.join(root, f);
      if (fs.existsSync(p)) { try { j = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { errors.push([f, e.message]); } }
      cache.set(f, j);
    }
    return cache.get(f);
  };
  const files = [...walk(root, 'packs'), ...walk(root, 'modes')];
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
          return { tier: j.tier, roles: [...new Set(cs.flatMap((c) => c.steps.flatMap((s) => s.roles ?? [])))], arms: [...new Set(cs.flatMap((c) => c.arms))] };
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
/** 要過完整檢查的：公開的，或有任何一種兵器已經整合、做完。其他的還在寫，full 只提醒 */
const firm = (j) => j?.tier === 'public' || Object.values(j?.status ?? {}).some((s) => Object.values(s ?? {}).some((x) => x === 'trial' || x === 'done'));

function campaign(w, file, k, j) {
  const lib = w.library(k.pack, Array.isArray(j.rules) ? j.rules : []);
  const now = upgrade('campaign', j).file;
  const r = checkCampaign(now, lib);
  const { report } = r;
  if (typeof now.id === 'string' && ![k.name, `${k.pack}.${k.name}`].includes(now.id)) report.bad('id', `要和檔名同名：${k.pack}.${k.name}`);
  text(w, k, r, [`packs/${k.pack}/lang/zh-TW/${now.text}.json`], stars(now));
  const path2 = `packs/${k.pack}/overrides/${k.name}.json`;
  const table = w.read(path2);
  if (table) {
    const t = checkFile('overrides', table, lib, { name: k.name }).report;
    const usedAt = (terrain) => new Set(now.segments.filter((S) => S.world?.terrain === terrain).flatMap((S) => JSON.stringify(S).match(/"@[a-z]+_[a-z0-9_-]+"/g) ?? []).map((s) => s.slice(2, -1)).filter((n) => !n.startsWith('tide_')));
    if (!t.count('bad')) checkOverrides(table, now, lib, usedAt, t);
    report.put(t.list.map((x) => ({ ...x, path: `（替換表）${x.path}` })));
    // 套上去以後再跑一次完整檢查：原檔本來就有的不重講
    const said = new Set(report.list.map((x) => x.say));
    if (!t.count('bad')) report.put(checkCampaign(applyOverrides(now, { ...table, on: true }), lib).report.list.filter((x) => x.level !== 'info' && !said.has(x.say)).map((x) => ({ ...x, path: `（換過以後）${x.path}` })));
  }
  return { ...r, firm: firm(now), lib, file: now };
}
/** 穿越、無雙的任務有三顆星，語言檔要有三句說明；代號照這個規則，戰役檔不用寫 */
function stars(j) {
  const short = [];
  const goals = [...(j.chains ?? []).map((c) => c.goal), ...(j.segments ?? []).flatMap((S) => Object.values(S.roles ?? {}).map((R) => R.goal))];
  for (const g of goals) if (g && typeof g === 'object') for (const [k, v] of Object.entries(g)) if (Array.isArray(v?.stars)) short.push(k);
  return [...new Set(short)].flatMap((k) => [1, 2, 3].map((n) => `${j.text}.star.${k}.${n}`));
}
function text(w, k, r, only, more = []) {
  const used = new Map([...r.texts, ...more.map((id) => [id, 'goal.stars'])]);
  if (used.size) r.report.put(checkUsed(used, w.texts(k.pack, 'zh-TW', only)).list);
}
/** 一個語言檔：代號與長度、和 zh-TW 對、多餘的列出。used＝這個包所有檔用到的代號，沒算就不列 */
function lang(w, file, k, j, used) {
  const report = checkLang(j, { known: w.isCampaign });
  if (k.name !== 'zh-TW') report.put(checkPair(w.read(file.replace(`/${k.name}/`, '/zh-TW/').replace(`text.${k.name}.`, 'text.zh-TW.')) ?? {}, j).list);
  if (used && k.pack !== 'common') { const l = unused(j, used); if (l.length) report.info('', `沒有人用到：${l.slice(0, 12).join('、')}${l.length > 12 ? `…共 ${l.length} 句` : ''}`); }
  return { report, texts: new Map(), refs: new Map(), firm: true };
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
  return { ...r, firm: true };
}
module.exports = { open, checkOne, kindOf, firm };
