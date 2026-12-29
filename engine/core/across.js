// 戰鬥中看好幾段加起來：前面各段記的，加現在這一段的，判整條鏈的任務；這一段數到多少，也在這裡記進結果。
// 整條鏈的任務（`goal.whole`）與中間段（`goal.mid`）走這裡；`endWhen`、時間表、段自己的任務只看現在這一段，不走這裡。
import { leaves } from './end.js';
import { countsOf } from './chain.js';
import { nameOf, argsOf, bare, cells, pile, ask, gauge, NAMES } from './tally.js';
import { eachLeaf } from './parts.js';
import { roleUnit } from './roster.js';
/** @typedef {import('../public.d.ts').Tally} Tally */
/** @typedef {import('./end.js').Goal} Goal */
/** @typedef {import('./tally.js').Cell} Cell */

/** 這一段的任務要不要連前面的段一起看 @param {Goal | null | undefined} goal */
export const spans = goal => !!(goal?.whole || goal?.mid);
/** 整條鏈的任務問的每一條，加上中間段要等的 @param {Goal | null | undefined} goal @returns {any[]} */
export const taskLeaves = goal => goal && spans(goal) ? [goal.win, goal.lose, ...goal.stars, ...(goal.partial ?? []).map(p => p.when), ...(goal.watch ?? [])].flatMap(c => leaves(c)) : [];
/** 看選過什麼、重來幾次、贏了沒的，不用數 */
const PLAIN = ['chose', 'restarts', 'win'];

/** @param {{ setup: import('../public.d.ts').BattleSetup, J: ReturnType<typeof import('./conditions.js').judge>, R: import('./roster.js').Roster, picked: () => Record<string, string> }} d `picked`＝這一段戰鬥中選的 */
export function across({ setup, J, R, picked }) {
  const goal = /** @type {Goal | null} */ (setup.goal), cur = setup.run.path.at(-1), before = countsOf(setup.run), tasks = taskLeaves(goal), mine = new Set(tasks), roles = /** @type {any[]} */ (setup.roles);
  /** 合稱是哪幾隊。別段的合稱這裡查不到，組開場時已經寫在 `goal.names` @param {string} n @param {string} [segment] @returns {readonly string[]} */
  const groups = (n, segment) => goal?.names?.sets[segment ? segment + ':' + n : n] ?? setup.sets[n] ?? [n];
  /** 這一段有沒有這一隊 @param {string} n @returns {boolean} */
  const here = n => n === 'any' || n === 'player' || (setup.sets[n] ? setup.sets[n].every(x => x === n ? !!R.squad(n) : here(x)) : !!R.squad(roleUnit(roles, n) ?? n));
  /** 這一段數得到的那一條：不在這一段的隊拿掉；整條都不在，或等的那件事這一段沒有，是 null @param {any} leaf */
  function local(leaf) {
    const c = bare(leaf), k = nameOf(c), a = argsOf(c), x = { ...a };
    for (const f of NAMES) if (typeof a[f] === 'string' || Array.isArray(a[f])) { const all = [a[f]].flat().flatMap(n => groups(n, argsOf(leaf).segment)), l = all.filter(here); if (!l.length) return null; if (l.length < all.length || ![a[f]].flat().every(here)) x[f] = l; }
    if ('after' in a && !J.knows(a.after)) return null;
    let ok = !a.ditchNear || [a.ditchNear.group].flat().every(here);
    if (k === 'sequence' || (k === 'undetected' && a.until && a.until !== 'end')) eachLeaf(k === 'sequence' ? { all: a.steps } : a.until, (_n, y) => { if (y && typeof y === 'object') { for (const f of NAMES) if (typeof y[f] === 'string' || Array.isArray(y[f])) ok &&= [y[f]].flat().every(here); if ('after' in y) ok &&= J.knows(y.after); } });
    return ok ? { [k]: typeof c[k] === 'object' && c[k] !== null ? x : c[k] } : null;
  }
  const live = /** @type {Record<string, Tally>} */ ({}), split = /** @type {Map<any, Cell[]>} */ (new Map());
  const want = /** @type {Map<string, Cell>} */ (new Map()), now = cur?.kind === 'seg' ? cur.seg : '', ours = (/** @type {any} */ c) => [undefined, now].includes(argsOf(c).segment);
  // 先後固定（存檔靠它）：先是開場寫的要一起數的，再來是任務問的。同一個鍵、點名不同段的，照這一段的那一條數：合稱在兩段可以是不同的隊
  for (const c of [.../** @type {any[]} */ (setup.watch).flatMap(w => leaves(w)), ...tasks]) {
    if (PLAIN.includes(nameOf(c))) continue; const l = cells(c, groups); split.set(c, l);
    for (const x of l) { const was = want.get(x.key); if (!was || (!ours(was.leaf) && ours(x.leaf))) want.set(x.key, x); }
  }
  for (const x of want.values()) { const leaf = local(x.leaf); if (!leaf) continue; const get = J.count(leaf, pile(x.leaf, before.map(s => s.tally[x.key]))); Object.defineProperty(live, x.key, { enumerable: true, get }); }
  const segs = [...before, { seg: now, tally: live }];
  const K = { groups, size: (/** @type {string} */ g) => goal?.names?.size[g] ?? 1, chose: () => ({ ...setup.chainState?.chose, ...picked() }), restarts: () => setup.chainState?.restarts ?? {}, cells: (/** @type {any} */ c) => split.get(c) ?? cells(c, groups) };
  return {
    /** 這一條是不是任務問的：是就連前面的段一起看 @param {any} c */ has: c => mine.has(c),
    /** @param {any} c @returns {boolean} */ seen: c => ask(c, segs, K),
    /** @param {any} c @returns {{ have: number, need: number }} */ read: c => gauge(c, segs, K),
    /** 這一段數到多少，抄一份 @returns {Record<string, Tally>} */ tally: () => Object.fromEntries(Object.keys(live).map(k => [k, { ...live[k] }])),
    /** 這一段有沒有這一隊 */ here,
  };
}
