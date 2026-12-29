// 【未定案，由 0-5e 定】走一條鏈的參考程式（0-5d 第 4 輪留下的）。**1-1 不要照它做**，留著給 0-5e 當起點。
// 只有一段的戰役（擊沉大和）已定案，看 engine/core/end.js，不受這裡影響。
// 已知錯在五處（07-crosscheck.md 1.3）：①任務漏套難度、題目、挑戰卡、時間乘數、"@段"，鍵也和核心看到的對不上 ②最後一段自己的小任務達成會被當成整條贏
// ③最後一段有的一開場就成立、有的收不了場，查不出來 ④打完後面還有步時，沒有「重來這一段」⑤「一次齊射」「同一趟」「不同目標」跨段被加起來。
//
// 這是設計書的參考，不是引擎。
// 只用 engine/public.d.ts 的型別與戰役檔的格子，核對：
//   tsc --noEmit --allowJs --checkJs --strict --target es2023 --module nodenext docs/plans/07-chain/chain.mjs
//
/** @typedef {import('../../../engine/public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../../../engine/public.d.ts').RunStep} RunStep */
/** @typedef {import('../../../engine/public.d.ts').NextStep} NextStep */
/** @typedef {import('../../../engine/public.d.ts').ChainState} ChainState */
/** @typedef {import('../../../engine/public.d.ts').ChainResult} ChainResult */
/** @typedef {import('../../../engine/public.d.ts').BattleResult} BattleResult */
/** @typedef {import('../../../engine/public.d.ts').UnitResult} UnitResult */
/** @typedef {import('../../../engine/public.d.ts').StarResult} StarResult */
/** @typedef {import('../../../engine/public.d.ts').SegEnd} SegEnd */
/** @typedef {import('../../../engine/public.d.ts').Tally} Tally */
/** @typedef {Extract<RunStep, {kind: 'seg'}>} SegStep */
/** 戰役檔。檢查工具查過才走到這裡，所以裡面不再查格子 @typedef {any} Campaign */

const clone = (/** @type {any} */ x) => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const isObj = (/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v);
/** 步驟代號 @param {any} s @returns {string} */
export const stepId = s => s.id ?? s.seg ?? s.choices ?? s.transit;
/** @param {any[]} l @param {string} id */
const byId = (l, id) => l?.find(x => x.id === id);

// ════════ 一、條件 ════════
// 一段裡數到多少，寫在那一段結果的 tally；段與段之間只讀 tally，不重看單位。

const ASK = ['atLeast', 'atMost', 'atLeastFrac', 'atMostFrac'], WHERE = ['segment', 'eachSegment'];
/** 會變回去的：看最後記到的那一段（0-5b 第 5 題） */
export const LAST = ['heel', 'protect', 'usable', 'hull', 'survive', 'returned', 'escape', 'hold', 'fuel', 'inflight', 'coverage', 'hit-rate', 'procedure'];
/** 從頭到尾都要守住的：每一段都要成立，有一段破了就破了 */
export const EVERY = ['undetected', 'escort', 'cease-fire'];
// 其他的一旦成立就鎖住：每一段加起來。`state-time` 的時間與總時間都加
const nameOf = (/** @type {any} */ c) => Object.keys(c)[0];
const isGroup = (/** @type {any} */ c) => c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);
const argsOf = (/** @type {any} */ c) => { const a = c[nameOf(c)]; return isObj(a) ? a : {}; };
/** @param {any} v @returns {any} */
const sorted = v => Array.isArray(v) ? v.map(sorted) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;

