// 走一條鏈，幾段都行：每一段拿到哪一份任務、累計、下一步、還贏不贏得了、重來、整條鏈的輸贏。規則在 docs/plans/07-engine.md 第 17 題「好幾段的路線怎麼判」。
//
// 每一段都用 `end.js` 的同一支 `tick`、同樣七個出口；中間段不分輸贏，整條鏈的任務只在最後判一次。
// 核心不認識戰役檔的補丁與接點，所以由組裝的人把 `engine/schema/` 的那幾支交進來，和 `makeCore` 一樣：`makeRoute(零件)`。沒有零件、只有一段的，用 `route.js`。
import { leaves, holds, settleOne, guarded } from './end.js';
import { STEP } from './geom.js';
import { carryIn } from './carry.js';
import { nameOf, argsOf, cells, pile, total, ask, enough, capped, gauge, calls, LAST, EVERY } from './tally.js';
/** @typedef {import('../public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../public.d.ts').RunStep} RunStep */
/** @typedef {import('../public.d.ts').NextStep} NextStep */
/** @typedef {import('../public.d.ts').ChainState} ChainState */
/** @typedef {import('../public.d.ts').ChainResult} ChainResult */
/** @typedef {import('../public.d.ts').BattleResult} BattleResult */
/** @typedef {import('../public.d.ts').Tally} Tally */
/** @typedef {import('./end.js').Goal} Goal */
/** @typedef {import('./tally.js').Count} Count */
/** @typedef {import('./tally.js').Known} Known */
/** @typedef {Extract<RunStep, { kind: 'seg' }>} SegStep */
/** 打包好的戰役檔。組好就不改：同一份只換一次補丁 @typedef {any} Campaign */
/**
 * 換內容的那幾支，都是純函式
 * @typedef {object} RouteParts
 * @property {(run: ChainRun, campaign: Campaign) => any} resolve 套好每一層補丁的戰役檔（兵器、無雙、變化、選過的、題目、難度、挑戰卡）
 * @property {(run: ChainRun, campaign: Campaign) => any} goalOf 最後一步那一段的任務，換好的：鏈有自己的 `goal` 用鏈的，沒有用這個角色的
 * @property {(name: string, campaign: Campaign) => any} swap 條件裡的 `@接點`、`@規則` 換成內容
 * @property {import('./end.js').Kinds} kinds 條件表：每一種要不要守到收場
 */

