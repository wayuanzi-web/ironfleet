// 找「不能露出的字」：鎖住場次的標題與代號、真實人名。
// 標題不寫明文：locked.json 只放「長度、滾動雜湊、加鹽的 SHA-256」，掃描時把文字切成同樣長度逐段比。
// 新增標題（標準輸入一行一個，不會留在指令列與檔案裡）：
//   node tools/check/hidden.js add <戰役代號> < 標題檔　　　核對：node tools/check/hidden.js test < 標題檔
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const LIST = path.join(__dirname, 'locked.json');
const STOP = '\u0001'; // 句讀與逗號：標題不會跨過去
const B = 16777619;

// 全形半形、大小寫、空白、連字號、冒號、括號都不影響比對；句號逗號等當成斷點
function norm(s) {
  return s.normalize('NFKC').toLowerCase().replace(/[。，,！!？?；;、\u0001\ufffd]/g, STOP).replace(/[^\p{L}\p{N}\u0001]/gu, '');
}
function roll(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, B) + s.charCodeAt(i)) >>> 0;
  return h;
}
const sha = (salt, s) => crypto.createHash('sha256').update(`${salt}\n${s}`).digest('hex');
function seal(title, salt) {
  const t = norm(title);
  if (t.length < 4 || t.includes(STOP)) throw new Error('標題太短或中間有句讀，會誤抓一般句子');
  return { n: t.length, r: roll(t), h: sha(salt, t) };
}
// 回傳有露出標題的戰役代號。長的分段看（前後重疊），免得大檔吃光記憶體
const PART = 1 << 20;
const OVER = 4096;
function findTitles(text, list) {
  const hit = new Set();
  const byLen = new Map();
  for (const [code, { titles }] of Object.entries(list.campaigns)) {
    for (const e of titles) {
      if (!byLen.has(e.n)) byLen.set(e.n, { want: new Map(), maybe: new Uint8Array(65536) });
      const { want, maybe } = byLen.get(e.n);
      want.set(e.r, [...(want.get(e.r) || []), [code, e.h]]);
      maybe[e.r & 0xffff] = 1; // 先用低 16 位元篩掉絕大多數，再查對照表
    }
  }
  for (let o = 0; o === 0 || o < text.length; o += PART) part(norm(text.slice(o, o + PART + OVER)));
  function part(t) {
    const c = new Uint16Array(t.length);
    for (let i = 0; i < c.length; i++) c[i] = t.charCodeAt(i);
    for (const [n, { want, maybe }] of byLen) {
      if (c.length < n) continue;
      let top = 1;
      for (let i = 1; i < n; i++) top = Math.imul(top, B);
      let h = 0;
      for (let i = 0; i < n; i++) h = (Math.imul(h, B) + c[i]) | 0;
      for (let i = 0; ; i++) {
        if (maybe[h & 0xffff] && want.has(h >>> 0)) {
          const full = sha(list.salt, t.slice(i, i + n));
          for (const [code, x] of want.get(h >>> 0)) if (x === full) hit.add(code);
        }
        if (i + n >= c.length) break;
        h = (Math.imul(h - Math.imul(c[i], top), B) + c[i + n]) | 0;
      }
    }
  }
  return hit;
}
const short = (code) => code.replace(/^[^.]+\./, '');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function findCodes(text, list) {
  const hit = new Set();
  for (const code of Object.keys(list.campaigns)) {
    if (new RegExp(`(?<![a-z0-9])${esc(short(code)).replace(/-/g, '[-_]')}(?![a-z0-9])`, 'i').test(text)) hit.add(code);
  }
  return hit;
}

// 人名：西文要整個字相同；ship＝這個姓也是艦級或艦名，後面接「級、號、class、年份」時不算
function nameRules({ names }) {
  return names.map((e) => {
    const { n, ship } = typeof e === 'string' ? { n: e } : e;
    const latin = /^[\x20-\x7e]+$/.test(n);
    const body = latin ? n.split(' ').map(esc).join('[\\s_.-]*') : [...n].map(esc).join('[\\s·・]*');
    const tail = ship ? (latin ? '(?![\\s_-]*(?:class|\\d))' : '(?!級|号|號|型)') : '';
    return { n, re: new RegExp(latin ? `(?<![a-z])${body}(?![a-z])${tail}` : `${body}${tail}`, 'i') };
  });
}
function findNames(text, rules) {
  return rules.map(({ re }) => re.exec(text)).filter(Boolean).map((m) => m.index);
}

const load = (f = LIST) => JSON.parse(fs.readFileSync(f, 'utf8'));
// 名單壞掉或變少，掃描會安靜地什麼都抓不到，所以先查名單本身
function listProblems(list, least = 6) {
  const bad = [];
  const all = Object.entries(list.campaigns || {});
  if (!list.salt) bad.push('locked.json 沒有 salt');
  if (all.length < least) bad.push(`locked.json 只剩 ${all.length} 場，至少要有 ${least} 場`);
  for (const [code, { titles }] of all) {
    if (!Array.isArray(titles) || !titles.length) bad.push(`locked.json 的 ${code} 沒有標題雜湊`);
    else if (titles.some((e) => !(e.n >= 4) || !Number.isInteger(e.r) || !/^[0-9a-f]{64}$/.test(e.h))) bad.push(`locked.json 的 ${code} 有壞掉的標題雜湊`);
  }
  return bad;
}
module.exports = { norm, seal, findTitles, findCodes, nameRules, findNames, load, listProblems, short };

if (require.main === module) {
  const [cmd, code] = process.argv.slice(2);
  const titles = fs.readFileSync(0, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
  const list = load();
  if (cmd === 'add' && list.campaigns[code || '']) {
    const have = list.campaigns[code].titles;
    for (const t of titles) { const e = seal(t, list.salt); if (!have.some((x) => x.h === e.h)) have.push(e); }
    fs.writeFileSync(LIST, `${JSON.stringify(list, null, 1).replace(/\{\s+"n": (\d+),\s+"r": (\d+),\s+"h": ("\w+")\s+\}/g, '{"n": $1, "r": $2, "h": $3}')}\n`);
    console.log(`${code} 現在有 ${have.length} 個標題`);
  } else if (cmd === 'test') {
    const miss = titles.filter((t) => !findTitles(`前面${t}後面`, list).size).length;
    console.log(`${titles.length} 個標題，抓不到的 ${miss} 個`);
    process.exit(miss ? 1 : 0);
  } else { console.error('用法：hidden.js add <locked.json 裡的戰役代號>｜test，標題從標準輸入給'); process.exit(1); }
}
