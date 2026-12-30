// 語言檔：拆句子、取字、假語言、檢查。這裡只有「怎麼找、怎麼換」，字都在 packs/ 的語言檔。
import { HEADS, LIMIT, LINE_ROWS, CHANGED, KINDS, PLAIN, WHY, PLACED, ARMED, TODO } from './tables/lang.js';
import { makeReport } from './report.js';
import { near } from './shape.js';

/** 一句話拆成一段一段：字串，或 { name, kind?, forms? }；看不懂的帶入回傳 { broken } */
export function parse(text) {
  return text.split(/(\{[^{}]*\})/).filter(Boolean).map((s) => {
    if (s[0] !== '{') return /[{}]/.test(s) ? { broken: s } : s;
    const body = s.slice(1, -1);
    if (/^[a-z][a-z0-9_]*$/i.test(body)) return { name: body };
    const forms = /^([a-z][a-z0-9_]*)\|one:([^|]*)\|other:(.*)$/i.exec(body);
    if (forms) return { name: forms[1], forms: { one: forms[2], other: forms[3] } };
    const typed = /^([a-z]+):([a-z0-9][a-z0-9._-]*)$/i.exec(body);
    return typed && Object.hasOwn(KINDS, typed[1]) ? { kind: typed[1], name: typed[2] } : { broken: s };
  });
}
/** 這一句要帶入哪些，照字母排；單複數不算差別（中文只寫一句） */
export const argsOf = (text) => [...new Set(parse(text).filter((x) => x.name).map((x) => (x.kind ? `${x.kind}:${x.name}` : x.name)))].sort();
/** 大約幾個全形字 */
export function widthOf(text) {
  let n = 0;
  for (const x of parse(text)) n += typeof x === 'string' ? [...x].reduce((a, c) => a + (c.codePointAt(0) < 0x2000 ? 0.5 : 1), 0) : x.kind ? KINDS[x.kind][1] : PLAIN;
  return n;
}

const PER = { km: 1000, mi: 1609.344, nmi: 1852, kmh: 1 / 3.6, mph: 0.44704, kt: 1852 / 3600, m: 1, ft: 0.3048 };
/** 數字怎麼取：近的看公尺（呎），遠的留一位小數 */
function measure(kind, v, units) {
  if (kind === 'alt') return [units.alt, Math.round(v / PER[units.alt] / 10) * 10];
  if (kind === 'spd') return [units.speed, Math.round(v / PER[units.speed])];
  if (Math.abs(v) < 1000) { const u = units.dist === 'mi' ? 'ft' : 'm'; return [u, Math.round(v / PER[u])]; }
  return [units.dist, Math.round(v / PER[units.dist] * 10) / 10];
}
const EIGHTH = Math.PI / 4;
/**
 * 做一支取字的函式。
 *   files　一層一層找：[同包這種語言, 同包 zh-TW, common 這種語言, common zh-TW]
 *   units　{ dist, speed, alt }　keyOf(動作)→ 鍵上的字　whereOf(控制)→ 位置的語言代號　miss(代號)　缺字時叫一次
 * 單位、方位、左右舷的字也在語言檔：ui.unit.<單位>、ui.dir.0–7、ui.side.port、ui.side.starboard
 */
export function makeText({ files, units = {}, keyOf, whereOf, miss = () => {} }) {
  const show = { dist: 'km', speed: 'kmh', alt: 'm', ...units };
  const told = new Set();
  const find = (id) => files.find((f) => typeof f?.[id] === 'string')?.[id];
  const known = (id) => {
    const s = find(id);
    if (s === undefined && !told.has(id)) { told.add(id); miss(id); }
    return s;
  };
  const put = (x, args) => {
    if (typeof x === 'string') return x;
    if (x.broken) return x.broken;
    if (x.kind === 'key') return keyOf?.(x.name) ?? known(`key.${x.name}`) ?? x.name;
    if (x.kind === 'at') return text(whereOf?.(x.name) ?? `ui.at.${x.name}`);
    const v = args[x.name];
    if (v === undefined) { miss(`{${x.name}}`); return '—'; }
    if (x.kind === 'dir') return text(`ui.dir.${((Math.round(v / EIGHTH) % 8) + 8) % 8}`);
    if (x.kind) { const [u, n] = measure(x.kind, v, show); return text(`ui.unit.${u}`, { n }); }
    if (x.name === 'side') return text(`ui.side.${v}`);
    if (x.name === 't') return String(Math.ceil(v));
    return x.forms ? x.forms[v === 1 ? 'one' : 'other'].replaceAll('#', String(v)) : String(v);
  };
  function text(id, args = {}) {
    const s = known(id);
    return s === undefined ? id : parse(s).map((x) => put(x, args)).join('');
  }
  /** 照順序第一個有的；都沒有就用最後一個 */
  text.first = (ids, args) => text(ids.find((id) => find(id) !== undefined) ?? ids[ids.length - 1], args);
  /** 不能用的那一句：動作自己的 → 共用的 */
  text.why = (act, code, args) => (code === '' || code === 'none' ? '' : text.first([`why.${act}.${code}`, `why.${code}`], args));
  return text;
}
/** 假語言：每一句長三成，兩頭加括號，版面測試看得出哪裡裁掉、哪裡是寫死的字 */
export function fakeLang(file) {
  return Object.fromEntries(Object.entries(file).map(([id, s]) => {
    const n = Math.max(1, Math.ceil(widthOf(s) * 0.3) - 1);
    return [id, `［${s}${'試'.repeat(n)}］`];
  }));
}