/** 條件的鍵 @param {any} c @returns {string} */
export function condKey(c) {
  const k = nameOf(c), v = c[k];
  if (!isObj(v)) return JSON.stringify({ [k]: v });
  const a = Object.fromEntries(Object.entries(v).filter(([q]) => !ASK.includes(q) && !WHERE.includes(q)));
  return JSON.stringify({ [k]: sorted(a) });
}
/** 把一個條件拆成葉子。`chose`、`restarts`、`win` 不用數：前兩個看紀錄，`{"win": true}` 看判出來的輸贏 @param {any} c @param {any[]} out @returns {any[]} */
export function leaves(c, out = []) {
  if (!c) return out;
  const l = isGroup(c); if (l) { for (const x of l) leaves(x, out); return out; }
  if (c.not) return leaves(c.not, out);
  if (!('chose' in c) && !('restarts' in c) && c.win !== true) out.push(c);
  return out;
}
/** 數到的夠不夠 @param {any} a 條件的參數 @param {Tally | undefined} t */
function enough(a, t) {
  if (!t) return false;                                   // 那一段沒走過、或沒有那一隊：不成立
  const whole = t.of > 1, frac = (/** @type {number} */ f) => whole ? Math.ceil(f * t.of - 1e-9) : f * t.of;
  if (a.atLeast === 'all' && t.have < t.of) return false;
  if (typeof a.atLeast === 'number' && t.have < a.atLeast) return false;
  if (typeof a.atLeastFrac === 'number' && t.have < frac(a.atLeastFrac)) return false;
  if (typeof a.atMost === 'number' && t.have > a.atMost) return false;
  if (typeof a.atMostFrac === 'number' && t.have > a.atMostFrac * t.of) return false;
  return ASK.some(q => q in a) || t.have >= 1;
}
/** @param {ChainRun} run @returns {SegStep[]} 打完的段，照先後 */
const fought = run => /** @type {SegStep[]} */ (run.path.filter(s => s.kind === 'seg' && s.result));
/** 幾段疊成一個數 @param {string} name @param {(Tally | undefined)[]} l @returns {Tally | undefined} */
export function pile(name, l) {
  const has = /** @type {Tally[]} */ (l.filter(Boolean)); if (!has.length) return undefined;
  if (LAST.includes(name)) return has[has.length - 1];
  if (EVERY.includes(name)) return has.reduce((a, b) => b.have < a.have ? b : a);
  const add = (/** @type {'have' | 'of'} */ k) => has.reduce((n, t) => n + t[k], 0);
  return { have: add('have'), of: name === 'state-time' ? add('of') : Math.max(...has.map(t => t.of)) };
}
/** 贏的條件裡第一個沒成立的：結算那一句「差多少」用 @param {any} c @param {ChainRun} run @param {Campaign} B @returns {Record<string, string | number>} */
function short(c, run, B) {
  const x = leaves(c).find(y => !judge(y, run, B)); if (!x) return {};
  const a = argsOf(x), t = chainState(run, B).counts[condKey(x)] ?? { have: 0, of: 1 };
  return { what: nameOf(x), have: t.have, need: a.atLeast === 'all' ? t.of : a.atLeast ?? (a.atLeastFrac ? Math.ceil(a.atLeastFrac * t.of) : 1) };
}

/**
 * 一個條件成不成立，段與段之間、整條鏈判定用。
 * @param {any} c @param {ChainRun} run @param {Campaign} B @param {boolean} [won] 判星星時才有：這條鏈贏了沒
 * @returns {boolean}
 */
export function judge(c, run, B, won) {
  if (!c) return true;
  if (c.all) return c.all.every((/** @type {any} */ x) => judge(x, run, B, won));
  if (c.any) return c.any.some((/** @type {any} */ x) => judge(x, run, B, won));
  if (c.not) return !judge(c.not, run, B, won);
  if (Array.isArray(c.of)) return c.of.filter((/** @type {any} */ x) => judge(x, run, B, won)).length >= c.atLeast;
  const name = nameOf(c), a = argsOf(c), st = chainState(run, B);
  if (name === 'chose') return st.chose[a.choice] === a.option;
  if (name === 'restarts') { const n = a.segment ? st.restarts[a.segment] ?? 0 : Object.values(st.restarts).reduce((x, y) => x + y, 0); return n <= a.atMost; }
  if (name === 'win') { if (!won) return false; if (c.win === true) return true; }
  const segs = fought(run).filter(s => !a.segment || s.seg === a.segment), key = condKey(c);
  if (a.eachSegment) return segs.length > 0 && segs.every(s => enough(a, s.result?.tally[key]));
  let t = a.segment ? pile(name, segs.map(s => s.result?.tally[key])) : st.counts[key];
  if (!a.segment) t = afterwards(name, a, t, run, B);
  return enough(a, t);
}
/** 最後一段打完以後的事：飛過航程的，油看航程；鏈正常走完、人還在、油沒用完，就算回來了 @param {string} name @param {any} a @param {Tally | undefined} t @param {ChainRun} run @param {Campaign} B */
function afterwards(name, a, t, run, B) {
  if (name !== 'fuel' && name !== 'returned') return t;
  const last = fought(run).at(-1); if (!last?.result) return t;
  const mine = unitOf(byId(B.segments, last.seg), last.role ?? '');
  const tail = run.path.slice(run.path.indexOf(last) + 1), leg = tail.filter(s => s.kind === 'transit').at(-1);
  const flown = leg?.kind === 'transit' ? /** @type {any} */ (leg.out)?.units?.find((/** @type {any} */ u) => u.group === mine) : null;
  const me = last.result.units.filter(u => u.group === mine).at(-1), fuel = flown?.fuel ?? me?.fuel ?? 0;
  if (name === 'fuel') return flown && !a.group ? { have: fuel, of: 1 } : t;
  if (t && t.have >= 1) return t;
  return { have: last.result.chain === 'next' && me?.life !== 'gone' && fuel > 0 ? 1 : 0, of: 1 };
}

