// 引擎公開接口的檢查。接口只有一份：engine/public.d.ts（宣告）和 engine/CONTRACT.md（型別寫不出來的約定）。
// 用法：node tools/check/public.js　在 npm run check 裡。要先跑過 npm ci --ignore-scripts（用 typescript 看型別）
// 查：①public.d.ts 過嚴格型別 ②每個能叫的都寫了【何時】③CONTRACT.md 提到的名稱都還在、範例真的過得了型別
//     ④modes/、seats/ 只用得到寫在 public.d.ts 裡的，交出來的形狀也對 ⑤和 engine/LOCKED.json 比：多了不擋，少了、改了就擋
// 現在還沒有 LOCKED.json（地基鎖住時才產生，格式的主人是 08），先和主線比，把少了與改了的列出來給人看。
'use strict';
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { walk, read, json, changes } = require('./lib.js');
const { lib, visit, loose } = require('./syntax.js');

const API = 'engine/public.d.ts';
const BOOK = 'engine/CONTRACT.md';
const LOCK = 'engine/LOCKED.json';
const OPT = { strict: true, noEmit: true, allowJs: true, checkJs: true, target: 'es2023', lib: ['es2023', 'dom', 'dom.iterable'], module: 'esnext', moduleResolution: 'bundler', allowImportingTsExtensions: true, moduleDetection: 'force', noUncheckedIndexedAccess: false, types: [] };
// 玩法零件與座位包要交的檔 → [匯出的名字, 型別]
const GIVE = [[/^modes\/[^/]+\/rules\.js$/, 'rules', 'ModeRules<any>'], [/^modes\/[^/]+\/view\.js$/, 'view', 'ModeViewModule'], [/^seats\/[^/]+\/index\.js$/, 'seat', 'SeatModule']];
// 這幾種由 modes/、seats/ 寫、引擎來叫：多一格必填的，舊零件就缺一格，所以算改了
const THEIRS = new Set(['ModeRules', 'ModeViewModule', 'ViewPart', 'SeatModule', 'Seat', 'CameraIntent', 'Prompt', 'SoundOpts', 'QualityKnob', 'SeatFile', 'SeatView', 'LayoutFile', 'SpotRect']);

const LIBS = new Map();
// 過型別：files 是硬碟上的檔，extra 是只在記憶體裡的 { 路徑: 內容 }。回傳 ["檔 第 n 行：訊息"]；look 可以再看一遍型別，回傳 [節點, 訊息]
function types(root, files, extra = {}, look = () => []) {
  const ts = lib();
  const { options } = ts.convertCompilerOptionsFromJson(OPT, root);
  const host = ts.createCompilerHost(options);
  const at = (f) => path.relative(root, f).split(path.sep).join('/');
  const { readFile, fileExists, getSourceFile } = host;
  host.directoryExists = undefined; // 只在記憶體裡的檔，資料夾不在硬碟上
  host.readFile = (f) => extra[at(f)] ?? readFile(f);
  host.fileExists = (f) => at(f) in extra || fileExists(f);
  // 語言內建的宣告很大又不會變，讀過就留著
  const kept = (f, ...a) => { if (!/[\\/]typescript[\\/]lib[\\/]lib\./.test(f)) return getSourceFile(f, ...a); if (!LIBS.has(f)) LIBS.set(f, getSourceFile(f, ...a)); return LIBS.get(f); };
  host.getSourceFile = (f, ...a) => (at(f) in extra ? ts.createSourceFile(f, extra[at(f)], ...a) : kept(f, ...a));
  const p = ts.createProgram([...files, ...Object.keys(extra)].map((f) => path.join(root, f)), options, host);
  const place = (src, pos) => `${at(src.fileName)} 第 ${src.getLineAndCharacterOfPosition(pos).line + 1} 行`;
  const more = look(p, at).map(([n, s]) => `${place(n.getSourceFile(), n.getStart())}：${s}`);
  return [...ts.getPreEmitDiagnostics(p).map((d) => {
    const msg = ts.flattenDiagnosticMessageText(d.messageText, ' ');
    return d.file ? `${place(d.file, d.start)}：${msg}` : msg;
  }), ...more];
}

