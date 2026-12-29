// 鎖定清單裡「檔案格式」那一塊：地基鎖住時照欄位表產生，之後每次檢查拿來比。少了、改了、收窄就擋；多了、放寬不擋。
// 用法：node tools/check/format/lock.js　　　　　和 engine/LOCKED.json 比（還沒有那個檔就說沒有）
//       node tools/check/format/lock.js --write　把這一塊寫進 engine/LOCKED.json（只有鎖地基那一件、和核准過的接口修改案可以用）
'use strict';
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const X = require('../../../engine/schema/tables/index.js');
const { VERSIONS } = require('../../../engine/schema/migrate/index.js');
const LOCK = 'engine/LOCKED.json';

/** 型別 → 可以寫進 JSON 的樣子：拿掉說明用的 s，正規式、無限大寫成字 */
function plain(t) {
  if (Array.isArray(t)) return t.map(plain);
  if (t instanceof RegExp) return String(t);
  if (t === Infinity || t === -Infinity) return String(t);
  if (t === null || typeof t !== 'object') return t;
  return Object.fromEntries(Object.entries(t).filter(([k, v]) => k !== 's' && v !== undefined).map(([k, v]) => [k, plain(v)]));
}
const cells = (o) => Object.fromEntries(Object.entries(o).map(([k, [type, must, text]]) => [k, [plain(type), must, text]]));
const args = (o = {}) => Object.fromEntries(Object.entries(o).map(([k, t]) => [k, plain(t)]));
/** 現在的格式：每種檔第幾版、每種物件每一格、每個條件命令動作的參數與規則、動法的參數、接點的寫法與預設 */
function snapshot() {
  const body = {
    versions: { ...VERSIONS },
    files: { ...X.FORMATS },
    objects: Object.fromEntries(Object.entries(X.OBJECTS).map(([n, o]) => [n, cells(o)])),
    // 每一種條件都能寫的、寫了打中篩選的那一組
    common: args(X.COMMON), hits: args(X.HITS),
    conditions: Object.fromEntries(Object.entries(X.CONDITIONS).map(([n, c]) => [n, args(c.args)])),
    conditionRules: Object.fromEntries(Object.entries(X.CONDITIONS).map(([n, c]) => [n, { hits: Boolean(c.hits), bare: c.bare ?? false, hold: c.hold, wait: c.wait ?? null }])),
    commandMust: Object.fromEntries(Object.entries(X.COMMANDS).map(([n, c]) => [n, [...(c.must ?? [])]])),
    commands: Object.fromEntries(Object.entries(X.COMMANDS).map(([n, c]) => [n, args({ ...X.COMMAND_ALL, ...c.args })])),
    actions: Object.fromEntries(Object.entries(X.ACTIONS).map(([n, a]) => [n, args({ [n]: a.value, ...a.beside })])),
    moves: Object.fromEntries(Object.entries(X.MOVES).map(([n, m]) => [n, Object.fromEntries(Object.entries(m).map(([k, [unit, a, b, must, d]]) => [k, [unit, a, b, must, d]]))])),
    anchors: Object.fromEntries(Object.entries(X.ANCHORS).map(([n, a]) => [n, { as: [...a.as], must: [...(a.must ?? [])], more: { ...a.more }, snap: a.snap ?? 'ground', up: a.up ?? 0 }])),
    outer: [...X.OUTER_OK], reserved: [...X.RESERVED], naming: [...X.NAMING],
  };
  return { ...body, hash: hash(body) };
}
const hash = ({ hash: _, ...body }) => `sha256-${createHash('sha256').update(JSON.stringify(body)).digest('hex')}`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const n = (x) => Number(x);