/**
 * 把整場紀錄疊成累計。每一段的結果只寫自己的，所以疊幾次都一樣。
 * @param {ChainRun} run @param {Campaign} B @returns {ChainState}
 */
export function chainState(run, B) {
  const restarts = /** @type {Record<string, number>} */ ({}), chose = /** @type {Record<string, string>} */ ({}), counts = /** @type {Record<string, Tally>} */ ({});
  /** @type {number | null} */ let livesLeft = null;
  for (const s of run.path) {
    if (s.kind === 'choice') chose[s.choice] = s.picked;
    else if (s.kind === 'transit') { const q = byId(B.transits, s.transit)?.options; if (q && s.picked) chose[q] = s.picked; }
    else { if (s.restarts) restarts[s.seg] = (restarts[s.seg] ?? 0) + s.restarts; if (s.result) { Object.assign(chose, s.result.chose); if (s.result.livesLeft !== null) livesLeft = s.result.livesLeft; } }
  }
  const segs = fought(run);
  for (const key of new Set(segs.flatMap(s => Object.keys(s.result?.tally ?? {})))) { const t = pile(nameOf(JSON.parse(key)), segs.map(s => s.result?.tally[key])); if (t) counts[key] = t; }
  return { restarts, livesLeft, chose, counts };
}

// ════════ 二、任務是哪一套 ════════

/** 這一種組合用哪一套 goal；沒有是 null。`common` 補沒寫的格子；寫字串＝和那一套一樣 @param {any} goal @param {ChainRun} run @returns {any} */
export function pickGoal(goal, run) {
  if (!goal) return null;
  let g = goal[run.rampage ? 'rampage' : run.arms]; for (let i = 0; typeof g === 'string' && i < 3; i++) g = goal[g];
  return g || goal.common ? { ...goal.common, ...g } : null;
}
/** 這個角色在這一段自己的 goal @param {any} S @param {string | null} role @param {ChainRun} run */
export function segGoal(S, role, run) {
  let R = role ? S.roles[role] : null; if (!R) return null;
  if (R.shareWith && !R.goal) R = S.roles[R.shareWith];
  if (typeof R.goal === 'string') R = S.roles[R.goal.slice(1)];
  return pickGoal(R.goal, run);
}
/** @param {ChainRun} run @param {Campaign} B */
export const chainOf = (run, B) => byId(B.chains, run.chain);
/** 後面還有沒有別的段。只看這條鏈怎麼寫，不管條件成不成立 @param {any} ch @param {string} step */
export const moreSegs = (ch, step) => ch.steps.slice(ch.steps.findIndex((/** @type {any} */ s) => stepId(s) === step) + 1).some((/** @type {any} */ s) => s.seg);
/** 核心打每一段都要數的條件：鏈與段的 goal、步驟的 when、選項的 showIf、帶入的 count.when @param {ChainRun} run @param {Campaign} B @returns {any[]} */
export function watchList(run, B) {
  const ch = chainOf(run, B), D = resolve(run, B); /** @type {Map<string, any>} */ const out = new Map();
  const put = (/** @type {any} */ c) => { for (const x of leaves(c)) out.set(condKey(x), x); };
  const goal = (/** @type {any} */ g) => { if (g) for (const c of [g.win, g.lose, ...(g.stars ?? []), ...(g.partial ?? []).map((/** @type {any} */ p) => p.when), ...(g.orders ?? []).map((/** @type {any} */ o) => o.when)]) put(c); };
  goal(pickGoal(chainOf(run, D).goal, run));
  const cur = run.path.at(-1); if (cur?.kind === 'seg') goal(segGoal(byId(D.segments, cur.seg), cur.role, run));
  for (const s of ch.steps) {
    put(s.when);
    const q = s.choices ?? (s.transit && byId(B.transits, s.transit)?.options); if (q) for (const o of byId(B.choices, q).options) put(o.showIf);
    if (s.seg) for (const c of byId(D.segments, s.seg).carry ?? []) put(c.count?.when);
  }
  return [...out.values()];
}

// ════════ 三、下一步 ════════

/** @param {ChainRun} run @param {Campaign} B @returns {NextStep} */
export function nextStep(run, B) {
  const ch = chainOf(run, B), ids = ch.steps.map(stepId), last = run.path.at(-1); let i = 0;
  if (last) {
    if (last.kind === 'seg' && !last.result) throw Error('最後一段還沒有結果');
    if (last.kind === 'seg' && last.result?.chain === 'stop') return { kind: 'end' };
    i = ids.indexOf(last.step) + 1;
    const q = last.kind === 'choice' ? last.choice : last.kind === 'transit' ? byId(B.transits, last.transit)?.options : null, picked = last.kind === 'seg' ? null : last.picked;
    const go = q && picked ? byId(byId(B.choices, q).options, picked).effect?.find((/** @type {any} */ e) => e.goto)?.goto : null;
    if (go === 'end') return { kind: 'end' };
    if (go) i = ids.indexOf(go);
  }
  for (; i < ids.length; i++) {
    const s = ch.steps[i]; if (!judge(s.when, run, B)) continue;
    if (s.seg) return { kind: 'seg', step: ids[i], seg: s.seg, roles: s.roles };
    if (s.transit) return { kind: 'transit', step: ids[i], transit: s.transit };
    return { kind: 'choice', step: ids[i], choice: s.choices, options: byId(B.choices, s.choices).options.filter((/** @type {any} */ o) => judge(o.showIf, run, B)).map((/** @type {any} */ o) => o.id) };
  }
  return { kind: 'end' };
}

