// 把關的標準（手冊1 第 5.3 節）：同一筆合併既改功能、又改鬆既有的標準，就變紅。只收緊、只加新測試的不會紅。
// 單獨一筆改鬆會過，但會列出來：要附改前改後兩組結果，由主控決定並記一行。
// 紅線的壞樣本、鎖住名單、人名清單只准加：拿掉的話，單獨一筆也紅。
// 看得懂的：測試檔裡的 assert／expect、門檻常數、跳過測試；測試資料與基準圖；上限檔的硬保護；check 跑哪些項目。
// 分不出是鬆是緊的一律當成改鬆。做法與限制見 docs/howto/check/README.md。
'use strict';
const { changes } = require('./lib.js');

const TEST = /\.test\.m?js$|(^|\/)test\/.*\.m?js$/;
const DATA = /(^|\/)test\/.*\.json$|(^|\/)(baseline|golden)\/|\.golden\.\w+$/;
const LIMITS = /^engine\/core\/limits\.json$|^tools\/check\/budget\.json$/;
const FULL = /^tools\/build\/full\.json$/;
const FUNC = /^(engine|modes|seats|packs|hub|tools|\.github)\//;
const isStd = (f) => TEST.test(f) || DATA.test(f) || LIMITS.test(f) || FULL.test(f);
const isFunc = (f) => FUNC.test(f) && !isStd(f) && !/\.md$|\/refs\.json$|^tools\/check\/(words|words-allow|names|locked|public|licenses|owners)\.json$/.test(f);

const UP = /tol|eps|max|limit|ceil|最多|上限|容許|門檻|budget/i; // 變大＝變鬆
const DOWN = /min|least|floor|至少|下限/i; // 變小＝變鬆
const EXACT = /expect|want|golden|answer|預期|正解|range|範圍/i; // 改了就算
const NUM = /-?\d+(?:\.\d+)?(?:e-?\d+)?/gi;