const isObj = (/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v);
/** @param {any[] | undefined} l @param {string | undefined} id */
const byId = (l, id) => l?.find(x => x.id === id);
const partsOf = (/** @type {any} */ c) => c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);
/** 步驟代號 @param {any} s @returns {string} */
export const stepId = s => s.id ?? s.seg ?? s.choices ?? s.transit;
/** 打完的段，照先後 @param {ChainRun} run @returns {(SegStep & { result: BattleResult })[]} */
const fought = run => /** @type {any} */ (run.path.filter(s => s.kind === 'seg' && s.result));
/** 前面的段一共用掉幾秒 @param {ChainRun} run */
const usedSec = run => fought(run).reduce((n, s) => n + s.result.step * STEP, 0);
/** 無雙的場長上限已經用掉幾秒（`BattleSetup.rampage.usedSec` 填這個）：每一段收場以後等彈落地的不算 @param {ChainRun} run */
export const playedSec = run => fought(run).reduce((n, s) => n + (s.result.step - (s.result.waited ?? 0)) * STEP, 0);
/** 最多幾顆星：前面有一段是 1，後面都是 1 @param {ChainRun} run */
const capOf = run => /** @type {1 | 3} */ (Math.min(3, ...fought(run).map(s => s.result.starCap ?? 3)));
/** 各段數到的 @param {ChainRun} run @returns {Count[]} */
export const countsOf = run => fought(run).map(s => ({ seg: s.seg, tally: s.result.tally }));
/** 段 → 重來過幾次；同一段走兩次相加 @param {ChainRun} run */
function restartsOf(run) { const n = /** @type {Record<string, number>} */ ({}); for (const s of run.path) if (s.kind === 'seg') n[s.seg] = (n[s.seg] ?? 0) + (s.restarts ?? 0); return n; }
/** 選過的，照先後：出擊前、段間選的，和航程途中問的那一題 @param {ChainRun} run @param {Campaign} B @returns {[string, string][]} */
const picks = (run, B) => run.path.flatMap(s => /** @type {[string, string][]} */ (s.kind === 'choice' ? [[s.choice, s.picked]] : s.kind === 'transit' && s.picked ? [[byId(B.transits, s.transit).options, s.picked]] : []));
/** 角色的單位記在哪個名字底下：`shareWith` 寫被共用的那一個 @param {any} S @param {string} g @returns {string} */
const unitOf = (S, g) => S.roles?.[g]?.shareWith ? unitOf(S, S.roles[g].shareWith) : g;
/** 這一段有沒有這一隊：角色、分隊、無雙分批進場的 @param {any} S @param {string} g @returns {boolean} */
const inSeg = (S, g) => !!S.roles[g] || !!byId(S.groups, g) || [S.rampage?.scale, ...Object.values(S.rampage?.byArms ?? {}).map((/** @type {any} */ x) => x?.scale)].flat().some((/** @type {any} */ x) => x && (x.id ?? x.group) === g);
/** 「保住誰」：玩家走了，結果還會變壞的。中間段收場時連敵人已經射出去的也等 */
const RUNS = ['protect', 'protect-failed', 'escort', 'usable', 'deny-arrival'];
/** 一旦成立就不會變回去的 @param {any} c */
const fixed = c => !LAST.includes(nameOf(c)) && !['chose', 'restarts'].includes(nameOf(c));
/** 一份任務會問到的每一條 @param {any} g @returns {any[]} */
const inGoal = g => [g.win, g.lose, g.hopeless, ...g.stars, ...(g.partial ?? []).map((/** @type {any} */ p) => p.when)].flatMap(c => leaves(c));

/**
 * 重來：回到走過的那一段的開頭。那一段的結果和**後面每一步**（段、選擇、航程）都清掉，前面的不動，`restarts` 加 1；後面那幾段重來過的次數併進這一段，總次數只增不減。給新的一份，不改原本的；接著組開場，不叫 `nextStep`
 * @param {ChainRun} run @param {string} step 步驟代號 @returns {ChainRun}
 */
export function redo(run, step) {
  const i = run.path.findIndex(s => s.kind === 'seg' && s.step === step), s = run.path[i]; if (s?.kind !== 'seg') throw Error('沒打過這一段：' + step);
  return { ...run, path: [...run.path.slice(0, i), { ...s, restarts: run.path.slice(i).reduce((n, x) => n + (x.kind === 'seg' ? x.restarts ?? 0 : 0), 1), result: null }] };
}

