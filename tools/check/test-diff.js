// 既有的測試檔有沒有被改鬆（standards.js 用）。原則：既有的測試一字不動，要加就加新的測試。
// 每一個測試、每一個有名字的函式各自比：舊的句子照順序都要在，新的句子只能插進來，而且插進來的不可以影響舊的。
// 舊的句子換掉時，只認三種沒有變鬆的換法，而且要一句換一句：門檻變嚴（tighter）、只改被呼叫的名稱或參數的包法（renamed）、對照表多幾列（grown）。
// 其他一律當成改鬆。別的測試、新加的測試裡有一樣的句子，不能拿來抵。已知看不到的寫在 docs/howto/check/README.md。
'use strict';
const path = require('path').posix;
const { rows, show } = require('./js-rows.js');
const RUNS = /\.test\.m?js$/; // 會被當成測試跑的；搬到別種檔名等於不跑
const OPS = new Set('=== !== == != < > <= >= ! && || ??'.split(' '));
const VALUE = /^(?:true|false|null|undefined|NaN|Infinity)$/;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const key = (r) => `${r.ctx.join()}\n${r.text}`;
const lits = (items) => items.flatMap((x) => (x.parts ? x.parts.flatMap(lits) : x.t === 'lit' || (x.t === 'p' && OPS.has(x.v)) || (x.t === 'id' && VALUE.test(x.v)) ? [x.v] : []));

// —— 換法一：整句就是一個正面的比較，門檻變嚴 ——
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
  const ops = x.filter((t) => t.t === 'p' && (OPS.has(t.v) || ['?', ':', '=>', ','].includes(t.v)));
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

// —— 換法二：只改了被呼叫的名稱，或把參數包進物件 ——
// 字面值、比較符號、其他名稱、呼叫幾次都一樣；而且舊的名稱在整個新檔裡都不見了、新的名稱原本沒有用過，才算是改名，不然是換成別的東西來檢查
const calls = (items) => items.flatMap((x, i) => (x.parts ? [...(x.v === '(' && items[i - 1]?.t === 'id' ? [items[i - 1].v] : []), ...x.parts.flatMap(calls)] : []));
const names = (items, inObject = false) => items.flatMap((x, i) => (x.parts ? x.parts.flatMap((p) => names(p, x.v === '{'))
  : x.t !== 'id' || VALUE.test(x.v) || (items[i + 1]?.v === '(' && items[i + 1].parts) || (inObject && i === 0 && items[1]?.v === ':') ? [] : [x.v]));
const FIXED = /^(?:assert|expect|require|test|it|describe|if|for|while|switch|ok|equal|notEqual|strictEqual|notStrictEqual|deepEqual|deepStrictEqual|notDeepStrictEqual|throws|doesNotThrow|rejects|doesNotReject|match|doesNotMatch|filter|some|every|find|map|Math|max|min|abs)$/;
function renamed(a, b, left, before) {
  const [x, y] = [calls(a.items), calls(b.items)];
  if (callee(a) !== callee(b)) return false; // 整句就是呼叫某個檢查函式的，那個函式不可以換
  if (/^(?:if|for|while|do|switch|case|else)\b/.test(a.text) || !same(lits(a.items), lits(b.items)) || !same(names(a.items), names(b.items)) || x.length !== y.length) return false;
  return x.every((n, i) => n === y[i] || (!FIXED.test(n) && !FIXED.test(y[i]) && !left.has(n) && !before.has(y[i])));
}

// —— 換法三：拿來一列一列跑的對照表（for … of 後面的）多幾列；既有的列原封不動、順序一樣 ——
function grown(a, b, loops) {
  const loop = a.items[0].v === 'for';
  const name = /^(?:const|let|var) ([\w$]+)=/.exec(a.text)?.[1];
  if (loop ? b.items[0].v !== 'for' : !name || !loops.has(name)) return false;
  const [p, q] = [a, b].map((r) => (loop ? r.items.find((y) => y.parts)?.parts[0] || [] : r.items));
  const [x, y] = [p[p.length - 1], q[q.length - 1]];
  if (p.length !== q.length || !x?.parts || !y?.parts || x.v !== y.v || x.v === '(' || show(p.slice(0, -1)) !== show(q.slice(0, -1))) return false;
  if (loop && show(a.items.slice(2)) !== show(b.items.slice(2))) return false;
  let k = 0;
  for (const c of y.parts) if (k < x.parts.length && show(x.parts[k]) === show(c)) k++;
  return k === x.parts.length;
}

