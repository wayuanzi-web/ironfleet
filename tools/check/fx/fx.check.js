// 效果檔：編號一個不少、引用找得到、零件與聲音不寫錯字、物理量讀對。格式本身由 tools/check/format 查。
'use strict';
const fs = require('fs');
const path = require('path');
const VOCAB = require('./vocab.json');
const DIR = 'packs/common/fx';
const MEDIUM = ['air', 'surface', 'under', 'ground', 'skin', 'inside'];
const MAT = ['water', 'steel', 'concrete', 'wood', 'soil', 'mud', 'sand', 'coral', 'rock', 'grass', 'fuel', 'none'];
/** 會爆的、進水的：一定要讀這兩格，大小與介質才會對 */
const MUST = [[/^blast\./, ['chargeKg', 'medium']], [/^splash\.(shell|bullet|inert)$/, ['medium']], [/^dust\.(?!updraft)/, ['mat']]];
const BY = ['chargeKg', 'powder', 'fuelKg', 'massKg', 'calMm', 'sizeM', 'fixed'];

/** 一份效果檔 @param {string} id @param {any} s @param {Set<string>} ids @returns {string[]} */
function one(id, s, ids) {
  const bad = [], say = (t) => bad.push(`效果 ${id}：${t}`);
  if (s.id !== id) say(`檔裡的 id 是 ${s.id}`); if (s.family !== id.split('.')[0]) say(`family 要是 ${id.split('.')[0]}`);
  for (const [re, keys] of MUST) if (re.test(id)) for (const k of keys) if (!(s.reads ?? []).includes(k)) say(`reads 沒有 ${k}，大小或介質會演錯`);
  if (s.sound !== undefined && !VOCAB.sounds.includes(s.sound)) say(`不認得的聲音 ${s.sound}`);
  if (s.drive && !BY.includes(s.drive.by)) say(`不認得的大小來源 ${s.drive.by}`);
  if (s.drive && !(s.drive.def > 0)) say('drive.def 要大於 0（沒給物理量時用它）');
  if (!s.drive) say('沒有 drive，不知道照什麼算大小');
  for (const [name, l] of [['', s], ...Object.entries(s.looks ?? {})]) {
    const at = name ? `looks.${name} ` : '';
    for (const t of l.then ?? []) if (!ids.has(t)) say(`${at}接著演的 ${t} 不存在`); else if (t === id) say(`${at}接著演自己，會停不下來`);
    if (name && !l.when) say(`${at}沒有 when，後面的樣子永遠輪不到`);
    for (const m of l.when?.medium ?? []) if (!MEDIUM.includes(m)) say(`${at}不認得的介質 ${m}`);
    for (const m of l.when?.mat ?? []) if (!MAT.includes(m)) say(`${at}不認得的材質 ${m}`);
    if (l.parts === 'default') continue; if (!Array.isArray(l.parts) || !l.parts.length) { say(`${at}沒有零件，什麼都演不出來`); continue; }
    for (const p of l.parts) { if (!VOCAB.parts.includes(p.p)) say(`${at}不認得的零件 ${p.p}`); if (p.p === 'again' && !ids.has(p.kind)) say(`${at}連著演的 ${p.kind} 不存在`); }
  }
  for (const [from, to] of Object.entries(s.moved ?? {})) if (!ids.has(to)) say(`改名表 ${from} 指到不存在的 ${to}`);
  return bad;
}
/** 預設表裡寫到的每一個編號 @param {any} v @param {(id: string) => void} hit */
function refs(v, hit) { if (typeof v === 'string') { if (/^(blast|splash|dust|debris|fire|smoke|trail|muzzle|glow|collapse|break|leak)\.[a-z-]+$/.test(v)) hit(v); } else if (v && typeof v === 'object') for (const x of Object.values(v)) refs(x, hit); }

/** @param {string} root @returns {{ bad: string[], notes: string[] }} */
function check(root) {
  const dir = path.join(root, DIR), bad = []; if (!fs.existsSync(path.join(dir, 'defaults.json'))) return { bad, notes: [] };
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), have = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'fx.json'))).map((d) => d.name), ids = new Set(have);
  for (const id of VOCAB.ids) if (!ids.has(id)) bad.push(`效果：登記過的 ${id} 沒有檔。改名要寫 moved，不能直接刪`);
  for (const id of have) if (!VOCAB.ids.includes(id)) bad.push(`效果：${id} 沒有登記在 tools/check/fx/vocab.json`);
  let proxy = 0; for (const id of have) { const s = read(`${id}/fx.json`); if (s.flags?.proxy) proxy++; bad.push(...one(id, s, ids)); }
  const D = read('defaults.json'), miss = new Set(); refs(D, (id) => { if (!ids.has(id)) miss.add(id); }); for (const id of miss) bad.push(`效果：defaults.json 用到不存在的 ${id}`);
  if (!ids.has(D.builtin)) bad.push(`效果：defaults.json 的 builtin（${D.builtin}）不存在`);
  return { bad, notes: proxy ? [`效果：${have.length} 個，還是替身的 ${proxy} 個`] : [] };
}
module.exports = { check, one, refs };
