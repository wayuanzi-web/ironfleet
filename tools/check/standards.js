// 把關的標準（手冊1 第 5.3 節）：同一筆合併改了功能，又動到既有的標準，就變紅。只加新測試、只收緊的不會紅。
// 規則很短，不分析句子：既有的測試檔只准在最後加新的，或收緊整行正面的門檻；既有的測試資料與基準一個字都不動。其他一律紅，要改就另開一筆。
// 單獨一筆改鬆會過，但會列出來：要附改前改後兩組結果，由主控決定並記一行。
// 鎖住名單、人名清單、紅線壞樣本，還有紅線、名單、這個檢查本身只准加：拿掉的話，單獨一筆也紅。說明與看不到的見 docs/howto/check/README.md
// 用法：node tools/check/standards.js　　在 npm run check 裡
'use strict';
const { changes } = require('./lib.js');

const TEST = /\.test\.[cm]?[jt]s$|(^|\/)test\/.*\.[cm]?[jt]s$/;
const DATA = /(^|\/)(test|baseline|golden|fixtures)\/(?!.*\.md$)|\.golden\.\w+$/;
const LIST = 'tools/check/run-list.json';
const LIMITS = /^engine\/core\/limits\.json$|^tools\/check\/budget\.json$/;
const FULL = 'tools/build/full.json';
const FLOW = /^\.github\/workflows\/check(-full)?\.yml$/;
const NAMES = /^tools\/check\/(words|words-allow|names|locked|public|licenses|owners|run-list)\.json$/;
const isFunc = (f) => /^(engine|modes|seats|packs|hub|tools|\.github)\//.test(f)
  && ![TEST, DATA, LIMITS, FLOW, NAMES, /\.md$|\/refs\.json$/].some((re) => re.test(f)) && f !== FULL;