// ════════ 四、一段怎麼收場（核心在 end 那一刻做） ════════

/**
 * 收場表：這一段的輸贏，和整條鏈還走不走。`tally` 是這一段數到的；最後一筆就是這一段。
 * 贏了就是贏了：達成以後才被擊落、時間到，還是贏。
 * @param {SegEnd} ended @param {Pick<BattleResult, 'tally' | 'chose' | 'units' | 'livesLeft' | 'starCap'>} got @param {ChainRun} run @param {Campaign} B
 * @returns {Pick<BattleResult, 'outcome' | 'ended' | 'chain' | 'stars' | 'partialStars' | 'starCap'>}
 */
export function endSegment(ended, got, run, B) {
  const cur = /** @type {SegStep} */ (run.path.at(-1)), D = resolve(run, B), goal = segGoal(byId(D.segments, cur.seg), cur.role, run);
  const dead = ended === 'failed' || ended === 'lost' || ended === 'timeout' || ended === 'script-lose';
  if (!goal) return { outcome: 'done', ended, chain: dead ? 'stop' : 'next', stars: null, partialStars: 0, starCap: got.starCap };
  // 段自己的 goal 只看這一段，所以拿一份只有這一段（和前面選過什麼）的紀錄來判
  const only = /** @type {ChainRun} */ ({ ...run, path: [...run.path.slice(0, -1).filter(s => s.kind !== 'seg'), { ...cur, result: { ...got, chain: dead ? 'stop' : 'next' } }] });
  const v = verdict(goal, ended, only, B, got.starCap);
  const chain = dead || (v.outcome === 'lose' && ended !== 'trip') ? 'stop' : 'next';
  return { outcome: v.outcome, ended, chain, stars: v.stars, partialStars: v.partialStars, starCap: got.starCap };
}
/** 照一套 goal 判：先看贏，再看部分達成，都不是就是輸 @param {any} goal @param {SegEnd} ended @param {ChainRun} run @param {Campaign} B @param {1 | 3} cap */
function verdict(goal, ended, run, B, cap) {
  const win = ended === 'won' || ended === 'script-win' || (ended !== 'failed' && ended !== 'script-lose' && judge(goal.win, run, B));
  const part = win ? null : (goal.partial ?? []).filter((/** @type {any} */ p) => judge(p.when, run, B)).sort((/** @type {any} */ a, /** @type {any} */ b) => b.stars - a.stars)[0];
  const stars = /** @type {[StarResult, StarResult, StarResult]} */ ([0, 1, 2].map(i => ({ ok: win && i < cap && (i === 0 || judge(goal.stars?.[i], run, B, true)) })));
  return { outcome: /** @type {'win' | 'lose' | 'partial'} */ (win ? 'win' : part ? 'partial' : 'lose'), stars, partialStars: /** @type {0 | 1 | 2} */ (part ? Math.min(part.stars, cap) : 0), part };
}

// ════════ 五、整條鏈的輸贏與星數 ════════

