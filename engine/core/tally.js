// 一個條件「做到多少」怎麼記、好幾段怎麼疊、夠不夠。戰鬥中（battle.js）、段與段之間、結算（chain.js）都問這一份，所以不會對不上。全是純函式。
// 每一段的結果只記自己數到的（`BattleResult.tally`），一隊一格；疊的規則在 docs/plans/07-engine.md 第 17 題「好幾段的路線怎麼判」第 6 點。
import { ceil } from './conditions.js';
/** @typedef {import('../public.d.ts').Tally} Tally */
/** 一段數到的 @typedef {{ seg: string, tally: Readonly<Record<string, Tally | undefined>> }} Count */
/** 一條條件要數的其中一格 @typedef {{ key: string, leaf: any, group: string | null }} Cell */
/**
 * 判的時候要從外面知道的：`groups`＝合稱是哪幾隊；`size`＝還沒數過的那一隊一共幾個；選過什麼；每一段重來幾次；`cells`＝拆好存著的，戰鬥中每一步都問才給
 * @typedef {{ groups: (name: string, segment?: string) => readonly string[], size: (group: string) => number, chose: () => Readonly<Record<string, string>>, restarts: () => Readonly<Record<string, number>>, cells?: (c: any) => Cell[] }} Known
 */

const isObj = (/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v);
export const nameOf = (/** @type {any} */ c) => Object.keys(c)[0];
export const argsOf = (/** @type {any} */ c) => { const a = c[nameOf(c)]; return isObj(a) ? a : {}; };

const ASK = ['atLeast', 'atMost', 'atLeastFrac', 'atMostFrac'], WHERE = ['segment', 'eachSegment'];
/** 會變回去的：看最後記到的那一段 */
export const LAST = ['heel', 'protect', 'protect-failed', 'usable', 'hull', 'survive', 'returned', 'escape', 'hold', 'fuel', 'inflight', 'coverage', 'hit-rate', 'procedure'];
/** 從頭到尾都要守住的：取最差的一段 */
export const EVERY = ['undetected', 'escort', 'cease-fire', 'deny-arrival'];
/** 寫了這幾格的（一次齊射、同一趟、不同目標、夾擊）和連殺，要在同一段裡做到：取數字最大的一段，不相加。`maxRun`（最長一次幾秒）也取最大，可是它是上限 */
export const ONE_SEG = ['sameSalvo', 'samePass', 'distinct', 'pincer'];
const best = (/** @type {any} */ c) => nameOf(c) === 'streak' || ONE_SEG.some(k => argsOf(c)[k]) || argsOf(c).maxRun !== undefined;
/** 一隊一隊分開數的：問好幾隊時，各隊可能在不同段，要各看各的。其他的整條一起數 */
export const BY_GROUP = ['sink', 'destroy', 'cleared', 'doomed', 'disabled', 'flightdeck-out', 'sink-class', 'hit', 'dive', 'shoot-down', 'protect', 'protect-failed', 'enemy-withdraw', 'forced-turn', 'reach', 'released', 'tonnage', 'damage-taken', 'fire-spread'];
/** 不該發生的：沒寫要多少，就是一次都不准 */
export const NONE = ['no-hit-tag', 'no-friendly-fire', 'damage-taken'];

/** @param {any} v @returns {any} */
const sorted = v => Array.isArray(v) ? v.map(sorted) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
/** 拿掉要多少與看哪一段：數的時候不看這幾格。裡面的東西照舊是同一份，不複製 @param {any} c @returns {any} */
export function bare(c) { const k = nameOf(c), v = c[k]; return isObj(v) ? { [k]: Object.fromEntries(Object.entries(v).filter(([q]) => !ASK.includes(q) && !WHERE.includes(q))) } : { [k]: v }; }
/** 條件的鍵：參數照字母排，拿掉要多少與看哪一段。同一件事問不同數量，只數一次 @param {any} c @returns {string} */
export const condKey = c => JSON.stringify(sorted(bare(c)));

/** 條件裡寫隊名的格 */
export const NAMES = ['group', 'attacking', 'around', 'target', 'who', 'from', 'of'];
/** 一條條件點名了誰，連裡面一層一層寫的（`sequence` 的每一步、`until`、`after`） @param {any} c @returns {string[]} */
export function calls(c) {
  const out = /** @type {Set<string>} */ (new Set()), walk = (/** @type {any} */ v) => { if (Array.isArray(v)) v.forEach(walk); else if (isObj(v)) for (const [k, x] of Object.entries(v)) { if (NAMES.includes(k)) for (const n of [x].flat()) if (typeof n === 'string') out.add(n); walk(x); } };
  walk(c); return [...out];
}

/** 一條條件要數的那幾格：照隊分開數的一隊一格 @param {any} c @param {Known['groups']} groups @returns {Cell[]} */
export function cells(c, groups) {
  const k = nameOf(c), a = argsOf(c);
  if (!a.group || !BY_GROUP.includes(k) || best(c)) return [{ key: condKey(c), leaf: c, group: null }];
  return [...new Set([a.group].flat().flatMap(g => groups(g, a.segment)))].map(group => { const leaf = { [k]: { ...a, group } }; return { key: condKey(leaf), leaf, group }; });
}
/** 幾段疊成一個數 @param {any} c @param {readonly (Tally | undefined)[]} l @returns {Tally | undefined} */
export function pile(c, l) {
  const name = nameOf(c), has = /** @type {Tally[]} */ (l.filter(Boolean)); if (!has.length) return undefined;
  if (LAST.includes(name)) return has[has.length - 1];
  if (EVERY.includes(name)) return has.reduce((a, b) => b.have < a.have ? b : a);
  if (best(c)) return has.reduce((a, b) => b.have > a.have ? b : a);
  const add = (/** @type {'have' | 'of'} */ k) => has.reduce((n, t) => n + t[k], 0);
  // 記了數過哪幾個的：同一個只算一次。沒記的（以前的紀錄）照加
  if (has.some(t => t.who)) { const who = [...new Set(has.flatMap(t => t.who ?? []))]; return { have: who.length + has.reduce((n, t) => n + (t.who ? 0 : t.have), 0), of: Math.max(...has.map(t => t.of)), who }; }
  return { have: add('have'), of: name === 'state-time' ? add('of') : Math.max(...has.map(t => t.of)) };
}
/** 有上限的：超過了就回不來 @param {any} c */
export const capped = c => (NONE.includes(nameOf(c)) && !('atLeast' in argsOf(c))) || 'atMost' in argsOf(c) || 'maxRun' in argsOf(c);

