// 用 typescript 真的讀懂程式與註解，不用文字比對：同一件事換一種寫法（跨行、換標記、換語法）一樣看得到。
// 給 deps.js、public.js、tools/build/index.js 用。要先跑過 npm ci --ignore-scripts
'use strict';
const { line } = require('./lib.js');

const lib = () => { try { return require('typescript'); } catch { throw new Error('沒有 typescript，先跑 npm ci --ignore-scripts'); } };
const parse = (f, src) => { const ts = lib(); return ts.createSourceFile(f, src, ts.ScriptTarget.ES2023, true, /\.[cm]?tsx?$/.test(f) ? ts.ScriptKind.TS : ts.ScriptKind.JS); };
// 每一個節點走一次；inDoc＝在註解的型別裡
function visit(node, fn, inDoc = false, seen = new Set()) {
  if (seen.has(node)) return;
  seen.add(node);
  fn(node, inDoc);
  for (const d of node.jsDoc || []) visit(d, fn, true, seen);
  lib().forEachChild(node, (c) => visit(c, fn, inDoc, seen));
}

const HOLE = '${…}'; // 變數的位置
// 路徑那一格的字，變數換成 HOLE：固定的那幾段照樣看得出往哪個資料夾。整個就是一個變數是 null
function words(e) {
  const ts = lib();
  const go = (x) => {
    if (ts.isStringLiteralLike(x)) return x.text;
    if (ts.isTemplateExpression(x)) return x.head.text + x.templateSpans.map((s) => go(s.expression) + s.literal.text).join('');
    if (ts.isParenthesizedExpression(x)) return go(x.expression);
    if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.PlusToken) return go(x.left) + go(x.right);
    return HOLE;
  };
  const s = e ? go(e) : HOLE;
  return s === HOLE && !(e && ts.isTemplateExpression(e)) ? null : s;
}
// 這個檔引用了誰：[{ spec, line, type, open }]。spec 是 null＝整個用算的，看不出是哪個檔；open＝載入的檔名是算出來的；type＝只在註解裡當型別
function refs(f, src) {
  const ts = lib();
  const tree = parse(f, src);
  const out = [];
  const add = (n, e, type, load = true) => {
    const spec = words(e);
    if (spec !== null || load) out.push({ spec, line: line(src, n.getStart(tree)), type, open: load && !(e && ts.isStringLiteralLike(e)) });
  };
  visit(tree, (n, doc) => {
    if (ts.isImportDeclaration(n) || ts.isJSDocImportTag(n)) add(n, n.moduleSpecifier, doc);
    else if (ts.isExportDeclaration(n) && n.moduleSpecifier) add(n, n.moduleSpecifier, false);
    else if (ts.isExternalModuleReference(n)) add(n, n.expression, false);
    else if (ts.isImportTypeNode(n)) add(n, ts.isLiteralTypeNode(n.argument) ? n.argument.literal : null, true);
    else if (ts.isCallExpression(n)) {
      const c = n.expression;
      if (c.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(c) && ['require', 'importScripts'].includes(c.text)) || /^(?:import\.meta|require)\s*\.\s*resolve$/.test(c.getText(tree))) add(n, n.arguments[0], false);
    } else if (ts.isNewExpression(n) && ts.isIdentifier(n.expression)) {
      const [a, b] = n.arguments || [];
      if (n.expression.text === 'URL' && b && /^import\s*\.\s*meta/.test(b.getText(tree)) && a) add(n, a, false, false); // 圖與聲音的檔名可以有變數，往哪個資料夾照樣判
      if (/^(Shared)?Worker$/.test(n.expression.text) && a) add(n, a, false, false);
    }
  });
  for (const r of [...tree.referencedFiles, ...tree.typeReferenceDirectives]) out.push({ spec: r.fileName, line: line(src, r.pos), type: true });
  return out;
}