// 公開了哪些：{ 名稱: 雜湊 } 或 { 名稱: { 成員: 雜湊 } }；去掉註解與空白。選填的成員、只有字串的聯集各算一項，多一項不影響別項
const sum = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);
function surface(text) {
  const ts = lib();
  const src = ts.createSourceFile(API, text, ts.ScriptTarget.ES2023, true);
  const pr = ts.createPrinter({ removeComments: true });
  const show = (n) => pr.printNode(ts.EmitHint.Unspecified, n, src).replace(/\s+/g, ' ');
  const out = {};
  const calls = []; // 能叫的東西沒寫【何時】
  const doc = (n) => (ts.getLeadingCommentRanges(text, n.getFullStart()) || []).map((r) => text.slice(r.pos, r.end)).join('\n');
  const canCall = (m) => ts.isMethodSignature(m) || (ts.isPropertySignature(m) && m.type && ts.isFunctionTypeNode(m.type));
  const open = (n) => n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  for (const n of src.statements) {
    if (!open(n)) continue;
    const name = n.name?.text;
    if (ts.isInterfaceDeclaration(n)) {
      out[name] = { '': sum([...(n.typeParameters || []), ...(n.heritageClauses || [])].map(show).join(' ')) };
      for (const m of n.members) out[name][m.name ? m.name.getText(src).replace(/^["']|["']$/g, '') : show(m)] = `${sum(show(m))}${m.questionToken ? '?' : ''}`;
      const whole = /【何時】/.test(doc(n));
      for (const m of n.members) if (canCall(m) && !whole && !/【何時】/.test(doc(m))) calls.push(`${name}.${m.name.getText(src)}`);
    } else if (ts.isFunctionDeclaration(n)) {
      out[name] = sum(show(n));
      if (!/【何時】/.test(doc(n))) calls.push(name);
    } else if (ts.isTypeAliasDeclaration(n)) {
      const u = ts.isUnionTypeNode(n.type) ? n.type.types : [n.type];
      out[name] = u.every((t) => ts.isLiteralTypeNode(t)) ? Object.fromEntries(u.map((t) => [show(t).replace(/"/g, ''), 'x'])) : sum(show(n));
    }
  }
  return { out, calls };
}
// 少了或改了什麼；多了不算
function lost(was, now) {
  const bad = [];
  for (const [n, a] of Object.entries(was)) {
    const b = now[n];
    if (b === undefined) { bad.push(`少了 ${n}`); continue; }
    if (typeof a === 'string' || typeof b === 'string') { if (a !== b) bad.push(`改了 ${n}`); continue; }
    for (const [m, h] of Object.entries(a)) if (!(m in b)) bad.push(`少了 ${n}.${m}`); else if (b[m] !== h) bad.push(`改了 ${n}${m && `.${m}`}`);
    if (THEIRS.has(n)) for (const m of Object.keys(b)) if (!(m in a) && !b[m].endsWith('?')) bad.push(`${n} 多了必填的 ${m}，舊的零件會缺一格`);
  }
  return bad;
}

// CONTRACT.md：`型別`、`型別.成員`、`函式()` 要真的在公開接口裡；第一行寫 `// 路徑` 的程式範例拿去過型別
function contract(text, pub) {
  const bad = [];
  const plain = text.replace(/```[^]*?```/g, '');
  const has = (n, m) => pub[n] !== undefined && (!m || (typeof pub[n] === 'object' && m in pub[n]));
  for (const [, s] of plain.matchAll(/`([^`\n]+)`/g)) {
    if (/\.(md|m?js|ts|json)$|^(?:Function|Object|Date|Math|JSON|Map|Set)\b/.test(s)) continue; // 檔名、語言自己的東西
    const t = /^([A-Z][A-Za-z0-9]*)(?:\.(\w+)(?:\(.*\))?)?$/.exec(s);
    const f = /^([a-z]\w*)\(.*\)$/.exec(s);
    if (t && !has(t[1], t[2])) bad.push(`${BOOK} 寫到 ${s}，public.d.ts 沒有`);
    if (f && !(pub[f[1]] !== undefined || Object.values(pub).some((v) => typeof v === 'object' && f[1] in v))) bad.push(`${BOOK} 寫到 ${s}，public.d.ts 沒有`);
  }
  const demo = {};
  for (const [, path1, code] of text.matchAll(/```js\n\/\/ ((?:modes|seats)\/[\w./-]+\.js)[^\n]*\n([^]*?)```/g)) demo[path1] = `\n${code}`;
  return { bad, demo };
}
// 零件的函式只准拿公開型別給的：方法寫法的參數 TypeScript 放得比較鬆（自己多寫一格也過），檢查零件時換成屬性寫法就嚴了。不換行，行號不變
function tight(text) {
  const ts = lib();
  const src = ts.createSourceFile(API, text, ts.ScriptTarget.ES2023, true);
  const cuts = [];
  visit(src, (n) => { if (ts.isMethodSignature(n) && THEIRS.has(n.parent.name?.text) && n.type) cuts.push([n.questionToken ? n.questionToken.end : n.name.end, ': '], [n.type.getFullStart() - 1, ' =>', 1]); });
  return cuts.sort((a, b) => b[0] - a[0]).reduce((s, [i, put, drop = 0]) => s.slice(0, i) + put + s.slice(i + drop), text);
}
// 沒寫 any 也會變成 any 的（JSON.parse、沒給型別的 Map…），和硬轉成公開型別沒有的樣子：拿來用就紅
function leaks(p, mine, at) {
  const ts = lib();
  const c = p.getTypeChecker();
  const out = [];
  const isAny = (n) => { const t = c.getTypeAtLocation(n); return !!(t.flags & ts.TypeFlags.Any) && t.intrinsicName !== 'error'; };
  const bare = (n) => (ts.isParenthesizedExpression(n) && !ts.getJSDocType(n) ? bare(n.expression) : n);
  const parts = (t) => (t.isUnion() ? t.types : [t]);
  const open = (t) => [t.aliasSymbol, t.symbol].some((s) => s?.declarations?.some((d) => at(d.getSourceFile().fileName) === API));
  for (const src of p.getSourceFiles().filter((s) => mine(s.fileName))) visit(src, (n, doc) => {
    if (doc) return;
    const from = ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n) || ts.isCallExpression(n) || ts.isNewExpression(n) ? n.expression : ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) ? n.initializer : null;
    if (from && from.kind !== ts.SyntaxKind.ImportKeyword && isAny(from)) out.push([from, `${from.getText().slice(0, 40)} 的型別是 any，檢查看不到裡面。先寫明型別`]);
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) for (const a of n.arguments || []) if (isAny(a)) out.push([a, `${a.getText().slice(0, 40)} 的型別是 any，傳進去也沒有人檢查。先寫明型別`]);
    const to = ts.isParenthesizedExpression(n) && ts.getJSDocType(n);
    if (!to) return;
    const e = bare(n.expression);
    const t = c.getTypeAtLocation(n.expression);
    const caught = ts.isIdentifier(e) && c.getSymbolAtLocation(e)?.valueDeclaration?.parent?.kind === ts.SyntaxKind.CatchClause;
    if (ts.isParenthesizedExpression(e) || (t.flags & ts.TypeFlags.Unknown && !caught)) { out.push([n, '不可以先轉成 unknown 再轉成別的型別']); return; }
    if (![t, ...parts(t)].some(open) || parts(t).some((x) => c.getIndexInfosOfType(x).length)) return;
    const has = new Set(parts(t).flatMap((x) => c.getPropertiesOfType(c.getApparentType(x)).map((s) => s.name)));
    const extra = parts(c.getTypeAtLocation(n)).flatMap((x) => c.getPropertiesOfType(c.getApparentType(x))).find((s) => !has.has(s.name));
    if (extra) out.push([n, `硬轉的型別多了公開接口沒有的 ${extra.name}`]);
  });
  return out;
}
// 每個零件要交的那一個，拿去和公開的型別比；放在記憶體裡的一個小檔
const SHIM = 'tools-check-public.ts';
function shapes(root, files, extra = {}) {
  const mine = files.map((f) => [f, GIVE.find(([re]) => re.test(f))]).filter(([, g]) => g);
  const lines = mine.map(([f, g], i) => `import { ${g[1]} as g${i} } from './${f}'; export const c${i}: ${g[2]} = g${i};`);
  const src = [`import type { ModeRules, ModeViewModule, SeatModule } from './${API}';`, ...lines].join('\n');
  return types(root, [API, ...files.filter((f) => !(f in extra))], { ...extra, [API]: tight(read(root, API)), [SHIM]: src }, (p, at) => leaks(p, (f) => files.includes(at(f)), at)).map((s) => {
    const m = new RegExp(`^${SHIM} 第 (\\d+) 行：`).exec(s);
    return m ? `${mine[m[1] - 2][0]} 交出來的 ${mine[m[1] - 2][1][2].replace("<any>", "")} 不對：${s.slice(m[0].length)}` : s;
  });
}
const ESCAPE = /@ts-(ignore|nocheck|expect-error)/;

function check(root, list = changes(root)) {
  if (!fs.existsSync(path.join(root, API))) return { bad: [`公開接口：找不到 ${API}`], notes: [] };
  const bad = [];
  const notes = [];
  const text = read(root, API);
  const { out: pub, calls } = surface(text);
  bad.push(...calls.map((c) => `${API}：${c} 沒寫【何時】可以叫`));
  let demo = {};
  if (!fs.existsSync(path.join(root, BOOK))) bad.push(`找不到 ${BOOK}`);
  else { const c = contract(read(root, BOOK), pub); bad.push(...c.bad); demo = c.demo; }
  const parts = ['modes', 'seats'].flatMap((d) => walk(root, d)).filter((f) => /\.m?js$/.test(f) && !/\.test\.m?js$|\/test\//.test(f));
  for (const f of parts) {
    const src = read(root, f);
    const ask = '接口不夠用就提接口修改案';
    if (ESCAPE.test(src)) bad.push(`${f}：不可以關掉型別檢查，${ask}`);
    for (const x of loose(f, src)) bad.push(`${f} 第 ${x.line} 行：不可以把型別寫成 ${x.name}，${ask}`);
  }
  for (const dir of new Set(parts.map((f) => f.split('/').slice(0, 2).join('/')))) {
    const main = `${dir}/${dir.startsWith('modes/') ? 'rules' : 'index'}.js`;
    if (!parts.includes(main)) bad.push(`${dir}/ 少了 ${main.split('/').pop()}（${BOOK} 第 2 節）`);
  }
  bad.push(...shapes(root, parts));
  // 範例自己一組：和真的零件同名也不會打架
  if (Object.keys(demo).length) bad.push(...shapes(root, Object.keys(demo), demo).map((s) => `${BOOK} 的範例 ${s}`));
  const locked = fs.existsSync(path.join(root, LOCK)) ? json(root, LOCK).public : null;
  if (locked) bad.push(...lost(locked, pub).map((s) => `已鎖的接口：${s}。要走接口修改案（手冊4「做事的規矩」第 5 條）`));
  else {
    const old = (list || []).find((c) => c.file === API)?.old;
    if (old) notes.push(...lost(surface(String(old)).out, pub).map((s) => `和主線比，${s}；用到的地方要一起改`));
  }
  return { bad: [...new Set(bad)].map((s) => `公開接口：${s}`), notes: notes.map((s) => `公開接口：${s}`) };
}
module.exports = { check, surface, lost };

if (require.main === module) require('./run.js').finish('公開接口', check(process.cwd()));
