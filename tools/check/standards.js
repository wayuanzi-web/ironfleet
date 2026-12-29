// 把關的標準（手冊1 第 5.3 節）：同一筆合併既改功能、又改鬆既有的標準，就變紅。只收緊、只加新測試的不會紅。
// 單獨一筆改鬆會過，但會列出來：要附改前改後兩組結果，由主控決定並記一行。
// 紅線的壞樣本、鎖住名單、人名清單只准加：拿掉的話，單獨一筆也紅。
// 看得懂的：測試檔（一句一句比，跨行、對照表都算）、跳過測試；測試資料與基準圖；上限檔的硬保護；check 跑哪些項目。
// 既有測試檔裡改掉或不見的句子，要說得出為什麼沒有變鬆；說不出來的一律當成改鬆。做法與限制見 docs/howto/check/README.md。
'use strict';
const { changes } = require('./lib.js');
const { testFile } = require('./test-diff.js');

const TEST = /\.test\.m?js$|(^|\/)test\/.*\.m?js$/;
const DATA = /(^|\/)test\/.*\.json$|(^|\/)(baseline|golden)\/|\.golden\.\w+$/;
const LIST = 'tools/check/run-list.json';
const LIMITS = /^engine\/core\/limits\.json$|^tools\/check\/budget\.json$/;
const FULL = /^tools\/build\/full\.json$/;
const FUNC = /^(engine|modes|seats|packs|hub|tools|\.github)\//;
const isStd = (f) => TEST.test(f) || DATA.test(f) || LIMITS.test(f) || FULL.test(f);
const FLOW = /^\.github\/workflows\/check(-full)?\.yml$/;
const isFunc = (f) => FUNC.test(f) && !FLOW.test(f) && !isStd(f) && !/\.md$|\/refs\.json$|^tools\/check\/(words|words-allow|names|locked|public|licenses|owners|run-list)\.json$/.test(f);

const UP = /tol|eps|max|limit|ceil|最多|上限|容許|門檻|budget/i; // 變大＝變鬆
const DOWN = /min|least|floor|至少|下限/i; // 變小＝變鬆

// 逐行對：舊檔有、新檔沒有的行
function lost(a, b) {
  const pool = new Map();
  for (const l of b) pool.set(l, (pool.get(l) || 0) + 1);
  return a.filter((l) => { const n = pool.get(l) || 0; if (n) pool.set(l, n - 1); return !n; });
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
  const added = list.filter((c) => TEST.test(c.file) && c.old === null && c.now).map((c) => ({ file: c.file, text: str(c.now) }));
  const gone = list.filter((c) => c.now === null).map((c) => c.file);
  for (const c of list) {
    const [old, now] = [str(c.old), str(c.now)];
    if (old === null) continue;
    if (TEST.test(c.file)) loose.push(...testFile(c.file, old, now ?? '', { added, gone }));
    else if (DATA.test(c.file)) { if (now === null || !c.file.endsWith('.json')) loose.push(`${c.file}：基準${now === null ? '刪掉了' : '換了'}`); else loose.push(...dataFile(c.file, old, now)); }
    else if (LIMITS.test(c.file)) loose.push(...(now === null ? [`${c.file}：上限檔刪掉了`] : dataFile(c.file, old, now, /(^|\.)guard\./)));
    else if (FULL.test(c.file)) loose.push(...(now === null ? [`${c.file}：刪掉了`] : dataFile(c.file, old, now)));
    else if (c.file === 'package.json') {
      const [a, b] = [JSON.parse(old).scripts || {}, JSON.parse(now || '{}').scripts || {}];
      for (const k of Object.keys(a).filter((x) => /^check/.test(x))) for (const s of steps(a[k])) if (!steps(b[k]).includes(s)) loose.push(`package.json：${k} 少跑了「${s}」`);
    }
    if (c.file === LIST) {
      const [a, b] = [JSON.parse(old).run, JSON.parse(now || '{"run":{}}').run];
      for (const k of Object.keys(a)) if (a[k] !== b[k]) (/^(?:鎖住與公開名單|把關的標準)$/.test(k) ? never : loose).push(`npm run check 少跑了「${k}」`);
    }
    if (FLOW.test(c.file)) {
      const steps = (t) => (t || '').split('\n').map((l) => l.replace(/(^|\s)#.*$/, '').trim().replace(/^- /, '')).filter((l) => /npm run|node tools\/|^needs:|^if:|^types:|^pull_request:/.test(l));
      for (const l of lost(steps(old), steps(now))) loose.push(`${c.file}：少了「${l}」`);
      const soft = (t) => ((t || '').match(/continue-on-error|if:\s*(?:\$\{\{\s*)?false|(?:npm run|node tools\/)[^\n|]*\|\|/g) || []).length;
      if (soft(now) > soft(old)) loose.push(`${c.file}：失敗也放行的地方變多`);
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
  const more = list.filter((c) => c.file === 'tools/check/words-allow.json' && c.old && c.now).map((c) => JSON.parse(str(c.now)).allow.length - JSON.parse(str(c.old)).allow.length).filter((n) => n > 0);
  const notes = loose.length && !func.length ? loose.map((s) => `把關的標準：這一筆改鬆了標準，主控要決定並記錄。${s}`) : [];
  if (more.length) notes.push(`把關的標準：字表的例外多了 ${more[0]} 筆，看一下理由`);
  return { bad, notes };
}
function check(root, list = changes(root)) {
  if (!list) return { bad: [], notes: ['把關的標準：不是合併請求，合併前已經查過'] };
  return judge(list);
}
module.exports = { check, judge, isFunc };