/** @param {ChainRun} run @param {Campaign} B @returns {ChainResult} */
export function settleChain(run, B) {
  if (nextStep(run, B).kind !== 'end') throw Error('還沒走完');
  const segs = fought(run), last = segs.at(-1), r = last?.result; if (!last || !r) throw Error('一段都沒打');
  const goal = pickGoal(chainOf(run, resolve(run, B)).goal, run), cap = /** @type {1 | 3} */ (Math.min(...segs.map(s => s.result?.starCap ?? 3)));
  const none = /** @type {[StarResult, StarResult, StarResult]} */ ([{ ok: false }, { ok: false }, { ok: false }]);
  /** @type {'win' | 'lose' | 'partial'} */ let outcome; let stars = /** @type {ChainResult['stars']} */ (none), partialStars = /** @type {0 | 1 | 2} */ (0), text = '';
  if (goal) {                                             // 整條鏈一套任務：拿整場紀錄判，含最後的航程與選擇
    const v = verdict(goal, r.ended, run, B, cap); ({ outcome, stars, partialStars } = v); text = v.part?.text ?? '';
  } else if (r.outcome !== 'done') {                      // 鏈自己沒有任務：看最後走到的那一段
    outcome = r.outcome; stars = r.stars ?? none; partialStars = r.partialStars;
    if (B.result?.stars === 'average' && outcome === 'win') { // 每段各三顆，取平均、小數捨去；贏了至少一顆
      const n = Math.min(cap, Math.max(1, Math.floor(segs.reduce((x, s) => x + (s.result?.outcome === 'win' ? s.result.stars?.filter(k => k.ok).length ?? 0 : s.result?.partialStars ?? 0), 0) / segs.length)));
      stars = /** @type {[StarResult, StarResult, StarResult]} */ ([0, 1, 2].map(i => ({ ok: i < n })));
    }
  } else if (r.chain === 'stop') outcome = 'lose';        // 還沒走到有任務的那一段就結束了
  else throw Error(`走到 ${last.step} 就沒有了，可是鏈和這一段都沒有 goal，沒有人判輸贏`);
  stars = /** @type {ChainResult['stars']} */ (/** @type {unknown} */ (stars.map((s, i) => ({ ...s, ok: s.ok && i < cap })))); partialStars = /** @type {0 | 1 | 2} */ (Math.min(partialStars, cap));
  const total = /** @type {0 | 1 | 2 | 3} */ (outcome === 'win' ? stars.filter(s => s.ok).length : outcome === 'partial' ? partialStars : 0);
  return { outcome, because: { text: text || (outcome === 'win' ? 'end.win' : 'end.' + r.ended), args: outcome === 'win' || !goal ? {} : short(goal.win, run, B) }, stars, partialStars, total, at: last.step };
}

// ════════ 六、組開戰設定：這裡只做「套補丁」與「帶入」兩件 ════════

const at = (/** @type {any} */ o, /** @type {string} */ k) => Array.isArray(o) ? byId(o, k) ?? o[/** @type {any} */ (k)] : o?.[k];
/** @param {any} B @param {any[]} list @param {string} [root] */
function patch(B, list, root = '') {
  for (const p of list ?? []) {
    if (!p.set && !p.add && !p.remove) continue;
    const ks = (root + (p.set ?? p.add ?? p.remove)).split('.'), last = /** @type {string} */ (ks.pop()); let o = B;
    for (const k of ks) { let n = at(o, k); if (n === undefined) { n = {}; o[k] = n; } o = n; }
    const i = Array.isArray(o) ? o.findIndex(x => x?.id === last) : -1;
    if (p.set) o[i < 0 ? last : i] = clone(p.to); else if (p.add) (o[last] ??= []).push(clone(p.item)); else if (Array.isArray(o)) o.splice(i, 1); else delete o[last];
  }
}
/** @type {WeakMap<object, Map<string, Campaign>>} */ const memo = new WeakMap();
/** 照兵器、無雙、變化、選過的選項套好補丁的戰役檔 @param {ChainRun} run @param {Campaign} B0 @returns {Campaign} */
export function resolve(run, B0) {
  const picks = Object.entries(chainPicks(run, B0)), key = JSON.stringify([run.arms, run.rampage, run.variants, picks]);
  let m = memo.get(B0); if (!m) memo.set(B0, m = new Map()); const hit = m.get(key); if (hit) return hit;
  const B = clone(B0);
  for (const S of B.segments) {
    const p = `segments.${S.id}.`; patch(B, S.byArms?.[run.arms], p);
    if (run.rampage) { patch(B, S.rampage?.patch, p); if (run.arms === 'historic') patch(B, S.rampage?.byArms?.historic?.patch, p); }
  }
  for (const v of run.variants) patch(B, byId(B.variants, v)?.patch);
  for (const [q, o] of picks) patch(B, byId(byId(B.choices, q)?.options, o)?.effect);
  m.set(key, B); return B;
}
/** 段間選的（補丁只套這些；戰鬥中選的是當場生效的動作） @param {ChainRun} run @param {Campaign} B @returns {Record<string, string>} */
function chainPicks(run, B) {
  /** @type {Record<string, string>} */ const o = {};
  for (const s of run.path) if (s.kind === 'choice') o[s.choice] = s.picked; else if (s.kind === 'transit' && s.picked) o[byId(B.transits, s.transit).options] = s.picked;
  return o;
}