/** 幾成換成幾個；總數是 1 的（機身、油、跑道）本來就是幾成 @param {number} f @param {Tally} t */
const part = (f, t) => t.of > 1 ? ceil(f * t.of) : f * t.of;
/**
 * 至少要多少、最多准多少；null＝沒有這一邊。沒寫要多少的，照單段那一支（conditions.js）的預設：保住誰＝全部，不該發生的＝0，近身＝規則寫的幾發（戰鬥中記在 `of`），穿串＝幾次，其他＝1
 * @param {any} c @param {Tally} t @returns {{ min: number | null, max: number | null }}
 */
export function bounds(c, t) {
  const a = argsOf(c), k = nameOf(c), most = a.maxRun ?? a.atMost ?? (a.atMostFrac === undefined ? null : a.atMostFrac * t.of), least = a.atLeast === 'all' ? t.of : a.atLeast ?? (a.atLeastFrac === undefined ? null : part(a.atLeastFrac, t));
  if (least !== null || most !== null) return { min: least, max: most };
  if (NONE.includes(k)) return { min: null, max: 0 };
  return { min: k === 'protect' ? t.of : k === 'fuel' ? 0 : k === 'close' ? (isObj(a.rule) ? a.rule.hits : undefined) ?? Math.max(t.of, 1) : k === 'strafe-chain' ? a.times ?? 1 : 1, max: null };
}
/** 數到的夠不夠；那一段沒走過、或沒有那一隊（沒有數過）：不成立 @param {any} c @param {Tally | undefined} t */
export function enough(c, t) {
  if (!t) return false; const a = argsOf(c);
  // 記的是沒保住幾個。寫「最多幾個」＝沒掉超過那麼多；其他＝剩下的不到要保住的數量
  if (nameOf(c) === 'protect-failed' && !(a.atMost !== undefined && a.atLeast === undefined && a.atLeastFrac === undefined)) return t.of - t.have < (a.atLeast === undefined || a.atLeast === 'all' ? a.atLeastFrac === undefined ? t.of : part(a.atLeastFrac, t) : a.atLeast);
  const { min, max } = bounds(c, t); return (min === null || t.have >= min - 1e-9) && (max === null || t.have <= max + 1e-9);
}
/** 一個條件做到多少。一隊一隊各自疊，再加起來；整條鏈都沒數過是 undefined @param {any} c @param {readonly Count[]} segs @param {Known} K @returns {Tally | undefined} */
export function total(c, segs, K) {
  const list = (K.cells?.(c) ?? cells(c, K.groups)).map(x => ({ ...x, t: pile(x.leaf, segs.map(s => s.tally[x.key])) }));
  if (!list.some(x => x.t)) return undefined;
  return list.map(x => x.t ?? { have: 0, of: K.size(/** @type {string} */ (x.group)) }).reduce((a, b) => ({ have: a.have + b.have, of: a.of + b.of }));
}
/** 一個條件照這幾段數到的成不成立。`segment` 只看那一段；`eachSegment` 走過的每一段都要 @param {any} c @param {readonly Count[]} segs @param {Known} K @returns {boolean} */
export function ask(c, segs, K) {
  const name = nameOf(c), a = argsOf(c);
  if (name === 'chose') return K.chose()[a.choice] === a.option;
  if (name === 'restarts') { const r = K.restarts(); return (a.segment ? r[a.segment] ?? 0 : Object.values(r).reduce((x, y) => x + y, 0)) <= (a.atMost ?? 0); }
  const l = a.segment ? segs.filter(s => s.seg === a.segment) : segs;
  return a.eachSegment ? l.length > 0 && l.every(s => enough(c, total(c, [s], K))) : enough(c, total(c, l, K));
}
/** 畫面、結算頁寫的「做到多少／要多少」 @param {any} c @param {readonly Count[]} segs @param {Known} K @returns {{ have: number, need: number }} */
export function gauge(c, segs, K) {
  const name = nameOf(c), a = argsOf(c), yes = () => ({ have: ask(c, segs, K) ? 1 : 0, need: 1 }); if (name === 'chose') return yes();
  if (name === 'restarts') { const r = K.restarts(); return { have: a.segment ? r[a.segment] ?? 0 : Object.values(r).reduce((x, y) => x + y, 0), need: a.atMost ?? 0 }; }
  const l = a.segment ? segs.filter(s => s.seg === a.segment) : segs, t = a.eachSegment ? undefined : total(c, l, K); if (!t) return yes();
  if (name === 'protect-failed') { const most = a.atMost !== undefined && a.atLeast === undefined && a.atLeastFrac === undefined; return most ? { have: t.have, need: a.atMost } : { have: t.of - t.have, need: a.atLeast === undefined || a.atLeast === 'all' ? a.atLeastFrac === undefined ? t.of : part(a.atLeastFrac, t) : a.atLeast }; }
  const { min, max } = bounds(c, t); return { have: t.have, need: min ?? max ?? 0 };
}