/** 舊檔裡合格的，新的型別是不是照樣收 */
function accepts(now, old) {
  if (same(now, old)) return true;
  if (now?.k === 'any') return true;
  if (now?.k === 'or') { const olds = old?.k === 'or' ? old.t : [old]; return olds.every((x) => now.t.some((y) => accepts(y, x))); }
  if (!old || now?.k !== old.k) return false;
  if (['num', 'int'].includes(old.k)) return now.u === old.u && n(now.a) <= n(old.a) && n(now.b) >= n(old.b);
  if (old.k === 'en') return old.v.every((x) => now.v.includes(x));
  if (old.k === 'list') return now.min <= old.min && n(now.max) >= n(old.max) && accepts(now.t, old.t);
  if (['map', 'arms2'].includes(old.k)) return accepts(now.t, old.t);
  if (old.k === 'tup') return now.t.length === old.t.length && old.t.every((x, i) => accepts(now.t[i], x));
  if (old.k === 'anchor') return !now.p.length || old.p.every((x) => now.p.includes(x));
  return false;
}
/** locked：LOCKED.json 的 formats；now：snapshot()。回傳 { bad, notes } */
function compare(locked, now) {
  const bad = [];
  const notes = [];
  const say = (where, why) => bad.push(`已鎖的格式：${where} ${why}`);
  if (hash(locked) !== locked.hash) bad.push('已鎖的格式：LOCKED.json 這一塊被手改過，雜湊對不起來。用 --write 重新產生');
  for (const [f, v] of Object.entries(locked.versions)) {
    if (!(f in now.versions)) say(f, '這種檔不見了');
    else if (now.versions[f] < v) say(f, `第 ${v} 版退回第 ${now.versions[f]} 版`);
  }
  for (const [f, o] of Object.entries(locked.files)) if (now.files[f] && now.files[f] !== o) say(f, `最外層從〔${o}〕換成〔${now.files[f]}〕`);
  for (const [o, was] of Object.entries(locked.objects)) {
    const is = now.objects[o];
    if (!is) { say(`〔${o}〕`, '不見了'); continue; }
    for (const [k, [type, must, text]] of Object.entries(was)) {
      const c = is[k];
      if (!c) { say(`〔${o}〕${k}`, '不見了（改名也算）'); continue; }
      if (!accepts(c[0], type)) say(`〔${o}〕${k}`, '型別改了或收窄了');
      if (c[1] !== must) say(`〔${o}〕${k}`, `必填從「${must}」改成「${c[1]}」`);
      if (c[2] !== text) say(`〔${o}〕${k}`, `預設從 ${text} 改成 ${c[2]}`);
    }
    for (const [k, c] of Object.entries(is)) if (!was[k]) { if (c[1] === X.MUST) say(`〔${o}〕${k}`, '是新的必填格，舊檔沒有'); else notes.push(`格式多了〔${o}〕${k}`); }
  }
  for (const [kind, what] of [['conditions', '條件'], ['commands', '命令'], ['actions', '動作']]) for (const [c, was] of Object.entries(locked[kind])) {
    const is = now[kind][c];
    if (!is) { say(`${what} ${c}`, '不見了'); continue; }
    for (const [k, t] of Object.entries(was)) if (!is[k]) say(`${what} ${c}.${k}`, '不見了'); else if (!accepts(is[k], t)) say(`${what} ${c}.${k}`, '型別改了或收窄了');
  }
  for (const [kind, what] of [['common', '條件共用的參數'], ['hits', '打中的篩選']]) for (const [k, t] of Object.entries(locked[kind])) if (!now[kind][k]) say(`${what} ${k}`, '不見了'); else if (!accepts(now[kind][k], t)) say(`${what} ${k}`, '型別或單位改了，或收窄了');
  for (const [c, was] of Object.entries(locked.conditionRules)) {
    const is = now.conditionRules[c];
    if (!is) continue; // 整種不見了，上面說過
    if (was.hits && !is.hits) say(`條件 ${c}`, '不再收打中的篩選');
    if (was.bare && is.bare !== was.bare) say(`條件 ${c}`, was.bare === 'sec' ? '不再收直接寫秒數' : '不再收直接寫 true');
    if (is.hold !== was.hold) say(`條件 ${c}`, `「要守」從 ${was.hold} 改成 ${is.hold}，舊檔什麼時候算贏會變`);
    if (is.wait !== was.wait) say(`條件 ${c}`, `「在等什麼」從 ${was.wait} 改成 ${is.wait}，舊檔什麼時候收場會變`);
  }
  for (const [c, was] of Object.entries(locked.commandMust)) for (const k of now.commandMust[c] ?? []) if (!was.includes(k)) say(`命令 ${c}.${k}`, '變成必填，舊檔沒有');
  for (const x of locked.outer) if (!now.outer.includes(x)) say(`外圈 ${x}`, '不再准放');
  for (const [k, what] of [['reserved', '保留的名字'], ['naming', '只准寫在史實的格子']]) for (const x of now[k]) if (!locked[k].includes(x)) say(`${what} ${x}`, '是新加的，舊檔可能用了');
  for (const [m, was] of Object.entries(locked.moves)) for (const [k, [unit, a, b, must, d]] of Object.entries(was)) {
    const c = now.moves[m]?.[k];
    if (!c) say(`動法 ${m}.${k}`, '不見了');
    else if (c[0] !== unit || c[1] > a || c[2] < b || (c[3] && !must) || c[4] !== d) say(`動法 ${m}.${k}`, '單位、範圍或預設改了');
  }
  for (const [m, is] of Object.entries(now.moves)) if (locked.moves[m]) for (const [k, c] of Object.entries(is)) if (c[3] && !locked.moves[m][k]) say(`動法 ${m}.${k}`, '是新的必填格，舊檔沒有');
  for (const [k, was] of Object.entries(locked.anchors)) {
    const is = now.anchors[k];
    if (!is) say(`接點 ${k}`, '不見了');
    else {
      if (was.as.some((x) => !is.as.includes(x)) || Object.keys(was.more).some((x) => !(x in is.more)) || is.must.some((x) => !was.must.includes(x))) say(`接點 ${k}`, '寫法收窄了');
      for (const x of Object.keys(was.more)) if (x in is.more && !same(is.more[x], was.more[x])) say(`接點 ${k}.${x}`, `預設從 ${JSON.stringify(was.more[x])} 改成 ${JSON.stringify(is.more[x])}`);
      if (is.snap !== was.snap) say(`接點 ${k}`, `預設從貼 ${was.snap} 改成貼 ${is.snap}`);
      if (is.up !== was.up) say(`接點 ${k}`, `預設高度從 ${was.up} 改成 ${is.up}`);
    }
  }
  return { bad, notes };
}
function check(root) {
  const f = path.join(root, LOCK);
  const locked = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).formats : null;
  if (!locked) return { bad: [], notes: [] };
  return compare(locked, snapshot());
}
module.exports = { check, compare, snapshot, accepts, plain, hash };
if (require.main === module) {
  const f = path.join(process.cwd(), LOCK);
  const old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  if (process.argv.includes('--write')) {
    fs.writeFileSync(f, `${JSON.stringify({ ...old, formats: snapshot() }, null, 1)}\n`);
    console.log(`寫好了：${LOCK} 的 formats`);
  } else if (!old?.formats) console.log('地基還沒鎖：engine/LOCKED.json 沒有格式這一塊');
  else require('../run.js').finish('已鎖的格式', check(process.cwd()));
}