/** 角色的單位記在哪個名字底下：`shareWith` 寫被共用的那一個 @param {any} S @param {string} g */
export const unitOf = (S, g) => S.roles?.[g]?.shareWith ?? g;
/** 這一段誰開：玩家、電腦、不出場。電腦開的和玩家開的一樣有單位、一樣記進結果 @param {any} S @param {string | null} me @param {ChainRun} run @param {Campaign} B @returns {Record<string, 'player' | 'ai' | 'absent'>} */
export function crew(S, me, run, B) {
  /** @type {Record<string, 'player' | 'ai' | 'absent'>} */ const out = {}, mine = me ? unitOf(S, me) : null;
  for (const r in S.roles) {
    const R = S.roles[r]; if (R.shareWith) continue;       // 同一個單位只算一次
    const has = (R.unit ?? '@arms') !== '@arms' || B.arms[run.arms]?.units?.[r];
    out[r] = r === mine ? 'player' : !has || R.ifNotChosen === 'absent' ? 'absent' : 'ai';
  }
  return out;
}

/**
 * 帶入：最後一步（還沒打）每個分隊、角色開場是什麼樣子，是從哪一步來的。
 * @param {ChainRun} run @param {Campaign} B0
 * @returns {{ init: Record<string, any>, from: Record<string, number>, world: Record<string, any>, vals: Record<string, any>, crew: Record<string, 'player' | 'ai' | 'absent'>, miss: string[] }}
 */
export function carryIn(run, B0) {
  const cur = run.path.at(-1); if (cur?.kind !== 'seg' || cur.result) throw Error('最後一步不是還沒打的段');
  const B = resolve(run, B0), S = byId(B.segments, cur.seg), prev = run.path.slice(0, -1), who = crew(S, cur.role, run, B);
  const miss = /** @type {string[]} */ ([]), init = /** @type {Record<string, any>} */ ({}), world = /** @type {Record<string, any>} */ ({}), vals = /** @type {Record<string, any>} */ ({});
  const from = /** @type {Record<string, number>} */ ({}), wfrom = /** @type {Record<string, number>} */ ({});
  for (const g of S.groups) init[g.id] = clone(g.initial ?? {});
  for (const r in who) if (who[r] !== 'absent') init[r] = clone(S.roles[r].initial ?? {});
  /** `from` 指的那一步：步驟代號＝那一步；段的代號＝最近走過那一段的那一次 @param {string} f */
  const src = f => prev.findLastIndex(s => s.kind === 'seg' && (s.step === f || s.seg === f));
  /** 分隊 → 找得到的來源 @type {Map<string, { i: number, us: UnitResult[], fields: string[] }[]>} */ const got = new Map();
  for (const c of S.carry ?? []) {
    const i = src(c.from), step = i < 0 ? null : /** @type {SegStep} */ (prev[i]), r = step?.result;
    if (c.group) {
      const g = unitOf(S, c.group); if (who[g] === 'absent') continue; if (!(g in init)) { miss.push(`${g}：這一段沒有這個分隊或角色`); continue; }
      if (!got.has(g)) got.set(g, []); if (!r || !step) continue;
      const there = unitOf(byId(B.segments, step.seg), c.group), us = r.units.filter(u => u.group === there);
      if (us.length) got.get(g)?.push({ i, us: who[g] ? us.slice(-1) : us, fields: c.fields }); // 角色換過機：最後那一架
    } else if (c.world) { for (const w of c.world) if (r && (wfrom[w] ?? -1) < i) { wfrom[w] = i; world[w] = /** @type {any} */ (r.worldState)[w]; } }
    else {
      const g = c.count.ammo ? unitOf(byId(B.segments, step?.seg ?? c.from) ?? S, c.count.ammo) : null, u = g ? r?.units.filter(x => x.group === g).at(-1) : null;
      if (r && (!g || u)) { if ((from['=' + c.as] ?? -1) < i) { from['=' + c.as] = i; vals[c.as] = c.count.when ? +judge(c.count.when, { ...run, path: prev }, B0) : g ? u?.ammo : r.units.filter(x => x.group === c.count.group && x.life === 'ok').length; } }
      else if (!(c.as in vals)) { if (S.ifSkipped?.[c.as] === undefined) miss.push(`${c.as}：來源沒走過，ifSkipped 也沒寫`); else vals[c.as] = S.ifSkipped[c.as]; }
    }
  }
  for (const [g, l] of got) {
    if (!l.length) { const d = S.ifSkipped?.[g]; if (!d) miss.push(`${g}：來源沒走過，ifSkipped 也沒寫`); else Object.assign(init[g], clone(d)); continue; }
    const top = l.reduce((a, b) => b.i >= a.i ? b : a);
    if (who[g] && top.us[0].life === 'gone') { if (who[g] === 'ai') { who[g] = 'absent'; delete init[g]; } else from[g + '.新的'] = top.i; continue; } // 玩家換新的一架，用這一段自己的開場狀態；電腦開的沒了就不出場
    for (const { i, us, fields } of l) for (const f of fields) if ((from[g + '.' + f] ?? -1) <= i) { from[g + '.' + f] = i; init[g][f] = us.map(u => f === 'alive' ? { life: u.life, rest: u.rest, left: u.left } : /** @type {any} */ (u)[f]); }
  }
  for (const g of S.groups) if (isObj(g.count) && !(g.count.by in vals)) miss.push(`${g.id}：數量要的 ${g.count.by} 沒有`);
  // 航程：比帶入來源晚的蓋過去
  prev.forEach((s, i) => { if (s.kind === 'transit') for (const u of /** @type {any} */ (s.out).units ?? []) if (init[u.group]) for (const f of ['fuel', 'zones']) if (f in u && (from[u.group + '.' + f] ?? from[u.group + '.新的'] ?? -1) < i) { from[u.group + '.' + f] = i; init[u.group][f] = [u[f]]; } });
  for (const k in wfrom) from['世界.' + k] = wfrom[k];
  return { init, from, world, vals, crew: who, miss };
}