/** @param {RouteParts} parts */
export function makeRoute({ resolve, goalOf, swap, kinds }) {
  const memo = /** @type {WeakMap<object, Map<string, any>>} */ (new WeakMap());
  /** 同一份戰役檔、同樣的組合與選擇只換一次 @template T @param {string} tag @param {ChainRun} run @param {Campaign} B @param {() => T} make @returns {T} */
  function once(tag, run, B, make) {
    let m = memo.get(B); if (!m) memo.set(B, m = new Map());
    const key = JSON.stringify([tag, run.chain, run.arms, run.rampage, run.difficulty, run.challenges, run.variants, run.pickedOrder, picks(run, B)]);
    if (!m.has(key)) m.set(key, make()); return m.get(key);
  }
  /** 套好每一層的戰役檔。段間、結算、開打前都拿這一份 @param {ChainRun} run @param {Campaign} B @returns {any} */
  const resolved = (run, B) => once('file', run, B, () => resolve(run, B));
  /** @param {ChainRun} run @param {Campaign} B */
  const chainOf = (run, B) => { const ch = byId(resolved(run, B).chains, run.chain); if (!ch) throw Error('沒有這條鏈：' + run.chain); return ch; };
  /** @param {ChainRun} run @param {Campaign} B @param {string} seg */
  const segOf = (run, B, seg) => byId(resolved(run, B).segments, seg);
  /** 現在這一步在鏈的第幾個 @param {ChainRun} run @param {any} ch */
  const at = (run, ch) => ch.steps.findIndex((/** @type {any} */ s) => stepId(s) === run.path.at(-1)?.step);
  /** 條件裡的 `@接點` 換掉，和任務那一份同一種換法 @param {any} v @param {Campaign} B @returns {any} */
  const named = (v, B) => typeof v === 'string' && v[0] === '@' ? swap(v, B) : Array.isArray(v) ? v.map(x => named(x, B)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, named(x, B)])) : v;

  // ════════ 一、每一段拿到哪一份任務 ════════
  /** 整條鏈有沒有一套任務；沒有就是每一段各自的 @param {ChainRun} run @param {Campaign} B */
  const chainGoal = (run, B) => { const g = chainOf(run, B).goal; return !!(g && (g[run.rampage ? 'rampage' : run.arms] || g.common?.win)); };
  /** 這個角色在這一段有沒有自己的任務 @param {any} S @param {string | null} role @param {ChainRun} run @returns {boolean} */
  function ownGoal(S, role, run) {
    const R = role ? S.roles[role] : null; if (!R) return false;
    if (typeof R.goal === 'string') return ownGoal(S, R.goal.slice(1), run);
    if (!R.goal) return !!R.shareWith && ownGoal(S, R.shareWith, run);
    return !!(R.goal[run.rampage ? 'rampage' : run.arms] || R.goal.common?.win);
  }
  /** 整條鏈的任務，換好的那一份。戰鬥中、段間、結算都是這一份 @param {ChainRun} run @param {Campaign} B @returns {any} */
  const wholeGoal = (run, B) => once('goal', run, B, () => { const s = chainOf(run, B).steps.findLast((/** @type {any} */ x) => x.seg); return goalOf({ ...run, path: [...run.path, /** @type {any} */ ({ kind: 'seg', step: stepId(s), seg: s.seg, role: s.roles?.[0] })] }, B); });
  /**
   * 一個名字在這條鏈的每一段各是哪幾隊：合稱照那一段自己的 `sets`，沒有合稱、可是有這一隊的就是它自己，都沒有的那一段不列。一樣的併成一筆。
   * 超過一筆＝同一個名字在兩段是不同的隊，沒寫 `segment` 就不知道在說誰：開工前的檢查用它擋 @param {string} name @param {ChainRun} run @param {Campaign} B @returns {{ groups: string[], segs: string[] }[]}
   */
  const meanings = (name, run, B) => once('name:' + name, run, B, () => {
    const out = /** @type {{ groups: string[], segs: string[] }[]} */ ([]);
    for (const s of chainOf(run, B).steps) if (s.seg) {
      const S = segOf(run, B, s.seg), l = S.sets?.[name] ?? (inSeg(S, name) ? [name] : null); if (!l) continue; const key = [...l].sort().join('\n'), was = out.find(x => [...x.groups].sort().join('\n') === key);
      if (!was) out.push({ groups: [...l], segs: [s.seg] }); else if (!was.segs.includes(s.seg)) was.segs.push(s.seg);
    }
    return out;
  });
  /** 一個名字是哪幾隊。寫了 `segment` 的照那一段；沒寫的，各段要是同一群，不同就丟例外、不挑 @param {string} name @param {string | undefined} segment @param {ChainRun} run @param {Campaign} B @returns {string[]} */
  function whoIs(name, segment, run, B) {
    const l = meanings(name, run, B); if (segment) return l.find(x => x.segs.includes(segment))?.groups ?? [name];
    if (l.length > 1) throw Error(`整條路線的條件點名 ${name}，可是${l.map(x => `在 ${x.segs.join('、')} 是 ${x.groups.join('、')}`).join('，')}：要寫 segment 說是哪一段；每一段都要的，拆成 all，一段寫一條`);
    return l[0]?.groups ?? [name];
  }
  /** 判的時候要知道的：合稱是哪幾隊、還沒走到的那一隊有幾個（第一段就要知道後面還有一艘）、選過什麼、重來幾次 @param {ChainRun} run @param {Campaign} B @returns {Known} */
  const known = (run, B) => ({
    groups: (name, segment) => whoIs(name, segment, run, B),
    size: g => { for (const s of chainOf(run, B).steps) if (s.seg) { const n = byId(segOf(run, B, s.seg).groups, g)?.count; if (n !== undefined) return isObj(n) ? Math.max(...n.table.map((/** @type {number[]} */ r) => r[1])) : n; } return 1; },
    chose: () => choseOf(run, B), restarts: () => restartsOf(run),
  });
  /** 問的是哪幾隊；合稱拆開 @param {any} c @param {Known} K @returns {string[]} */
  const groupsOf = (c, K) => [argsOf(c).group].flat().filter(Boolean).flatMap(g => K.groups(g, argsOf(c).segment));
  /** 這個條件會不會在這一段數到：沒點名別的段，而且那一隊在這一段 @param {any} c @param {string} seg @param {ChainRun} run @param {Campaign} B */
  function seenIn(c, seg, run, B) {
    const a = argsOf(c), S = segOf(run, B, seg); if (a.segment && a.segment !== seg) return false;
    return !a.group || groupsOf(c, known(run, B)).some(g => g === 'player' || g === 'any' || inSeg(S, g));
  }
  /**
   * 這顆星問的是不是「別人的事」，而且玩家走了以後還會變壞：最後一段沒打到自己的收場就走，這種星不給。三種都算：
   *   `RUNS` 那五種，和 `hold`（佔住：守在那裡的是別人）
   *   條件表算要守的、或包在 `not` 裡的，而且問的是玩家以外的隊：友艦挨打最多幾次、友艦沒沉、敵機沒投彈、敵人沒到
   * 不算的：問玩家自己的（沒寫 `group`，或就是他那一架）、點名玩家親手做的（`by: "player"`）：走的那一刻就定了
   * @param {any} c @param {SegStep} cur @param {ChainRun} run @param {Campaign} B @param {boolean} [not] @returns {boolean}
   */
  function onOthers(c, cur, run, B, not = false) {
    const l = partsOf(c); if (l) return l.some((/** @type {any} */ x) => onOthers(x, cur, run, B, not)); if (c.not) return onOthers(c.not, cur, run, B, true);
    const a = argsOf(c), k = nameOf(c); if (!seenIn(c, cur.seg, run, B)) return false; if (RUNS.includes(k) || k === 'hold') return true;
    const me = ['player', unitOf(segOf(run, B, cur.seg), cur.role ?? '')];
    return !!a.group && a.by !== 'player' && (not || guarded(c, kinds)) && groupsOf(c, known(run, B)).some(g => !me.includes(g));
  }
  /**
   * 整條鏈會問到的條件，核心打每一段都一起數（`BattleSetup.watch`）：鏈的任務、步驟的 `when`、選項的 `showIf`、帶入的 `count.when`、這次的題目、次要戰果。每一段都是同樣的一份
   * @param {ChainRun} run @param {Campaign} B @returns {any[]}
   */
  const watchList = (run, B) => once('watch', run, B, () => {
    const D = resolved(run, B), ch = chainOf(run, B), out = new Map(), put = (/** @type {any} */ c) => { for (const x of leaves(c)) if (!('chose' in x || 'restarts' in x || 'win' in x)) out.set(JSON.stringify(x), x); };
    if (chainGoal(run, B)) for (const c of inGoal(wholeGoal(run, B))) put(c);
    put(named(byId(ch.goal?.[run.arms]?.orders, run.pickedOrder ?? '')?.when, B));
    for (const b of D.badges ?? []) if ((!b.scene || b.scene === ch.scene) && (!b.arms || b.arms.includes(run.arms)) && (!b.rampage || b.rampage.includes(run.rampage))) put(named(b.when, B));
    for (const s of ch.steps) {
      put(named(s.when, B)); const q = s.choices ?? (s.transit && byId(D.transits, s.transit)?.options);
      if (q) for (const o of byId(D.choices, q).options) put(named(o.showIf, B));
      if (s.seg) for (const c of segOf(run, B, s.seg).carry ?? []) put(named(c.count?.when, B));
    }
    return [...out.values()];
  });
  /** 條件點名的合稱是哪幾隊（這一段自己有的也寫）、不在這一段的隊有幾個：戰鬥中看不到別的段，由這裡告訴它。條件寫了 `segment` 的，合稱那一格的鍵是 `段:合稱` @param {any[]} conds @param {string} seg @param {ChainRun} run @param {Campaign} B @returns {NonNullable<Goal['names']>} */
  function namesIn(conds, seg, run, B) {
    const K = known(run, B), S = segOf(run, B, seg), sets = /** @type {Record<string, string[]>} */ ({}), size = /** @type {Record<string, number>} */ ({});
    for (const c of conds) for (const g of calls(c)) { const at = argsOf(c).segment, l = K.groups(g, at); if (l.length !== 1 || l[0] !== g) sets[at ? at + ':' + g : g] = [...l]; if ([argsOf(c).group].flat().includes(g)) for (const x of l) if (!inSeg(S, x)) size[x] = K.size(x); }
    return { sets, size };
  }
  /**
   * 最後一筆（還沒打）這一段的任務，放進 `BattleSetup.goal`。三種：
   *   整條鏈有任務，而且這一段就是最後一步 → 整條鏈的任務，前面做到的也算（`whole`）
   *   整條鏈沒有任務，這個角色在這一段有 → 他自己的，只看這一段
   *   其他 → 中間段（`mid`）：沒有輸贏，只收場。整條鏈有任務時，段自己的 `goal` 不看
   * 只有一段的（而且是最後一步）就是 `goalOf` 那一份，一格都不多
   * @param {ChainRun} run @param {Campaign} B @returns {Goal}
   */
  function taskOf(run, B) {
    const cur = run.path.at(-1); if (cur?.kind !== 'seg') throw Error('最後一步不是一段'); const ch = chainOf(run, B), i = at(run, ch); if (i < 0) throw Error('這條鏈沒有這一步：' + cur.step);
    const whole = chainGoal(run, B), last = i === ch.steps.length - 1, one = ch.steps.filter((/** @type {any} */ s) => s.seg).length === 1; if (one && last) return goalOf(run, B);
    const before = { ...run, path: run.path.slice(0, -1) }, cap = capOf(before), base = usedSec(before), ahead = /** @type {NonNullable<Goal['ahead']>} */ (last ? 'none' : ch.steps.slice(i + 1).some((/** @type {any} */ s) => s.seg) ? 'segs' : 'steps');
    const watch = watchList(run, B); if (!whole && ownGoal(segOf(run, B, cur.seg), cur.role, run)) return { ...goalOf(run, B), cap, ahead, names: namesIn(watch, cur.seg, run, B) };
    const G = whole ? wholeGoal(run, B) : null, names = namesIn([...watch, ...(G ? inGoal(G) : [])], cur.seg, run, B);
    if (whole && last) return { ...G, whole: true, keep: G.stars.map((/** @type {any} */ c) => onOthers(c, cur, run, B)), base, cap, ahead, names };
    return { mid: true, win: null, stars: [], hold: false, watch, runs: !!G && inGoal(G).some(c => RUNS.includes(nameOf(c)) && seenIn(c, cur.seg, run, B)), base, cap, ahead, names };
  }

  // ════════ 二、好幾段加起來是多少 ════════
  /** 選過什麼：後面的蓋前面 @param {ChainRun} run @param {Campaign} B @returns {Record<string, string>} */
  const choseOf = (run, B) => Object.assign({}, ...run.path.map(s => s.kind === 'seg' ? s.result?.chose : Object.fromEntries(picks({ ...run, path: [s] }, B))));
  /** 選過什麼、每一段重來幾次、還剩幾條命、整條鏈數到多少。只從整場紀錄疊，不另外存 @param {ChainRun} run @param {Campaign} B @returns {ChainState} */
  function chainState(run, B) {
    const segs = countsOf(run), counts = /** @type {Record<string, Tally>} */ ({});
    for (const key of new Set(segs.flatMap(s => Object.keys(s.tally)))) { const t = pile(JSON.parse(key), segs.map(s => s.tally[key])); if (t) counts[key] = t; }
    return { restarts: restartsOf(run), livesLeft: fought(run).reduce((n, s) => s.result.livesLeft ?? n, /** @type {number | null} */ (null)), chose: choseOf(run, B), counts };
  }
  /** 最後一段打完以後飛的航程：油看航程的；走完整條鏈、人還在、油沒用完，就算回來了 @param {any} c @param {ChainRun} run @param {Campaign} B @returns {Tally | undefined} */
  function after(c, run, B) {
    const name = nameOf(c), last = fought(run).at(-1), r = last?.result; if ((name !== 'fuel' && name !== 'returned') || argsOf(c).segment || argsOf(c).eachSegment || !last || !r) return undefined;
    const mine = unitOf(segOf(run, B, last.seg), last.role ?? ''), leg = run.path.slice(run.path.indexOf(last) + 1).filter(s => s.kind === 'transit').at(-1);
    const flown = leg?.kind === 'transit' ? /** @type {any} */ (leg.out)?.units?.find((/** @type {any} */ u) => u.group === mine) : null;
    if (name === 'fuel') return flown ? { have: flown.fuel, of: 1 } : undefined;
    const me = r.units.filter(u => u.group === mine).at(-1); if (total(c, [{ seg: last.seg, tally: r.tally }], known(run, B))?.have) return undefined;
    return { have: r.chain === 'next' && me?.life !== 'gone' && (flown?.fuel ?? me?.fuel ?? 0) > 0 ? 1 : 0, of: 1 };
  }
  /** 一個條件現在成不成立，段與段之間、結算用。沒寫＝成立 @param {any} when @param {ChainRun} run @param {Campaign} B @returns {boolean} */
  function judge(when, run, B) {
    if (!when) return true; const segs = countsOf(run), K = known(run, B);
    return holds(named(when, B), c => { const t = after(c, run, B); return t ? enough(c, t) : ask(c, segs, K); });
  }
  /** 帶入的 `count.when` 用（`carryIn` 的 `holds`）：現在這一步以前走過的，條件成不成立 @param {ChainRun} run @param {Campaign} B @returns {(when: any) => boolean} */
  const holdsBefore = (run, B) => { const past = { ...run, path: run.path.slice(0, -1) }; return when => judge(when, past, B); };

  // ════════ 三、一段收場以後 ════════
  /**
   * 這一段選得到的角色。電腦開的在前面的段沒了，下一段不出場（0-5a 第 17 題「接下一段」），所以不給選；玩家的沒了是換一架新的，照樣給。照帶入算，不另外寫一套。
   * 一個都不剩就照戰役檔原本的，不給空的。段間才沉的看不出來：這裡沒有 `settle` @param {any} s 這一步 @param {string} step @param {ChainRun} run @param {any} D 套好補丁的戰役檔 @returns {string[]}
   */
  function seats(s, step, run, D) {
    const S = byId(D.segments, s.seg), past = fought(run), from = (/** @type {any} */ c) => past.some(p => p.step === c.from || p.seg === c.from);
    const l = s.roles.filter((/** @type {string} */ r) => {
      const g = unitOf(S, r), carry = (S.carry ?? []).filter((/** @type {any} */ c) => c.group && unitOf(S, c.group) === g && from(c)).map((/** @type {any} */ c) => ({ from: c.from, group: c.group, fields: c.fields }));
      if (!carry.length) return true;
      const at = /** @type {ChainRun} */ ({ ...run, path: [...run.path, { kind: 'seg', step, seg: s.seg, role: r }] });
      return carryIn(at, { ...D, segments: D.segments.map((/** @type {any} */ x) => x === S ? { ...S, carry, ifSkipped: { [g]: {}, ...S.ifSkipped } } : x) }).groups[g]?.units[0]?.life !== 'gone';
    });
    return l.length ? l : s.roles;
  }
  /** 接下來走哪一步：從最後一步往後找第一個 `when` 成立的；選了帶 `goto` 的就從那一步找起。結果寫了 `stop` 就是走完 @param {ChainRun} run @param {Campaign} B @returns {NextStep} */
  function nextStep(run, B) {
    const ch = chainOf(run, B), D = resolved(run, B), ids = ch.steps.map(stepId), last = run.path.at(-1); let i = 0;
    if (last) {
      if (last.kind === 'seg' && !last.result) throw Error('最後一段還沒有結果');
      if (last.kind === 'seg' && last.result?.chain === 'stop') return { kind: 'end' };
      i = ids.indexOf(last.step) + 1; if (!i) throw Error('這條鏈沒有這一步：' + last.step);
      const pick = last.kind === 'seg' ? null : picks({ ...run, path: [last] }, B)[0];
      const go = pick ? byId(byId(D.choices, pick[0]).options, pick[1]).effect?.find((/** @type {any} */ e) => e.goto)?.goto : null;
      if (go === 'end') return { kind: 'end' };
      if (go) { i = ids.indexOf(go); if (i < 0) throw Error('這條鏈沒有這一步：' + go); }
    }
    for (; i < ids.length; i++) {
      const s = ch.steps[i]; if (!judge(s.when, run, B)) continue;
      if (s.seg) return { kind: 'seg', step: ids[i], seg: s.seg, roles: seats(s, ids[i], run, D) };
      if (s.transit) return { kind: 'transit', step: ids[i], transit: s.transit };
      return { kind: 'choice', step: ids[i], choice: s.choices, options: byId(D.choices, s.choices).options.filter((/** @type {any} */ o) => judge(o.showIf, run, B)).map((/** @type {any} */ o) => o.id) };
    }
    return { kind: 'end' };
  }
  /**
   * 一段打完、後面還有段：整條鏈還贏不贏得了。`lost`＝已經不可能，外殼立刻講，並問「重來這一段（建議）／繼續打完」。寧可少說，不可以說錯。
   * 引擎自己算得出來的：輸的條件已成立；要保住的剩不夠；點名的段走過了沒做到；每一段都要的破了。算不出來的（剩一次機會卻要兩艘），戰役檔寫 `goal.hopeless`
   * @param {ChainRun} run @param {Campaign} B @returns {'open' | 'lost'}
   */
  function outlook(run, B) {
    if (!fought(run).length || !chainGoal(run, B) || nextStep(run, B).kind === 'end') return 'open';
    const ch = chainOf(run, B), left = /** @type {string[]} */ (ch.steps.slice(at(run, ch) + 1).filter((/** @type {any} */ s) => s.seg).map((/** @type {any} */ s) => s.seg)); if (!left.length) return 'open';
    const g = wholeGoal(run, B), segs = countsOf(run), K = known(run, B), seen = (/** @type {any} */ x) => ask(x, segs, K);
    /** 後面還有沒有這一隊：分隊、角色（電腦開的也算）、分批進場的；沒點名的是玩家自己 @param {string | null} g2 */
    const later = g2 => left.some(id => g2 === null || g2 === 'player' || inSeg(segOf(run, B, id), g2));
    /** 還有沒有可能成立 @param {any} c @returns {boolean} */
    const can = c => {
      const l = partsOf(c); if (l) { const n = l.filter(can).length; return c.all ? n === l.length : n >= (c.any ? 1 : c.atLeast); }
      if (c.not) return !leaves(c.not).every(x => seen(x) && fixed(x) && !capped(x)) || !holds(c.not, seen);
      const name = nameOf(c), a = argsOf(c); if (seen(c)) return true;
      if (a.segment && !left.includes(a.segment)) return false;                                     // 點名的那一段走過了
      if (a.eachSegment && segs.some(s => (!a.segment || s.seg === a.segment) && !enough(c, total(c, [s], K)))) return false;
      if (EVERY.includes(name) && segs.some(s => total(c, [s], K))) return false;                   // 有一段破了
      if (name === 'protect') {   // 沉了的不會回來；還在後面的先當成都在；跳過沒打的段，不算你保住
        const l2 = cells(c, K.groups).map(x => pile(x.leaf, segs.map(s => s.tally[x.key])) ?? (n => ({ have: later(x.group) ? n : 0, of: n }))(K.size(x.group ?? 'player')));
        return enough(c, l2.reduce((x, y) => ({ have: x.have + y.have, of: x.of + y.of })));
      }
      return fixed(c) ? !capped(c) : true;
    };
    const now = (/** @type {any} */ c) => holds(c, seen);
    return (g.lose && now(g.lose)) || (g.hopeless && now(g.hopeless)) || !can(g.win) ? 'lost' : 'open';
  }

  // ════════ 四、整條鏈的輸贏與星數 ════════
  /**
   * 只有這一個地方出。三種情形：
   *   最後一步就是段、而且打到了 → 那一段已經判過，照抄（只有一段的鏈也是這樣）
   *   整條鏈有任務，停在別的地方（中間就停、打完還有航程或選擇、後面的步都跳過）→ 走完才判這一次
   *   整條鏈沒有任務 → 看最後打的那一段自己的；`stars: "average"` 每段平均
   * @param {ChainRun} run @param {Campaign} B @returns {ChainResult}
   */
  function settleChain(run, B) {
    if (nextStep(run, B).kind !== 'end') throw Error('還沒走完');
    const segs = fought(run), last = segs.at(-1), r = last?.result; if (!last || !r) throw Error('一段都沒打');
    const cap = capOf(run), none = /** @type {ChainResult['stars']} */ ([{ ok: false }, { ok: false }, { ok: false }]), whole = chainGoal(run, B);
    /** @param {'win' | 'lose' | 'partial'} outcome @param {ChainResult['stars']} stars @param {number} partial @param {ChainResult['because']} because @returns {ChainResult} */
    const out = (outcome, stars, partial, because) => {
      const s = /** @type {ChainResult['stars']} */ (/** @type {unknown} */ (stars.map((x, i) => ({ ...x, ok: outcome === 'win' && x.ok && i < cap })))), p = /** @type {0 | 1 | 2} */ (outcome === 'partial' ? Math.min(partial, cap) : 0);
      return { outcome, because, stars: s, partialStars: p, total: /** @type {0 | 1 | 2 | 3} */ (outcome === 'win' ? s.filter(x => x.ok).length : p), at: last.step };
    };
    const line = (/** @type {string} */ outcome, text = '') => ({ text: text || `result.${outcome}.${r.ended}`, args: { sec: Math.round(usedSec(run)) } });
    if (whole && r.outcome === 'done') {
      const g = wholeGoal(run, B), stopped = r.chain === 'stop', win = (!stopped || (r.ended === 'timeout' && !g.hold)) && !(g.lose && judge(g.lose, run, B)) && judge(g.win, run, B), K = known(run, B), counts = countsOf(run);
      // 場長上限到了，可是前面的段已經達標：到上限「沒達標」才輸，所以算贏。半路停下來的，要守的部分達成不算
      const v = settleOne({ ...g, base: 0 }, r.ended, c => judge(c, run, B), { wonAt: win ? usedSec(run) : null, cap, due: !stopped });
      const told = (/** @type {any} */ c) => { const t = after(c, run, B); return t ? { have: t.have, need: argsOf(c).atLeast ?? 1 } : gauge(c, counts, K); };
      const stars = /** @type {any} */ (v.stars).map((/** @type {any} */ s, /** @type {number} */ i) => { const l = leaves(g.stars[i]); return l.length === 1 && !('win' in l[0]) ? { ...s, ...told(l[0]) } : s; });
      return out(/** @type {any} */ (v.outcome), stars, v.partialStars, line(v.outcome, v.text));
    }
    if (r.outcome === 'done') { if (r.chain !== 'stop') throw Error(`走到 ${last.step} 就沒有了，可是沒有人判輸贏`); return out('lose', none, 0, line('lose')); }   // 還沒走到有任務的那一段就停了
    let stars = r.stars ?? none;
    if (!whole && resolved(run, B).result?.stars === 'average' && r.outcome === 'win') {   // 每段各三顆，取平均、小數捨去；贏了至少一顆
      const n = Math.max(1, Math.floor(segs.reduce((x, s) => x + (s.result.outcome === 'win' ? s.result.stars?.filter(k => k.ok).length ?? 0 : s.result.partialStars ?? 0), 0) / segs.length)); stars = /** @type {any} */ ([0, 1, 2].map(i => ({ ok: i < n })));
    }
    return out(r.outcome, stars, r.partialStars, r.because);
  }
  return { nextStep, judge, settleChain, chainState, outlook, redo, taskOf, watchList, holdsBefore, resolved, wholeGoal, known, meanings, playedSec };
}
