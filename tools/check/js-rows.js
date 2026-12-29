// 把測試檔切成一句一句，不管原本分幾行寫。給 test-diff.js 比對用。
// 每一句：{ scope: 屬於誰, ctx: 外面包了哪些 if／for／try／fn（只留關鍵字）, text: 去掉空白與註解的整句, items: 拆開的字 }
// scope 像「/T:'測試名稱'#0/F:函式名稱#0」；同名的照出現順序編號。test('甲', …) 那一句自己也算在「甲」裡面。檔案最外層是空字串。
// 函式的內容自己另外算一句一句，外面那句只留 {…}。看不懂就丟錯，由呼叫的人當成改鬆。
'use strict';
const PUNCT = /^(?:\.\.\.|=>|===|!==|\*\*=|<<=|>>>|\?\?=|&&=|\|\|=|==|!=|<=|>=|&&|\|\||\?\?|\?\.|\+\+|--|\+=|-=|\*=|\/=|\*\*|<<|>>|[{}()[\];,<>+\-*/%&|^!~?:=.@#])/;
const WORDS = new Set('return typeof case of in delete void throw new else do await yield instanceof'.split(' '));

function lex(s) {
  const out = [];
  let i = 0;
  let nl = false;
  const push = (t, v) => { out.push({ t, v, nl }); nl = false; };
  const quoted = (q) => { let j = i + 1; while (j < s.length && s[j] !== q) { if (s[j] === '\n') throw new Error('字串沒有結尾'); j += s[j] === '\\' ? 2 : 1; } if (j >= s.length) throw new Error('字串沒有結尾'); return j + 1; };
  const template = (from) => {
    let j = from + 1;
    while (j < s.length && s[j] !== '`') {
      if (s[j] === '\\') { j += 2; continue; }
      if (s[j] === '$' && s[j + 1] === '{') {
        let deep = 1;
        for (j += 2; j < s.length && deep; j++) { if (s[j] === '`') j = template(j) - 1; else if (s[j] === '{') deep++; else if (s[j] === '}') deep--; }
        continue;
      }
      j++;
    }
    if (j >= s.length) throw new Error('樣板字串沒有結尾');
    return j + 1;
  };
  while (i < s.length) {
    const rest = s.slice(i, i + 200);
    const sp = /^\s+/.exec(rest);
    if (sp) { if (sp[0].includes('\n')) nl = true; i += sp[0].length; continue; }
    if (rest.startsWith('//') || (i === 0 && rest.startsWith('#!'))) { const e = s.indexOf('\n', i); i = e < 0 ? s.length : e; continue; }
    if (rest.startsWith('/*')) { const e = s.indexOf('*/', i + 2); if (e < 0) throw new Error('註解沒有結尾'); if (s.slice(i, e).includes('\n')) nl = true; i = e + 2; continue; }
    if (s[i] === '"' || s[i] === "'") { const e = quoted(s[i]); push('lit', `'${s.slice(i + 1, e - 1).replace(/\\(["'])/g, '$1')}'`); i = e; continue; }
    if (s[i] === '`') { const e = template(i); push('lit', s.slice(i, e)); i = e; continue; }
    const num = /^(?:0[xob][\da-f_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:e[+-]?\d+)?)n?/i.exec(rest);
    if (num) { push('lit', num[0].replace(/_/g, '')); i += num[0].length; continue; }
    const id = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*/u.exec(rest);
    if (id) { push('id', id[0]); i += id[0].length; continue; }
    const last = out[out.length - 1];
    if (s[i] === '/' && (!last || (last.t === 'p' && ![')', ']', '}'].includes(last.v)) || (last.t === 'id' && WORDS.has(last.v)))) {
      let j = i + 1;
      for (let set = false; j < s.length && (set || s[j] !== '/'); j++) { if (s[j] === '\n') throw new Error('正規式沒有結尾'); if (s[j] === '\\') j++; else if (s[j] === '[') set = true; else if (s[j] === ']') set = false; }
      j++;
      while (/[a-z]/.test(s[j] || '')) j++;
      push('lit', s.slice(i, j)); i = j; continue;
    }
    const p = PUNCT.exec(rest);
    if (!p) throw new Error(`看不懂「${s[i]}」`);
    push('p', p[0]); i += p[0].length;
  }
  return out;
}
const show = (items) => {
  let out = '';
  for (const x of items) {
    const v = x.parts ? `${x.v}${x.parts.map(show).join(',')}${{ '(': ')', '[': ']', '{': '}' }[x.v]}` : x.v;
    out += /[\w$\u0080-\uffff]$/.test(out) && /^[\w$\u0080-\uffff'"`]/.test(v) ? ` ${v}` : v;
  }
  return out;
};
function rows(src) {
  const k = lex(src);
  const out = [];
  let i = 0;
  const is = (v, at = i) => k[at]?.t === 'p' && k[at].v === v;
  const seen = new Map();
  const nth = (name) => { const n = seen.get(name) || 0; seen.set(name, n + 1); return `${name}#${n}`; };
  let scope = '';
  let current = []; // 正在讀的那一句，用來認出 test('名稱', () => {
  // 這一句替誰開了新的範圍：測試，或有名字的函式。同一句只編一次號
  const isTest = (items) => items[0]?.t === 'id' && /^(?:test|it|describe)$/.test(items[0].v) && (k[items.at + 1]?.v === '(' || (k[items.at + 1]?.v === '.' && /^(?:skip|only|todo)$/.test(k[items.at + 2]?.v)));
  function own(items) {
    if (items.own !== undefined) return items.own;
    const w = items[0]?.t === 'id' ? items[0].v : '';
    if (isTest(items)) return (items.own = nth(`${scope}/T:${k.slice(items.at, items.at + 6).find((y) => y.t === 'lit')?.v || '沒有名稱'}`));
    const name = /^(?:const|let|var|function|class)$/.test(w) ? items[1] : w === 'async' && items[1]?.v === 'function' ? items[2] : null;
    return (items.own = name?.t === 'id' ? nth(`${scope}/F:${name.v}`) : '');
  }
  const emit = (ctx, items) => {
    if (!items.length) return;
    const mine = isTest(items) ? own(items) : scope;
    out.push({ scope: mine, ctx, items, text: show(items) });
  };
  function group() {
    const v = k[i++].v;
    const end = { '(': ')', '[': ']', '{': '}' }[v];
    const parts = [[]];
    while (!is(end)) {
      if (i >= k.length) throw new Error('括號沒有關');
      if (is(',') || is(';')) { i++; parts.push([]); } else parts[parts.length - 1].push(...item(parts[parts.length - 1], []));
    }
    i++;
    if (!parts[parts.length - 1].length) parts.pop();
    return { t: 'g', v, parts };
  }
  let outer = [];
  function item(before, head) {
    const x = k[i];
    if (x.t !== 'p') { i++; return [x]; }
    if (x.v === '(' || x.v === '[') return [group()];
    if (x.v === '{') {
      const p = before[before.length - 1];
      const block = !p ? head !== null && !head.length && before.top : (p.t === 'g' && p.v === '(') || (p.t === 'p' && p.v === '=>') || (p.t === 'id' && /^(?:else|try|do|finally|catch|static)$/.test(p.v))
        || before.some((y) => y.t === 'id' && y.v === 'class') || (p.t === 'p' && p.v === ':' && before[0].t === 'id' && /^(?:case|default)$/.test(before[0].v));
      if (!block) return [group()];
      i++;
      const save = outer;
      if (before[0]?.t === 'id' && /^(?:if|else|for|while|do|switch|try|catch|finally|case|default)$/.test(before[0].v)) outer = [...outer, before[0].v];
      const [was, cur] = [scope, current];
      if (outer === save) { // 不是 if、for 這一類，就是函式或類別
        const to = own(cur);
        if (to) scope = to; else outer = [...outer, 'fn'];
      }
      block_('}');
      outer = save; scope = was; current = cur;
      return [{ t: 'p', v: '{…}', block: true }];
    }
    if ([')', ']', '}'].includes(x.v)) throw new Error('括號對不起來');
    i++;
    return [x];
  }
  const GO = new Set(', . + - * / % = => ( [ && || ?? ? : < > <= >= == === != !== += -= ?. ! & | ^ ...'.split(' '));
  function block_(end) {
    while (true) {
      if (i >= k.length) { if (end) throw new Error('大括號沒有關'); return; }
      if (end && is(end)) { i++; return; }
      statement();
    }
  }
  function statement() {
    const items = [];
    items.top = true;
    items.at = i;
    current = items;
    while (i < k.length) {
      if (is(';')) { i++; break; }
      if (is('}')) break;
      const x = k[i];
      const p = items[items.length - 1];
      if (p && x.nl && !(p.t === 'p' && GO.has(p.v)) && !(x.t === 'p' && GO.has(x.v) && !['(', '[', '!', '...'].includes(x.v)) && !(p.t === 'id' && WORDS.has(p.v)) && !(x.t === 'id' && ['of', 'in', 'instanceof'].includes(x.v))) break;
      const [y] = item(items, []);
      items.push(y);
      if (y.block) { if (is(';')) i++; break; }
      // if (…) 一句、else 一句：前面那半是包在外面的條件，後面自己算一句
      const w = items[0].t === 'id' ? items[0].v : '';
      const head = (/^(?:if|for|while)$/.test(w) && y.t === 'g' && y.v === '(') || (w === 'else' && items.length === 1);
      if (head && i < k.length && !is('{')) {
        emit(outer, items);
        const save = outer;
        outer = [...outer, items[0].v];
        statement();
        outer = save;
        return;
      }
    }
    emit(outer, items);
  }
  block_(null);
  return out;
}
module.exports = { rows, show };