const NUM = '-?\\d+(?:\\.\\d+)?(?:e-?\\d+)?';
const LINE = new RegExp(`^(\\s*assert\\.ok\\()([^=<>!?|&;]+)( (?:<|<=|>|>=) )(${NUM})((?:, '[^']*')?\\);)$`);
const ONEOF = /^(\s*assert\.ok\(\[)([^[\]]+)(\]\.includes\([^=<>!?|&;]+\)\);)$/;
const LIT = /^(-?\d[\d.]*|'[^',]*')$/;
const even = (s) => { let n = 0; for (const c of s) { if (c === '(') n++; if (c === ')' && --n < 0) return false; } return n === 0; };
// 只認整行就是一個正面的比較：assert.ok(a < 5); 數字往嚴的方向走；或 assert.ok([1, 2].includes(a)); 可接受的答案變少
function tighter(a, b) {
  const [x, y] = [LINE.exec(a), LINE.exec(b)];
  if (x && y && even(x[2]) && [1, 2, 3, 5].every((i) => x[i] === y[i])) return x[3].includes('<') ? +y[4] < +x[4] : +y[4] > +x[4];
  const [p, q] = [ONEOF.exec(a), ONEOF.exec(b)];
  if (!p || !q || p[1] !== q[1] || p[3] !== q[3]) return false;
  const [old, now] = [p[2].split(', '), q[2].split(', ')];
  return old.every((s) => LIT.test(s)) && now.length < old.length && now.every((s) => old.includes(s));
}
// 加在最後的：頂格的行只能是新的測試、新的常數與函式、迴圈、註解、收尾的括號；不可以改掉前面用的東西
const TOP = /^(?:\s|$|\/\/|\/\*|[}\])]|(?:test|describe|it)\(|const |for \()/;
const HIJACK = /\bprocess\.exit\b|\brequire\.cache\b|\bmock\.module\b|\bassert(?:\.\w+)*\s*=[^=>]/;
function testFile(file, old, now) {
  if (now === null) return [`${file}：測試檔刪掉或搬走了`];
  const a = old.replace(/\n+$/, '').split('\n');
  const b = now.replace(/\n+$/, '').split('\n');
  // 等著它失敗的寫法裡，數字變嚴反而是放寬
  const flip = /\b(?:throws|rejects)\([^\n]*\{\s*$/m.test(old);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && (flip || !tighter(a[i], b[i] ?? ''))) return [`${file} 第 ${i + 1} 行和原本不同`];
  const words = new Set(old.match(/[\w$\u4e00-\u9fff]+/g));
  for (let i = a.length; i < b.length; i++) {
    const fn = /^(?:async )?function\*? ?([\w$\u4e00-\u9fff]+)\(/.exec(b[i]);
    if (fn ? words.has(fn[1]) : !TOP.test(b[i]) || HIJACK.test(b[i])) return [`${file} 第 ${i + 1} 行：加在最後的只能是新的測試，不能改到前面用的東西`];
  }
  return [];
}
const str = (b) => (b === null ? null : b.toString('utf8'));
const parse = (s) => JSON.parse(s || '{}');
// 上限檔：guard 裡都是「最多多少」，只准不變或變小
function limits(file, old, now) {
  const [a, b] = [parse(old).guard || {}, parse(now).guard || {}];
  return Object.keys(a).filter((k) => !(typeof a[k] === 'number' && typeof b[k] === 'number' ? b[k] <= a[k] : k in b && JSON.stringify(a[k]) === JSON.stringify(b[k])))
    .map((k) => `${file}：guard.${k} 從 ${JSON.stringify(a[k])} 改成 ${k in b ? JSON.stringify(b[k]) : '沒有'}`);
}
// 原本的步驟一字不動、順序一樣；多的步驟不可以讓後面的跳過或讓失敗放行
function moreSteps(old, now) {
  const left = old.split(' && ');
  const extra = String(now || '').split(' && ').filter((s) => { if (s === left[0]) { left.shift(); return false; } return true; });
  return !left.length && extra.every((s) => !/[|;&]|^\s*(?:exit|cd)\b/.test(s));
}
function flow(file, old, now) {
  const steps = (t) => (t || '').split('\n').map((l) => l.replace(/(^|\s)#.*$/, '').trim().replace(/^- /, '').replace(/^run: /, '').replace(/ --if-present$/, '')).filter((l) => /npm run|node tools\/|^needs:|^if:|^types:|^pull_request:/.test(l));
  const soft = (t) => ((t || '').match(/continue-on-error|if:\s*(?:\$\{\{\s*)?false|(?:npm run|node tools\/)[^\n|]*\|\|/g) || []).length;
  const left = steps(now);
  const out = steps(old).filter((l) => { const i = left.indexOf(l); if (i >= 0) left.splice(i, 1); return i < 0; }).map((l) => `${file}：少了「${l}」`);
  if (soft(now) > soft(old)) out.push(`${file}：失敗也放行的地方變多`);
  return out;
}

// 只准加的：鎖住名單、人名清單、紅線壞樣本，以及守它們的檢查
function onlyAdd(file, old, now) {
  const out = [];
  if (file === LIST) {
    const [a, b] = [parse(old).run || {}, parse(now).run || {}];
    const k = '鎖住與公開名單';
    if (k in a && a[k] !== b[k]) out.push(`npm run check 少跑了「${k}」`);
  }
  if (file === 'package.json') {
    const [a, b] = [old, now].map((t) => String(parse(t).scripts?.check || '').split(' && '));
    for (const k of ['redline', 'run', 'standards'].map((s) => `node tools/check/${s}.js`)) if (a.includes(k) && !b.includes(k)) out.push(`npm run check 少跑了「${k}」`);
  }
  if (file === 'tools/check/locked.json') {
    const [a, b] = [parse(old), parse(now)];
    if (a.salt !== b.salt) out.push('locked.json 的 salt 換了，舊的雜湊會全部失效');
    Object.entries(a.campaigns).forEach(([code, { titles }], i) => {
      const left = new Set((b.campaigns?.[code]?.titles || []).map((t) => `${t.n} ${t.r} ${t.h}`));
      if (!b.campaigns?.[code]) out.push(`locked.json 拿掉了第 ${i + 1} 場`);
      else if (titles.some((t) => !left.has(`${t.n} ${t.r} ${t.h}`))) out.push(`locked.json 拿掉了第 ${i + 1} 場的標題`);
    });
  }
  if (file === 'tools/check/names.json') {
    const key = (e) => JSON.stringify(typeof e === 'string' ? { n: e } : e);
    const left = new Set((parse(now).names || []).map(key));
    const n = parse(old).names.filter((e) => !left.has(key(e)) && !left.has(JSON.stringify({ n: e.n }))).length;
    if (n) out.push(`names.json 拿掉或放寬了 ${n} 個人名`);
  }
  if (file === 'tools/check/test/_repo.js') {
    const keys = (t) => [.../const BAD = \{([^]*?)\n\};/.exec(t || '')?.[1].matchAll(/^\s*([\w\u4e00-\u9fff]+):/gm) || []].map((m) => m[1]);
    const left = keys(now);
    for (const k of keys(old)) if (!left.includes(k)) out.push(`紅線的壞樣本少了「${k}」`);
  }
  return out;
}
function loosened(file, old, now) {
  if (TEST.test(file)) return testFile(file, old, now);
  if (DATA.test(file)) return [`${file}：測試資料或基準${now === null ? '刪掉了' : '改了'}`];
  if (LIMITS.test(file)) return limits(file, old, now);
  if (FLOW.test(file)) return flow(file, old, now);
  if (file === FULL) { const [a, b] = [parse(old), parse(now)]; return Object.keys(a).filter((k) => a[k] === true && b[k] !== true).map((k) => `${file}：少了 ${k}`); }
  if (file === LIST) { const [a, b] = [parse(old).run || {}, parse(now).run || {}]; return Object.keys(a).filter((k) => a[k] !== b[k]).map((k) => `npm run check 少跑了「${k}」`); }
  if (file === 'package.json') {
    const [a, b] = [parse(old).scripts || {}, parse(now).scripts || {}];
    return Object.keys(a).filter((k) => /^check/.test(k) && !moreSteps(a[k], b[k])).map((k) => `package.json：${k} 原本的步驟要照順序都在，只准用 && 多加步驟`);
  }
  return [];
}
// changes：[{ file, old, now }]，內容是 Buffer 或 null。回傳 { bad, notes }
function judge(list) {
  const func = list.filter((c) => isFunc(c.file)).map((c) => c.file);
  // 有沒有改用位元組比：圖片轉成字串可能看不出差別
  const had = list.filter((c) => c.old !== null && !(c.now && c.old.equals(c.now)));
  const bad = had.flatMap((c) => onlyAdd(c.file, str(c.old), str(c.now))).map((s) => `把關的標準：${s}。這一類只准加，不准拿掉`);
  const loose = had.flatMap((c) => loosened(c.file, str(c.old), str(c.now)));
  if (loose.length && func.length) bad.push(...loose.map((s) => `把關的標準：同一筆改了功能（${func[0]} 等 ${func.length} 個檔），又動了既有的標準。${s}`), '把關的標準：把動到既有標準的部分單獨開一筆先合併，附改前改後兩組結果，由主控決定（手冊1 第 5.3 節）。要加新的，放在檔案最後或另開新檔');
  const notes = func.length ? [] : loose.map((s) => `把關的標準：這一筆動了既有的標準，主控要決定並記錄。${s}`);
  for (const c of had) if (c.file === 'tools/check/words-allow.json') { const n = (parse(str(c.now)).allow || []).length - parse(str(c.old)).allow.length; if (n > 0) notes.push(`把關的標準：字表的例外多了 ${n} 筆，看一下理由`); }
  return { bad, notes };
}
function check(root, list = changes(root)) {
  if (!list) return { bad: [], notes: ['把關的標準：不是合併請求，合併前已經查過'] };
  return judge(list);
}
module.exports = { check, judge, isFunc };

if (require.main === module) require('./run.js').finish('把關的標準', check(process.cwd()));