/**
 * 換版：存著的整場紀錄和這一版內容對一次。更早走過的步不在了就當成沒走過；現在這一步、它的段或角色、整條鏈不在了，回到該場開頭。
 * 升格式（`schema`）不在這裡示範。
 * @param {ChainRun} saved @param {Campaign} B @returns {{ run: ChainRun | null, dropped: string[] }}
 */
export function fitRun(saved, B) {
  const ch = byId(B.chains, saved.chain), last = saved.path.at(-1), dropped = /** @type {string[]} */ ([]); if (!ch) return { run: null, dropped };
  const ids = ch.steps.map(stepId), S = last?.kind === 'seg' ? byId(B.segments, last.seg) : null;
  if (last && (!ids.includes(last.step) || (last.kind === 'seg' && (!S || (last.role && !S.roles[last.role]))))) return { run: null, dropped };
  const path = saved.path.filter(s => { const ok = ids.includes(s.step) && (s.kind !== 'seg' || byId(B.segments, s.seg)) && (s.kind !== 'choice' || byId(byId(B.choices, s.choice)?.options, s.picked)); if (!ok) dropped.push(s.step); return ok; });
  const variants = saved.variants.filter(v => byId(B.variants, v) || (dropped.push(v), false));
  return { run: { ...saved, path, variants }, dropped };
}

// ════════ 七、開場前就要擋下的壞路線（檢查工具照這個做） ════════

