// 把關的標準（手冊1 第 5.3 節）：同一筆合併既改功能、又改鬆既有的標準，就變紅。只收緊、只加新測試的不會紅。
// 單獨一筆改鬆會過，但會列出來：要附改前改後兩組結果，由主控決定並記一行。
// 紅線的壞樣本、鎖住名單、人名清單只准加：拿掉的話，單獨一筆也紅。
// 看得懂的：測試檔（一句一句比，跨行、對照表都算）、跳過測試；測試資料與基準圖；上限檔的硬保護；check 跑哪些項目。
// 既有測試檔裡改掉或不見的句子，要說得出為什麼沒有變鬆；說不出來的一律當成改鬆。做法與限制見 docs/howto/check/README.md。
'use strict';
const { changes } = require('./lib.js');
const { rows, show } = require('./js-rows.js');

const TEST = /\.test\.m?js$|(^|\/)test\/.*\.m?js$/;
const RUNS = /\.test\.m?js$/; // 會被當成測試跑的；搬到別種檔名等於不跑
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
const NUM = /-?\d+(?:\.\d+)?(?:e-?\d+)?/gi;

// 逐行對：舊檔有、新檔沒有的行
function lost(a, b) {
  const pool = new Map();
  for (const l of b) pool.set(l, (pool.get(l) || 0) + 1);
  return a.filter((l) => { const n = pool.get(l) || 0; if (n) pool.set(l, n - 1); return !n; });
}
// 一句 assert 的「預期」那一半：方法、比較符號、最後一個參數、裡面的門檻。只改呼叫方式、沒改預期的，簽名相同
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
// 比較符號和它右邊的東西；左邊是字面值的也算（0.05 > err()）
const cmp = (t) => [...t.matchAll(/((?<![\w.])-?(?:\d[\w.]*|'[^']*'))?\s*(===|!==|==|!=|<=|>=|<|(?<!=)>)\s*(-?[\w.'"]+)/g)].map((x) => (x[1] || '') + x[2] + x[3]).join(' ');
// 這一段裡全部的字面值與比較、邏輯符號；看不懂就整段都算
const values = (t) => { try { return facts(rows(`(${t})`)[0].items).join(' '); } catch { return t; } };
function sign(l) {
  const all = [...l.matchAll(/\bassert(?:\.(\w+))?\s*\(/g)];
  if (all.length) {
    const head = l.slice(0, all[0].index).replace(/^((?:test|it|describe)(?:\.\w+)?\()(?:'[^']*'|`[^`]*`)/, '$1');
    return (/&&|\|\||\?|=>|function|await/.test(head) ? head : '') + all.map((m) => { // 前面多了條件、包進函式、少了 await，都不算同一句
      const a = args(l.slice(m.index + m[0].length));
      const x = a[0] || '';
      const one = !m[1] || ['ok', 'throws', 'doesNotThrow', 'rejects', 'fail'].includes(m[1]);
      if (m[1] === 'throws' || m[1] === 'rejects') return `${m[1]}|${a[1] || ''}`;
      // 只有一個參數的，和「某個條件是不是 true」的：整個條件都是預期。沒有任何值就比整句
      if (one || /^(?:true|false)$/.test(a[1] || '')) return `${m[1] || 'ok'}|${values(x) || x}|${cmp(x)}|${one ? '' : a[1]}`;
      return `${m[1]}|${a.slice(1, 2).join()}|${cmp(x)}`;
    }).join('；');
  }
  const e = /\bexpect\b.*?\)\s*\.(.*)$/.exec(l);
  return e ? `expect|${e[1]}` : `raw|${l}`;
}
// 是不是收緊：只認「整句就是一個正面的比較」，其他寫法一律當成改了預期值。
// 認得：assert(a < 0.05)、assert.ok(0.05 > a)、assert.strictEqual(a < 0.05, true)、assert.ok([12, 14].includes(a))。
// 門檻放在 filter、some、!(…)、「, false」、先存成變數裡時，數字變小可能是放寬，工具分不出來，不判。
function positive(r) {
  const [head, dot, how, g] = r.items[1]?.parts ? [r.items[0], null, { v: 'ok' }, r.items[1]] : r.items;
  if (head?.v !== 'assert' || (dot && dot.v !== '.') || g?.v !== '(' || !g.parts?.length || r.items.length !== (dot ? 4 : 2)) return null;
  const isTrue = /^(?:strictEqual|equal)$/.test(how.v) && g.parts[1] && show(g.parts[1]) === 'true';
  if (how.v !== 'ok' && !isTrue) return null;
  const [x, ...more] = g.parts;
  const rest = `${how.v}|${more.map(show).join()}`;
  if (x.length === 4 && x[0].v === '[' && x[0].parts && x[1].v === '.' && x[2].v === 'includes' && x[3].parts) return { rest: `${rest}|${show(x.slice(1))}`, list: x[0].parts.map(show) };
  const ops = x.filter((t) => t.t === 'p' && (OPS.has(t.v) || t.v === '?' || t.v === ':' || t.v === '=>' || t.v === ','));
  if (ops.length !== 1 || !/^[<>]=?$/.test(ops[0].v)) return null;
  const at = x.indexOf(ops[0]);
  const num = (p) => { const m = /^-?[\d.]+(?:e[+-]?\d+)?$/i.exec(show(p)); return m ? Number(m[0]) : null; };
  const [l, h] = [num(x.slice(0, at)), num(x.slice(at + 1))];
  if ((l === null) === (h === null)) return null; // 剛好一邊是數字
  return { rest: `${rest}|${ops[0].v}|${l === null ? show(x.slice(0, at)) : ''}|${h === null ? show(x.slice(at + 1)) : ''}`, limit: l ?? h, up: (ops[0].v[0] === '<') === (h === null) };
}
function tighter(a, b) {
  const [x, y] = [positive(a), positive(b)];
  if (!x || !y || x.rest !== y.rest) return false;
  if (x.list) return Boolean(y.list?.length) && y.list.every((v) => x.list.includes(v));
  return x.up ? y.limit >= x.limit : y.limit <= x.limit;
}
const bone = (l) => l.replace(NUM, '#');
// 一句話裡「可能是答案」的東西，照順序：字面值、比較與邏輯符號；寫在陣列、物件裡的名稱也算（inData 給 'all' 就每個名稱都算）
const OPS = new Set('=== !== == != < > <= >= ! && || ??'.split(' '));
const VALUE = /^(?:true|false|null|undefined|NaN|Infinity)$/;
function facts(items, inData = false) {
  return items.flatMap((x) => (x.parts ? [...(x.v === '(' ? [] : [x.v]), ...x.parts.flatMap((p) => facts(p, inData === 'all' ? 'all' : x.v !== '('))]
    : x.t === 'lit' || (x.t === 'p' && OPS.has(x.v)) || (x.t === 'id' && (inData || VALUE.test(x.v))) ? [x.v] : []));
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 拿來一列一列跑的對照表（for … of 後面的）多一列是加測試；既有的列要原封不動、順序一樣。別處的清單多了東西，分不出是不是預期值，不放行
function grown(r, n, loops) {
  const loop = r.items[0].v === 'for';
  const name = /^(?:const|let|var) ([\w$]+)=/.exec(n.text)?.[1];
  if (loop ? n.items[0].v !== 'for' : !name || !loops.has(name)) return false;
  const [a, b] = [r, n].map((x) => (loop ? x.items.find((y) => y.parts)?.parts[0] || [] : x.items));
  if (a.length !== b.length || !a.length) return false;
  const last = a.length - 1;
  const [x, y] = [a[last], b[last]];
  if (!x.parts || !y.parts || x.v !== y.v || x.v === '(' || !same(facts(a.slice(0, last)), facts(b.slice(0, last)))) return false;
  let k = 0;
  for (const p of y.parts) if (k < x.parts.length && same(facts(x.parts[k], true), facts(p, true))) k++;
  return k === x.parts.length;
}
const covers = (a, b, loops) => same(facts(a.items), facts(b.items)) || grown(a, b, loops);
const TESTS = /^(?:test|it|describe)$/;
// 測試的名稱不是預期：test('甲', …) 改名不算
function unnamed(r) {
  const [head, ...rest] = r.items;
  const at = rest.findIndex((x) => x.v === '(' && x.parts);
  if (!TESTS.test(head.v) || at < 0 || rest[at].parts[0]?.[0]?.t !== 'lit') return r;
  const items = [head, ...rest.slice(0, at), { ...rest[at], parts: [[], ...rest[at].parts.slice(1)] }, ...rest.slice(at + 1)];
  return { ...r, items };
}
const isLoad = (r) => !/\.json['"]|\b(?:assert|expect|test|it|describe)\b/.test(r.text) && /^(?:import\b|export\b.*\bfrom\b|(?:const|let|var)[^=]*=(?:await import|require)\((?:'[^']*'|"[^"]*")\)[\w.]*$)/.test(r.text) || r.text === "'use strict'";
// 包在外面的條件只准變少：多包一層 if、try，檢查就可能不會跑
const inside = (a, b) => !lost(b.ctx, a.ctx).length;
// 舊的一句在新檔裡找不到一樣的：說得出沒有變鬆就回傳空字串
function why(r, fresh, loops) {
  if (isLoad(r)) return '';
  const l = r.text;
  const hard = CALL.test(l);
  const take = (ok) => { const i = fresh.findIndex((n) => inside(r, n) && ok(n)); if (i >= 0) fresh.splice(i, 1); return i >= 0; };
  if (take((n) => n.text === l)) return '';
  const head = /^(?:if|for|while|do|switch|case|else)\b/.test(l); // 要不要跑、跑幾次：名稱也要一樣，數字變小不算收緊
  if (head) return take((n) => same(facts(r.items, 'all'), facts(n.items, 'all')) || grown(r, n, loops)) ? '' : '要不要跑檢查、跑幾次的那一句改了';
  if (take((n) => tighter(r, n))) return '';
  if (hard) { if (!sign(l).startsWith('raw') && take((n) => sign(n.text) === sign(l))) return ''; } else {
    const old = unnamed(r);
    const have = facts(old.items);
    const call = !/^(?:const|let|var|return|function|async function|class)\b|^[\w$.]+=/.test(l);
    if (!have.length && !call) return ''; // 沒有任何值的宣告：只是準備工作
    const list = /accept|anyOf|allow|可接受|\.(?:includes|some)\(/i.test(l);
    const who = (x) => /^(?:await )?[\w$.]*/.exec(x.text)[0]; // 直接呼叫的要叫同一個函式：hit(r) 換成 skip(r) 不算同一句
    if (take((n) => (!call || who(n) === who(r)) && !CALL.test(n.text) && (list ? same(have, facts(unnamed(n).items)) : covers(old, unnamed(n), loops)))) return '';
  }
  if (fresh.some((n) => n.text === l)) return '被包進新的條件裡，可能不會跑';
  return fresh.some((n) => bone(n.text) === bone(l)) ? '改了預期值或放寬了容許值' : '既有的檢查不見了，或改了預期值';
}
const key = (r) => `${r.ctx.join()}\n${r.text}`;
function testFile(file, old, now, moved) {
  let a;
  let b;
  try { [a, b] = [rows(old), rows(now)]; } catch (e) { return [`${file}：看不懂這個檔（${e.message}），當成改鬆`]; }
  const out = [];
  const minus = (x, y) => { const pool = lost(x.map(key), y.map(key)); return x.filter((r) => { const i = pool.indexOf(key(r)); if (i >= 0) pool.splice(i, 1); return i >= 0; }); };
  const fresh = minus(b, a);
  const loops = new Set(b.flatMap((r) => (r.items[0].v === 'for' ? [...r.text.matchAll(/ ?of(?: |\b)(?:Object\.\w+\()?([\w$]+)/g)].map((m) => m[1]) : [])));
  const isTest = (r) => TESTS.test(r.items[0].v);
  let gave = 0; // 搬到新檔的測試有幾個
  for (const r of minus(a, b)) {
    const m = moved.findIndex((n) => (n.runs || !RUNS.test(file)) && n.text === r.text && inside(r, n));
    if (m >= 0) { moved.splice(m, 1); if (isTest(r)) gave++; continue; }
    const w = why(r, fresh, loops);
    if (w) out.push(`${file}：${w}「${r.text.length > 70 ? `${r.text.slice(0, 70)}…` : r.text}」`);
  }
  const count = (list, re) => list.reduce((n, r) => n + (r.text.match(re) || []).length, 0);
  const off = /\b(?:test|it|describe)\.(?:skip|todo|only)\b|\bskip:(?!false)|\btodo:(?!false)/g;
  if (count(b, off) > count(a, off)) out.push(`${file}：多了跳過的測試`);
  const quit = (list) => list.filter((r) => /\b(?:t|this|ctx|context)\.(?:skip|todo)\(|\bprocess\.exit\(/.test(r.text)).length;
  const had = new Set(a.map((r) => r.owner).filter(Boolean));
  if (quit(b) > quit(a) || fresh.some((r) => had.has(r.owner) && /^return\b/.test(r.text))) out.push(`${file}：既有的測試裡多了提早離開，後面的檢查可能不會跑`);
  if (b.filter(isTest).length + gave < a.filter(isTest).length) out.push(`${file}：測試的數目變少`);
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
  const added = list.filter((c) => TEST.test(c.file) && c.old === null && c.now).flatMap((c) => { try { return rows(str(c.now)).map((r) => ({ ...r, runs: RUNS.test(c.file) })); } catch { return []; } });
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