// 逐行對：舊檔有、新檔沒有的行
function lost(a, b) {
  const pool = new Map();
  for (const l of b) pool.set(l, (pool.get(l) || 0) + 1);
  return a.filter((l) => { const n = pool.get(l) || 0; if (n) pool.set(l, n - 1); return !n; });
}
const rows = (t) => t.split('\n').map((l) => l.replace(/(^|\s)\/\/.*$/, '').trim()).filter(Boolean);
// 一行 assert 的「預期」那一半：方法、比較符號、最後一個參數、裡面的門檻。只改呼叫方式、沒改預期的，簽名相同
function args(s) {
  const out = [''];
  let depth = 0;
  let q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { out[out.length - 1] += c; if (c === '\\') out[out.length - 1] += s[++i] ?? ''; else if (c === q) q = ''; continue; }
    if ('\'"`'.includes(c)) q = c;
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) { if (!depth) break; depth--; }
    if (c === ',' && !depth) out.push(''); else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim()).filter(Boolean);
}
const CALL = /\b(?:assert|expect)\b/;
function sign(l) {
  const m = /\bassert(?:\.(\w+))?\s*\(/.exec(l);
  const cmp = (t) => [...t.matchAll(/(===|!==|==|!=|<=|>=|<|>)\s*(-?[\w.'"]+)/g)].map((x) => x[1] + x[2]).join(' ');
  if (m) {
    const a = args(l.slice(m.index + m[0].length));
    const one = !m[1] || ['ok', 'throws', 'doesNotThrow', 'rejects', 'fail'].includes(m[1]);
    // 只有一個參數的：有比較符號就看比較的那一半，沒有的整句都是預期
    return `${m[1] || 'ok'}|${one ? `${/^\s*!/.test(a[0] || '') ? '!' : ''}${cmp(a[0] || '') || (m[1] === 'throws' ? '' : a[0])}|${m[1] === 'throws' ? a[1] || '' : ''}` : a.slice(1, 2).join()}`;
  }
  const e = /\bexpect\b.*?\)\s*\.(.*)$/.exec(l);
  return e ? `expect|${e[1]}` : `raw|${l}`;
}
// 同一個骨架、只有數字不同：回傳 tight、loose、exact（預期值變了）
function direction(a, b) {
  const [x, y] = [a.match(NUM) || [], b.match(NUM) || []];
  const parts = a.split(NUM);
  let out = 'tight';
  for (let i = 0; i < x.length; i++) {
    if (Number(x[i]) === Number(y[i])) continue;
    const before = parts.slice(0, i + 1).join('#');
    const up = Number(y[i]) > Number(x[i]);
    const op = /(<=|>=|<|>)\s*$/.exec(before)?.[1];
    const name = /([\w$\u4e00-\u9fff]+)["']?\s*[:=]\s*$/.exec(before)?.[1] || '';
    let ok;
    if (op) ok = op[0] === '<' ? !up : up;
    else if (DOWN.test(name)) ok = up;
    else if (UP.test(name)) ok = !up;
    else return 'exact';
    if (!ok) out = 'loose';
  }
  return out;
}
const bone = (l) => l.replace(NUM, '#');
// 接受的清單變短是收緊（分兩步改預期值的第二步）：[12, 14].includes(x) → [14].includes(x)
function shorter(a, b) {
  const L = /\[([^[\]]*)\]/g;
  const [x, y] = [[...a.matchAll(L)], [...b.matchAll(L)]];
  if (!x.length || x.length !== y.length || a.replace(L, '[]') !== b.replace(L, '[]') || !/includes|some|anyOf|accept|可接受/.test(a)) return false;
  return x.every((m, i) => { const have = new Set(args(m[1])); const now = args(y[i][1]); return now.length && now.every((v) => have.has(v)); });
}
function testFile(file, old, now, moved) {
  const out = [];
  const [a, b] = [rows(old), rows(now)];
  const gone = lost(a, b);
  const fresh = lost(b, a);
  const signs = [...fresh, ...moved].map(sign);
  const tests = /\b(?:test|it)\s*\(/g;
  let gave = 0; // 搬到新檔的測試有幾個
  for (const l of gone) {
    if (moved.includes(l)) { gave += (l.match(tests) || []).length; moved.splice(moved.indexOf(l), 1); continue; }
    const named = /(?:const|let|var|,|\{)?\s*["']?([\w$\u4e00-\u9fff]+)["']?\s*[:=]\s*[-\d[]/.exec(l)?.[1] || '';
    const hard = CALL.test(l);
    if (!hard && !(UP.test(named) || DOWN.test(named) || EXACT.test(named))) continue;
    if (fresh.some((n) => shorter(l, n))) continue;
    if (hard && signs.includes(sign(l)) && !sign(l).startsWith('raw')) { signs.splice(signs.indexOf(sign(l)), 1); continue; }
    const twin = fresh.filter((n) => bone(n) === bone(l)).map((n) => direction(l, n));
    if (twin.includes('tight')) continue;
    const at = l.length > 70 ? `${l.slice(0, 70)}…` : l;
    out.push(`${file}：${twin.length ? '改了預期值或放寬了容許值' : '既有的檢查不見了，或改了預期值'}「${at}」`);
  }
  const count = (t, re) => (t.match(re) || []).length;
  const off = /\b(?:test|it|describe)\.(?:skip|todo|only)\b|\bskip\s*:\s*(?!false)|\btodo\s*:\s*(?!false)/g;
  if (count(now, off) > count(old, off)) out.push(`${file}：多了跳過的測試`);
  if (count(now, tests) + gave < count(old, tests)) out.push(`${file}：測試的數目變少`);
  return out;
}
function leaves(v, trail = '', out = new Map()) {
  if (v && typeof v === 'object') {
    if (Array.isArray(v) && /anyOf|accept|可接受/.test(trail)) { out.set(trail, v); return out; }
    const keys = Object.keys(v);
    if (!keys.length) out.set(trail, Array.isArray(v) ? '[]' : '{}');
    for (const k of keys) leaves(v[k], trail ? `${trail}.${k}` : k, out);
  } else out.set(trail, v);
  return out;
}
function dataFile(file, old, now, only) {
  let a;
  let b;
  try { [a, b] = [leaves(JSON.parse(old)), leaves(JSON.parse(now))]; } catch { return [`${file}：基準資料換了`]; }
  const out = [];
  for (const [k, v] of a) {
    if (/(^|\.)(說明|note|why)$/.test(k) || (only && !only.test(k))) continue;
    if (!b.has(k)) { out.push(`${file}：${k} 不見了`); continue; }
    const w = b.get(k);
    if (Object.is(v, w)) continue;
    if (Array.isArray(v)) { if (!Array.isArray(w) || !w.length || w.some((x) => !v.some((y) => JSON.stringify(x) === JSON.stringify(y)))) out.push(`${file}：${k} 多收了別的答案`); continue; }
    const last = k.split('.').pop();
    const pair = /^[01]$/.test(last) && /range|範圍/i.test(k);
    const tight = typeof v === 'number' && typeof w === 'number'
      && (pair ? (last === '0' ? w > v : w < v) : DOWN.test(last) ? w > v : (UP.test(last) || (only && /MB|Ms|Sec$/.test(last))) && w < v);
    if (!tight && !(v === false && w === true && FULL.test(file))) out.push(`${file}：${k} 從 ${JSON.stringify(v)} 改成 ${JSON.stringify(w)}`);
  }
  return out;
}
const steps = (cmd) => String(cmd || '').split('&&').map((s) => s.trim());
const str = (b) => (b === null ? null : b.toString('utf8'));

// changes：[{ file, old, now }]，內容是 Buffer 或 null。回傳 { bad, notes }
function judge(list) {
  const loose = [];
  const never = [];
  const func = list.filter((c) => isFunc(c.file)).map((c) => c.file);
  const added = list.filter((c) => TEST.test(c.file) && c.old === null && c.now).flatMap((c) => rows(str(c.now)));
  for (const c of list) {
    const [old, now] = [str(c.old), str(c.now)];
    if (old === null) continue;
    if (TEST.test(c.file)) loose.push(...testFile(c.file, old, now ?? '', added));
    else if (DATA.test(c.file)) { if (now === null || !c.file.endsWith('.json')) loose.push(`${c.file}：基準${now === null ? '刪掉了' : '換了'}`); else loose.push(...dataFile(c.file, old, now)); }
    else if (LIMITS.test(c.file)) loose.push(...(now === null ? [`${c.file}：上限檔刪掉了`] : dataFile(c.file, old, now, /(^|\.)guard\./)));
    else if (FULL.test(c.file)) loose.push(...(now === null ? [`${c.file}：刪掉了`] : dataFile(c.file, old, now)));
    else if (c.file === 'package.json') {
      const [a, b] = [JSON.parse(old).scripts || {}, JSON.parse(now || '{}').scripts || {}];
      for (const k of Object.keys(a).filter((x) => /^check/.test(x))) for (const s of steps(a[k])) if (!steps(b[k]).includes(s)) loose.push(`package.json：${k} 少跑了「${s}」`);
    }
    if (c.file === 'tools/check/locked.json') {
      const [a, b] = [JSON.parse(old), JSON.parse(now || '{"campaigns":{}}')];
      if (a.salt !== b.salt) never.push('locked.json 的 salt 換了，舊的雜湊會全部失效');
      Object.entries(a.campaigns).forEach(([code, { titles }], i) => {
        const left = new Set((b.campaigns[code]?.titles || []).map((t) => `${t.n} ${t.r} ${t.h}`));
        if (!b.campaigns[code]) never.push(`locked.json 拿掉了第 ${i + 1} 場`);
        else if (titles.some((t) => !left.has(`${t.n} ${t.r} ${t.h}`))) never.push(`locked.json 拿掉了第 ${i + 1} 場的標題`);
      });
    }
    if (c.file === 'tools/check/names.json') {
      const key = (e) => JSON.stringify(typeof e === 'string' ? { n: e } : e);
      const left = new Set((now ? JSON.parse(now).names : []).map(key));
      const n = JSON.parse(old).names.filter((e) => !left.has(key(e)) && !left.has(JSON.stringify({ n: e.n }))).length;
      if (n) never.push(`names.json 拿掉或放寬了 ${n} 個人名`);
    }
    if (c.file === 'tools/check/test/_repo.js') {
      const keys = (t) => [.../const BAD = \{([^]*?)\n\};/.exec(t || '')?.[1].matchAll(/^\s*([\w\u4e00-\u9fff]+):/gm) || []].map((m) => m[1]);
      const left = keys(now);
      for (const k of keys(old)) if (!left.includes(k)) never.push(`紅線的壞樣本少了「${k}」`);
    }
  }
  const bad = never.map((s) => `把關的標準：${s}。這一類只准加，不准拿掉`);
  if (loose.length && func.length) bad.push(...loose.map((s) => `把關的標準：同一筆改了功能（${func[0]} 等 ${func.length} 個檔），又動了既有的標準。${s}`), '把關的標準：改鬆的部分先單獨開一筆，附改前改後兩組結果，由主控決定（手冊1 第 5.3 節）');
  const notes = loose.length && !func.length ? loose.map((s) => `把關的標準：這一筆改鬆了標準，主控要決定並記錄。${s}`) : [];
  return { bad, notes };
}
function check(root, list = changes(root)) {
  if (!list) return { bad: [], notes: ['把關的標準：不是合併請求，合併前已經查過'] };
  return judge(list);
}
module.exports = { check, judge, sign, direction };