// ── 檢查 ──
const CODE = /^[a-z0-9-]+(\.[a-z0-9_-]+)+(@[a-z0-9-]+)?$/;
/** 代號 → 上限；null＝不限 */
function limitOf(id) {
  const head = id.split('.')[0];
  if (head === 'bar') return LIMIT[id.endsWith('@s') ? 'bar@s' : 'bar'];
  return LIMIT[head] ?? null;
}
const STAR = /\.star\.(?:[a-z0-9-]+\.)*(historic|breakthrough|rampage|common)\.[1-3]$/;
/** 星星說明的代號，照順序找：這一段這個角色自己的（或這條鏈的）→ 整個戰役共用的。at：「段.角色」或鏈代號；slot：goal 裡的哪一格 */
export const starIds = (text, at, slot, n) => [`${text}.star.${at}.${slot}.${n}`, `${text}.star.${slot}.${n}`];
/**
 * 查一個語言檔。known(第一段)：是不是戰役自己的代號
 */
export function checkLang(file, { known = () => false } = {}) {
  const report = makeReport();
  for (const [id, s] of Object.entries(file)) {
    const head = id.split('.')[0];
    // set.* 後面接的是設定檔的格名，照格名的大小寫
    if (!CODE.test(head === 'set' ? id.toLowerCase() : id)) { report.bad(id, '代號要全部小寫英文、用點分層：類別.對象.狀況'); continue; }
    if (!HEADS.includes(head) && !known(head)) report.bad(id, `第一段 ${head} 不認得${near(head, HEADS)}；只收 ${HEADS.join('、')} 與戰役代號`);
    if (typeof s !== 'string' || !s.trim()) { report.bad(id, '是空的'); continue; }
    if (s.startsWith(TODO)) continue; // 還沒寫的不量長度；用到它的地方會講
    const parts = parse(s);
    for (const x of parts) if (x.broken) report.bad(id, `帶入看不懂：${x.broken}。寫 {n}、{t}、{side}，或 ${Object.keys(KINDS).map((k) => `{${k}:…}`).join(' ')}`);
    const plain = parts.filter((x) => typeof x === 'string').join('');
    const placed = PLACED.exec(plain);
    // ui.at.* 就是 {at:…} 帶進來的字
    if (placed && head !== 'key' && !id.startsWith('ui.at.')) report.bad(id, `「${placed[0]}」寫死了位置或按鍵，改用 {at:…}、{key:…}`);
    // 小卡最後一行「遊戲改了」另外算
    const lines = s.split('\n');
    const changed = head === 'card' && lines.length > 1 && lines.at(-1).startsWith(CHANGED) ? lines.pop() : null;
    const max = limitOf(id);
    const n = widthOf(lines.join(''));
    if (max !== null && n > max) report.bad(id, `太長：約 ${+n.toFixed(1)} 個字，上限 ${max}`);
    if (id.startsWith('line.card.') && lines.length > LINE_ROWS) report.bad(id, `過場卡最多 ${LINE_ROWS} 行，這裡 ${lines.length} 行`);
    if (changed && widthOf(changed.slice(CHANGED.length)) > LIMIT.changed) report.bad(id, `「${CHANGED}」後面太長：約 ${Math.round(widthOf(changed.slice(CHANGED.length)))} 個字，上限 ${LIMIT.changed}`);
    if (STAR.test(id) && STAR.exec(id)[1] !== 'historic') { const w = ARMED.exec(plain); if (w) report.bad(id, `穿越、無雙的星星說明不點名武器與幾枚，這裡寫了「${w[0]}」`); }
    if (id.endsWith('@s') && file[id.slice(0, -2)] === undefined) report.bad(id, '有短句，沒有長句');
    if (head === 'bar' && !id.endsWith('@s') && n > LIMIT['bar@s'] && file[`${id}@s`] === undefined) report.bad(id, `超過 ${LIMIT['bar@s']} 個字的任務條要另寫一句短的：${id}@s`);
  }
  return report;
}
/** 另一種語言和 zh-TW 對：少的、多的、帶入不同的 */
export function checkPair(base, other) {
  const report = makeReport();
  for (const id of Object.keys(base)) {
    if (other[id] === undefined) { report.bad(id, '這種語言缺這一句'); continue; }
    const [a, b] = [argsOf(base[id]), argsOf(other[id])];
    if (a.join() !== b.join()) report.bad(id, `帶入不同：zh-TW 是 ${a.join('、') || '沒有'}，這裡是 ${b.join('、') || '沒有'}`);
  }
  for (const id of Object.keys(other)) if (base[id] === undefined) report.bad(id, 'zh-TW 沒有這一句');
  return report;
}
/** 用到的代號都找得到、原因的共用句都有。used：代號 → 用在哪一格；files：找字的順序 */
export function checkUsed(used, files, { why = false } = {}) {
  const report = makeReport();
  const have = (id) => files.some((f) => f?.[id] !== undefined);
  const all = [...new Set(files.flatMap((f) => Object.keys(f ?? {})))];
  for (const [id, path] of used) {
    if (!have(id)) report.full(path, `語言檔沒有 ${id}${near(id, all)}`);
    else if (files.some((f) => f?.[id]?.startsWith?.(TODO))) report.full(path, `${id} 那一句還是「${TODO}」`);
  }
  if (why) for (const x of WHY) if (!have(`why.${x}`)) report.full(`why.${x}`, '每個原因都要有共用的那一句');
  return report;
}
/** 語言檔裡沒有人用到的：只列出 */
export const unused = (file, used) => Object.keys(file).filter((id) => !used.has(id) && !id.endsWith('@s') && !STAR.test(id));
