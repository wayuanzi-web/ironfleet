// 字表掃描（規定 1）：engine/、modes/、seats/ 的程式和註解裡，不可以有國家、年代、地名、艦名、機型。
// 字表＝內容包裡的代號（自動產生）＋ words.json（手寫）。只比完整的字：midway 會抓，midwayPoint 不抓。
// 撞名寫進 words-allow.json：{ "word": 字, "file": 檔（可省略）, "why": 理由 }，沒寫理由不算。
'use strict';
const path = require('path');
const { walk, read, json, line } = require('./lib.js');
const DIRS = ['engine', 'modes', 'seats'];
const CODE = /\.(js|mjs|cjs|ts|json|css|html|glsl|vert|frag|wgsl)$/;
const YEAR = /(?<![\d.#])19(?:3[6-9]|4[0-6])(?![\w.])/g;

// 內容包的代號：資料夾名、檔名，去掉年份再算一次（yamato-1945 → yamato）
function packWords(root) {
  const out = new Set();
  for (const f of walk(root, 'packs')) {
    const m = /^packs\/([^/]+)\/(?:campaigns\/([^/]+)\.json|rules\/([^/]+)\.json|units\/([^/]+)\/|terrain\/([^/]+)\/|models\/(?:sea|air|land|props|scene|guns)\/([^/]+)\/)/.exec(f);
    if (!m || m[1] === '_fake' || /^packs\/common\/rules\/(ammo|ground|score|sink)\.json$/.test(f)) continue; // 那四張是共用表，不是規則包
    if (m[1] !== 'common') out.add(m[1]);
    const id = m.slice(2).find(Boolean);
    out.add(id);
    out.add(id.replace(/-\d{4}(-\d\d)?(-[a-z])?$/, ''));
  }
  return [...out].filter((w) => w.length > 2);
}
function rule(word) {
  if (/[^\x20-\x7e]/.test(word)) return new RegExp(word, 'g');
  const body = word.split(/[-_ ]+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s_-]*');
  return new RegExp(`(?<![\\w$]|[a-z]-)${body}(?![\\w$]|-[a-z])`, 'gi');
}
function check(root, { hand = json(__dirname, 'words.json').words, allow = json(__dirname, 'words-allow.json').allow } = {}) {
  const bad = [];
  for (const a of allow) if (!a.word || !a.why) bad.push(`words-allow.json 有一筆沒寫字或理由：${a.word || '（空的）'}`);
  const ok = (word, file) => allow.some((a) => a.why && a.word?.toLowerCase() === word.toLowerCase() && (!a.file || a.file === file));
  const rules = [...new Set([...hand, ...packWords(root)])].map((w) => [w, rule(w)]);
  for (const f of DIRS.flatMap((d) => walk(root, d)).filter((x) => CODE.test(x))) {
    const text = read(root, f);
    for (const [w, re] of [...rules, ['年代', YEAR]]) {
      for (const m of [...text.matchAll(re)]) if (!ok(w === '年代' ? m[0] : w, f)) bad.push(`引擎不認識內容：${f} 第 ${line(text, m.index)} 行出現「${m[0]}」`);
    }
    for (const [w, re] of rules) if (path.basename(f).replace(/\.\w+$/, '').search(re) >= 0 && !ok(w, f)) bad.push(`引擎不認識內容：檔名 ${f}`);
  }
  return { bad, notes: [] };
}
module.exports = { check, packWords };