const WEB = new Set(['document', 'window', 'self', 'localStorage', 'sessionStorage', 'indexedDB', 'navigator', 'location', 'fetch', 'XMLHttpRequest', 'WebSocket', 'Worker', 'Image', 'Audio', 'AudioContext', 'requestAnimationFrame']);
const REAL = { Date: '真實時間', crypto: '自己的亂數' };
const MORE = { performance: '真實時間', setTimeout: '真實時間', setInterval: '真實時間', globalThis: '全域', global: '全域', process: '全域', eval: '全域', Function: '全域' };
// 不純的東西：網頁、真實時間、自己的亂數；strict 再加檔案層級會變的變數。[{ what, name, line }]。自己宣告的同名變數不算
function impure(f, src, strict = false) {
  const ts = lib();
  // 只放這一個檔、不放內建的：找得到宣告的是自己的（作用範圍也算對），找不到的就是網頁或語言給的
  const tree = parse(f, src);
  const host = { getSourceFile: (x) => (x === f ? tree : undefined), getDefaultLibFileName: () => '', writeFile() {}, getCurrentDirectory: () => '', getCanonicalFileName: (x) => x, useCaseSensitiveFileNames: () => true, getNewLine: () => '\n', fileExists: (x) => x === f, readFile: () => undefined };
  const names = ts.createProgram([f], { noLib: true, noResolve: true, allowJs: true, types: [] }, host).getTypeChecker();
  const own = (n) => { const s = ts.isShorthandPropertyAssignment(n.parent) ? names.getShorthandAssignmentValueSymbol(n.parent) : names.getSymbolAtLocation(n); return !!s?.declarations?.length; };
  const used = [];
  visit(tree, (n, doc) => {
    if (doc || !ts.isIdentifier(n)) return;
    const p = n.parent;
    const key = (ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n) || (ts.isBindingElement(p) && p.propertyName === n) || (ts.isClassElement(p) && p.name === n) || ts.isImportSpecifier(p) || ts.isExportSpecifier(p) || ts.isMetaProperty(p) || ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p);
    if (!key && !own(n)) used.push(n);
  });
  const out = [];
  const at = (n, what, name) => out.push({ what, name, line: line(src, n.getStart(tree)) });
  for (const n of used) {
    if (WEB.has(n.text)) at(n, '網頁', n.text);
    else if (Object.hasOwn(REAL, n.text)) at(n, REAL[n.text], n.text);
    else if (strict && Object.hasOwn(MORE, n.text)) at(n, MORE[n.text], n.text);
    // Math 只准直接寫 Math.名字；換個名字或用中括號拿，就看不出是不是亂數
    else if (n.text === 'Math' && !(ts.isPropertyAccessExpression(n.parent) && n.parent.expression === n && n.parent.name.text !== 'random')) at(n, '自己的亂數', 'Math.random');
  }
  if (strict) for (const s of tree.statements) if (ts.isVariableStatement(s)) {
    const fixed = s.declarationList.flags & ts.NodeFlags.Const;
    for (const d of s.declarationList.declarations) {
      const v = d.initializer;
      const box = v && ((ts.isArrayLiteralExpression(v) && !v.elements.length) || (ts.isObjectLiteralExpression(v) && !v.properties.length) || (ts.isNewExpression(v) && /^(Weak)?(Map|Set)$/.test(v.expression.getText(tree)) && !v.arguments?.length));
      if (!fixed || box) at(d, '檔案層級會變的變數', d.name.getText(tree));
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

// 註解裡寫了等於沒有型別的東西：any、*、?、Function、Object。[{ name, line }]
function loose(f, src) {
  const ts = lib();
  const tree = parse(f, src);
  const out = [];
  visit(tree, (n, doc) => {
    if (!doc) return;
    const bare = ts.isTypeReferenceNode(n) && ts.isIdentifier(n.typeName) && /^(Function|Object)$/.test(n.typeName.text) && !n.typeArguments ? n.typeName.text : '';
    const name = n.kind === ts.SyntaxKind.AnyKeyword ? 'any' : n.kind === ts.SyntaxKind.JSDocAllType ? '*' : n.kind === ts.SyntaxKind.JSDocUnknownType ? '?' : bare;
    if (name) out.push({ name, line: line(src, n.getStart(tree)) });
  });
  return out;
}
module.exports = { lib, parse, visit, refs, impure, loose };