// —— 引用：每個名稱是從哪裡來的 ——
const target = (file, spec) => (spec.startsWith('.') ? path.normalize(path.join(path.dirname(file), spec)).replace(/(\/index)?\.m?js$/, '') : spec.replace(/^node:/, ''));
function load(r, file) {
  const m = /^(?:const|let|var) ?(\{[^{}=]*\}|[\w$]+)=(?:await import|require)\('([^']+)'\)([\w.$]*)$/.exec(r.text) || /^import ?(\{[^{}]*\}|\*as [\w$]+|[\w$]+) ?from ?'([^']+)'()$/.exec(r.text);
  if (!m || m[2].endsWith('.json')) return null;
  const from = target(file, m[2]);
  const one = m[1][0] !== '{';
  const list = one ? [m[1]] : m[1].slice(1, -1).split(',').filter(Boolean);
  return new Map(list.map((e) => { const [what, as] = e.split(/:| as /); const n = (one ? e.replace(/^\*as /, '') : as || what).trim(); return [n, { from, what: one ? `整個${m[3]}` : `${what.trim()}${m[3]}` }]; }));
}
const loads = (list, file) => new Map(list.flatMap((r) => [...(load(r, file) || [])]));
const deleted = (gone, from) => gone.some((f) => f.replace(/(\/index)?\.m?js$/, '') === from);

const ids = (items) => items.flatMap((x, i) => (x.parts ? x.parts.flatMap(ids) : x.t === 'id' && items[i - 1]?.v !== '.' && !VALUE.test(x.v) ? [x.v] : []));
// 這一句宣告了哪些名稱
function declares(r) {
  const [w, x, y] = r.items;
  if (w.v === 'function' || w.v === 'class') return x?.t === 'id' ? [x.v] : [];
  if (w.v === 'async' && x?.v === 'function') return y?.t === 'id' ? [y.v] : [];
  if (!/^(?:const|let|var)$/.test(w.v)) return [];
  const eq = r.items.findIndex((t) => t.v === '=');
  const pick = (p) => p.flatMap((t, i) => (t.parts ? t.parts.flatMap(pick) : t.t === 'id' && p[i + 1]?.v !== ':' ? [t.v] : []));
  return pick(r.items.slice(1, eq < 0 ? undefined : eq));
}
const callee = (r) => /^(?:await )?([\w$.]+)\(/.exec(r.text)?.[1];

// 插進既有測試或檔案最外層的新句子，會不會影響舊的
function harm(n, used, known) {
  if (/^(?:if|for|while|do|switch|case|default|else|try|catch|finally)\b/.test(n.text) || n.text === "'use strict'") return '';
  if (/^(?:await )?(?:assert(?:\.\w+)?|expect)\(/.test(n.text)) return '';
  const d = declares(n);
  if (d.length) { const hit = d.find((x) => used.has(x)); return hit ? `多了一個「${hit}」，會蓋掉原本用的那一個` : ''; }
  if (known.has(callee(n))) return '';
  return '既有的測試裡多了檢查以外的動作';
}

// 照順序對齊：回傳一段一段 { gone: 舊的, fresh: 新的 }
function hunks(a, b) {
  const [x, y] = [a.map(key), b.map(key)];
  const t = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  let cur = { gone: [], fresh: [] };
  const cut = () => { if (cur.gone.length || cur.fresh.length) out.push(cur); cur = { gone: [], fresh: [] }; };
  for (let i = 0, j = 0; i < x.length || j < y.length;) {
    if (i < x.length && j < y.length && x[i] === y[j]) { cut(); i++; j++; } else if (j >= y.length || (i < x.length && t[i + 1][j] >= t[i][j + 1])) cur.gone.push(a[i++]); else cur.fresh.push(b[j++]);
  }
  cut();
  return out;
}
const group = (list) => { const m = new Map([['', []]]); for (const r of list) m.set(r.scope, [...(m.get(r.scope) || []), r]); return m; };
const brief = (r) => `「${r.text.length > 70 ? `${r.text.slice(0, 70)}…` : r.text}」`;
const top = (scope) => scope.split(/(?<=#\d+)(?=\/)/)[0];

function testFile(file, old, now, { added = [], gone = [] } = {}) {
  let a;
  let b;
  try { [a, b] = [rows(old), rows(now)]; } catch (e) { return [`${file}：看不懂這個檔（${e.message}），當成改鬆`]; }
  const out = [];
  const say = (s) => out.push(`${file}：${s}`);
  const [A, B] = [group(a), group(b)];
  const loops = new Set(a.flatMap((r) => (r.items[0].v === 'for' ? [...r.text.matchAll(/\bof ?(?:Object\.\w+\()?([\w$]+)/g)].map((m) => m[1]) : [])));
  const left = new Set(b.flatMap((r) => calls(r.items)));
  const before = new Set(a.flatMap((r) => calls(r.items)));
  const known = new Set(a.map(callee).filter(Boolean));
  const local = new Set(a.filter((r) => r.scope).flatMap(declares));
  const inTop = (s) => new Set(a.filter((r) => (s ? top(r.scope) === top(s) : true)).flatMap((r) => ids(r.items)).filter((n) => s || !local.has(n)));
  const missing = new Set();
  if (!now.trim()) for (const k of A.keys()) if (k) missing.add(top(k)); // 整個檔刪掉
  if (now.trim()) for (const [scope, list] of A) {
    const mine = B.get(scope);
    if (!mine) { missing.add(top(scope)); continue; }
    const used = inTop(scope);
    // 引用
    const [from, to] = [loads(list, file), loads(mine, file)];
    for (const [n, x] of to) {
      const was = from.get(n);
      if (was ? (was.from !== x.from && !deleted(gone, was.from)) || was.what !== x.what : used.has(n)) say(`「${n}」換成從別的地方引用`);
    }
    // 對照表多幾列的，先對起來
    const plain = (l) => l.filter((r) => !load(r, file));
    const next = plain(mine);
    const past = plain(list).map((r) => { const i = next.findIndex((n) => n.text !== r.text && same(n.ctx, r.ctx) && declares(r).length && same(declares(r), declares(n)) && grown(r, n, loops)); return i >= 0 ? next[i] : r; });
    for (const h of hunks(past, next)) {
      if (!h.gone.length) { for (const n of h.fresh) { const w = harm(n, used, known); if (w) say(`${w}${brief(n)}`); } continue; }
      const pair = h.gone.length === h.fresh.length;
      h.gone.forEach((r, i) => {
        const n = h.fresh[i];
        if (pair && same(r.ctx, n.ctx) && (tighter(r, n) || renamed(r, n, left, before) || grown(r, n, loops))) return;
        say(`${next.some((x) => x.text === r.text) ? '換了順序或包進新的條件裡，可能不會跑' : '改了預期值、放寬了容許值，或既有的檢查不見了'}${brief(r)}`);
      });
    }
  }
  // 整個測試搬到新檔：內容、用到的函式與引用都要一樣
  const parsed = added.filter((d) => RUNS.test(d.file) || !RUNS.test(file)).flatMap((d) => { try { return [{ file: d.file, g: group(rows(d.text)) }]; } catch { return []; } });
  const whole = !now.trim() && parsed.some((d) => moved('', A, d, file, gone));
  if (!whole) {
    for (const t of missing) if ((now.trim() || t.startsWith('/T:')) && !parsed.some((d) => moved(t, A, d, file, gone))) say(`整個測試或函式不見了${brief({ text: t.replace(/^\/[TF]:|#\d+$/g, '') })}（改名也算，要單獨一筆）`);
    // 不屬於任何測試的檢查、迴圈、前置動作
    if (!now.trim()) for (const r of A.get('')) if (!load(r, file) && !declares(r).length && r.text !== "'use strict'" && !parsed.some((d) => d.g.get('').some((n) => key(n) === key(r)))) say(`整個檔不見了，這一句沒有搬到新檔${brief(r)}`);
    if (!now.trim() && !RUNS.test(file)) say('整個檔不見了');
  }
  const off = /\b(?:test|it|describe)\.(?:skip|todo|only)\b|\bskip:(?!false)|\btodo:(?!false)|\b(?:t|this|ctx|context)\.(?:skip|todo)\(|\bprocess\.exit\(/g;
  const count = (list) => list.reduce((n, r) => n + (r.text.match(off) || []).length, 0);
  if (count(b) > count(a)) say('多了跳過的測試或提早離開');
  return out;
}
function moved(t, A, to, file, gone) {
  const [src, dst] = [A.get(''), to.g.get('')];
  const text = (l) => (l || []).map(key).join('\n\n');
  const under = (s) => [...A.keys()].filter((k) => (s ? top(k) === s : true));
  const need = under(t);
  const rowsOf = (s) => s.flatMap((k) => A.get(k));
  // 用到的東西一路找下去
  const used = new Set(rowsOf(need).flatMap((r) => ids(r.items)));
  for (let n = -1; n !== used.size;) {
    n = used.size;
    for (const r of src) if (declares(r).some((x) => used.has(x))) { for (const x of ids(r.items)) used.add(x); for (const x of declares(r)) for (const k of under(`/F:${x}#0`)) { if (!need.includes(k)) need.push(k); for (const y of A.get(k)) for (const z of ids(y.items)) used.add(z); } }
  }
  if (!need.filter((k) => k || !t).every((k) => { const [x, y] = [A.get(k), to.g.get(k)].map((l) => (l || []).filter((r) => !load(r, ''))); return text(x) === text(y); })) return false;
  const have = new Set(dst.map(key));
  if (src.some((r) => !load(r, '') && declares(r).some((x) => used.has(x)) && !have.has(key(r)))) return false;
  const [from, into] = [loads(src, file), loads(dst, to.file)];
  for (const [n, x] of from) if (used.has(n) && !(into.get(n)?.what === x.what && (into.get(n).from === x.from || deleted(gone, x.from)))) return false;
  const old = new Set(src.map(key));
  return dst.every((r) => old.has(key(r)) || load(r, '') || !harm(r, used, new Set()));
}
module.exports = { testFile };