/** @param {Campaign} B @returns {string[]} 每一條一句；空的＝都走得完、都有人判 */
export function checkRoutes(B) {
  /** @type {Set<string>} */ const bad = new Set(); const segs = Object.fromEntries(B.segments.map((/** @type {any} */ s) => [s.id, s]));
  for (const ch of B.chains) {
    const ids = ch.steps.map(stepId), p = `chains.${ch.id}`, E = (/** @type {string} */ m) => bad.add(`${p}：${m}`);
    if (new Set(ids).size !== ids.length) { E('步驟代號重複'); continue; }
    let jump = false;
    ch.steps.forEach((/** @type {any} */ s, /** @type {number} */ i) => {
      const q = s.choices ?? (s.transit && byId(B.transits, s.transit)?.options);
      if (q && !byId(B.choices, q)) { E(`${ids[i]} 要的選擇 ${q} 不存在`); jump = true; }
      for (const o of q ? byId(B.choices, q)?.options ?? [] : []) for (const e of o.effect ?? []) if (e.goto && e.goto !== 'end') { const j = ids.indexOf(e.goto); if (j < 0) E(`${ids[i]} 的選項 ${o.id} 要跳到 ${e.goto}，這條鏈沒有這一步`); else if (j <= i) E(`${ids[i]} 的選項 ${o.id} 往回跳到 ${e.goto}，會繞圈`); if (j <= i) jump = true; }
      if (s.seg && !segs[s.seg]) { E(`沒有段 ${s.seg}`); jump = true; }
    });
    if (jump) continue;
    const combos = [...ch.arms.map((/** @type {string} */ a) => [a, 0]), ...(ch.rampageArms ?? ch.arms).map((/** @type {string} */ a) => [a, 2])];
    ch.steps.forEach((/** @type {any} */ s, /** @type {number} */ i) => {
      if (!s.seg) return; const S = segs[s.seg], before = ch.steps.slice(0, i).filter((/** @type {any} */ x) => x.seg), later = moreSegs(ch, ids[i]);
      if (!s.roles?.length) E(`${ids[i]} 沒有角色可以選`);
      for (const r of s.roles ?? []) for (const [a] of combos) if (!S.roles[r]) E(`${ids[i]} 沒有角色 ${r}`); else if ((S.roles[r].unit ?? '@arms') === '@arms' && !B.arms[a]?.units?.[r]) E(`${ids[i]} 的角色 ${r} 在 ${a} 沒有機種`);
      for (const [arms, rampage] of combos) for (const r of s.roles ?? []) if (S.roles[r]) {
        const own = segGoal(S, r, /** @type {any} */ ({ arms, rampage }));
        if (!own?.win && !S.endWhen && (later || !pickGoal(ch.goal, /** @type {any} */ ({ arms, rampage }))?.win)) E(`${ids[i]}（${r}、${arms}）沒有自己的 goal，也沒有 endWhen，這一段打不完`);
      }
      // 帶入接不到：來源在這條鏈裡，可是排在後面
      for (const c of S.carry ?? []) { const j = ids.findIndex((/** @type {string} */ id, /** @type {number} */ k) => id === c.from || ch.steps[k].seg === c.from); if (!B.chains.some((/** @type {any} */ x) => { const k = x.steps.findIndex((/** @type {any} */ y) => y.seg === s.seg), l = x.steps.findIndex((/** @type {any} */ y) => stepId(y) === c.from || y.seg === c.from); return l >= 0 && l < x.steps.findLastIndex((/** @type {any} */ y) => y.seg === s.seg) && k >= 0; })) E(`${ids[i]} 要從 ${c.from} 帶 ${c.group ?? c.as ?? '世界'}，可是${j < 0 ? '沒有這一段' : '它排在後面'}`); }
    });
    // 每一條路線：至少打一段；最後打的那一段有人判輸贏；要看的段走得到
    for (const [arms, rampage] of combos) {
      const g = pickGoal(ch.goal, /** @type {any} */ ({ arms, rampage }));
      if (g) for (const c of [g.win, g.lose, ...(g.stars ?? [])]) for (const x of leaves(c)) { const w = argsOf(x).segment; if (w && !ch.steps.some((/** @type {any} */ s) => s.seg === w)) E(`goal 要看 ${w} 那一段，這條鏈沒有它`); }
      /** 前面走過的段也有同名的隊伍：要嘛帶過來，要嘛明寫從新的開始，不准悄悄變回全新 @param {any} s @param {string[]} trail */
      const renew = (s, trail) => {
        const S = segs[s.seg], kept = new Set([...(S.carry ?? []).map((/** @type {any} */ c) => c.group && unitOf(S, c.group)), ...(S.fresh ?? [])]);
        const names = (/** @type {any} */ X) => [...X.groups.map((/** @type {any} */ g) => g.id), ...Object.keys(X.roles).filter(r => !X.roles[r].shareWith)];
        for (const id of trail) { const b = segs[ch.steps[ids.indexOf(id)]?.seg]; const l = b ? names(S).filter(n => !kept.has(n) && names(b).includes(n)) : []; if (l.length) E(`${stepId(s)} 的 ${l.join('、')} 在 ${id} 就有了：寫 carry 帶過來，或寫進 fresh 表示故意從新的開始`); }
      };
      /** 條件不知道答案的兩種都走 @param {number} i @param {any} last @param {Record<string, string>} chose @param {string[]} trail */
      const go = (i, last, chose, trail) => {
        for (; i < ids.length; i++) {
          const s = ch.steps[i], w = maybe(s.when, chose); if (w === false) continue;
          if (w === null) go(i + 1, last, chose, trail);
          if (s.seg) { renew(s, trail); last = s; trail = [...trail, ids[i]]; continue; }
          const q = s.choices ?? byId(B.transits, s.transit)?.options; if (!q) continue;
          for (const o of byId(B.choices, q).options) if (maybe(o.showIf, chose) !== false) { const t = o.effect?.find((/** @type {any} */ e) => e.goto)?.goto; go(t === 'end' ? ids.length : t ? ids.indexOf(t) : i + 1, last, { ...chose, [q]: o.id }, [...trail, `${ids[i]}=${o.id}`]); }
          return;
        }
        if (!last) E(`路線 ${trail.join(' → ') || '（空的）'} 一段都沒打就結束`);
        else if (!g?.win) for (const r of last.roles ?? []) if (!segGoal(segs[last.seg], r, /** @type {any} */ ({ arms, rampage }))?.win) E(`路線 ${trail.join(' → ')} 停在 ${stepId(last)}，鏈和這一段（${r}）都沒有 goal，沒有人判輸贏`);
      };
      go(0, null, {}, []);
    }
  }
  return [...bad];
}
/** 只知道選過什麼時，條件成不成立；不知道是 null @param {any} c @param {Record<string, string>} chose @returns {boolean | null} */
function maybe(c, chose) {
  if (!c) return true;
  if (c.not) { const v = maybe(c.not, chose); return v === null ? null : !v; }
  if (c.all) { const v = c.all.map((/** @type {any} */ x) => maybe(x, chose)); return v.includes(false) ? false : v.includes(null) ? null : true; }
  if (c.any) { const v = c.any.map((/** @type {any} */ x) => maybe(x, chose)); return v.includes(true) ? true : v.includes(null) ? null : false; }
  if (c.chose) return chose[c.chose.choice] === c.chose.option;
  return null;
}
