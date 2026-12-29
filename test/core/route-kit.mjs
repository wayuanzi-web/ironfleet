// 測試用：好幾段的測試共用的。上半把真的核心（`engine/core/chain.js`、`tally.js`、`end.js`）接上戰役檔的樣本；下半是 `engine/schema/`（1-2）的工作的替身：
// 誰開哪一架、帶入（每一格記得是哪一步來的，核對用）、換版、開工前擋下壞路線。1-2 做好以後下半改用它的、刪掉。
import { leaves, settleOne, reached, lostAs as lost, onward } from '../../engine/core/end.js';
import { makeRoute, countsOf, stepId } from '../../engine/core/chain.js';
import * as T from '../../engine/core/tally.js';
import { resolve, goalOf, picks } from './goal-of.mjs';
export { stepId, redo } from '../../engine/core/chain.js';
export { condKey, pile, enough, LAST, EVERY, BY_GROUP } from '../../engine/core/tally.js';
/** 打包好的戰役檔與它用到的資料：`file`＝戰役檔原文，`swap`＝把 `@接點` 這些換成內容，`kinds`＝條件表 @typedef {{ file: any, swap: (name: string) => any, kinds: any }} Pack */

const clone = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const byId = (l, id) => l?.find(x => x.id === id);
const nameOf = c => Object.keys(c)[0], argsOf = c => { const a = c[nameOf(c)]; return isObj(a) ? a : {}; };
const partsOf = c => c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);
export const chainOf = (run, B) => byId(B.chains, run.chain);

// ════════ 接上真的核心 ════════
const routes = new WeakMap();
/** 這一包的路線 @param {Pack} P */
export function routeOf(P) { let r = routes.get(P); if (!r) routes.set(P, r = makeRoute({ resolve, goalOf: (run, B) => goalOf(run, B, n => P.swap(n), P.kinds), swap: n => P.swap(n), kinds: P.kinds })); return r; }
export const nextStep = (run, P) => routeOf(P).nextStep(run, P.file), judge = (when, run, P) => routeOf(P).judge(when, run, P.file), settleChain = (run, P) => routeOf(P).settleChain(run, P.file);
export const chainState = (run, P) => routeOf(P).chainState(run, P.file), outlook = (run, P) => routeOf(P).outlook(run, P.file), watchList = (run, P) => routeOf(P).watchList(run, P.file);
export const resolved = (run, P) => routeOf(P).resolved(run, P.file), wholeGoal = (run, P) => routeOf(P).wholeGoal(run, P.file), known = (run, P) => routeOf(P).known(run, P.file);
export const cells = (c, run, P) => T.cells(c, known(run, P).groups), tallyOf = (c, segs, run, P) => T.total(c, segs, known(run, P));
/** 同一份紀錄問好幾次（戰場每一步都問）只算一次；紀錄是不改的，改了就是新的一份 */
const memo = new WeakMap(), kept = (P, run, tag, make) => { let m = memo.get(P); if (!m) memo.set(P, m = new WeakMap()); let r = m.get(run); if (!r) m.set(run, r = {}); return r[tag] ??= make(); };
export const taskOf = (run, P) => kept(P, run, 'task', () => routeOf(P).taskOf(run, P.file));
/** 戰鬥中看一個條件：整條鏈的任務看前面各段加現在這一段，段自己的只看現在這一段。真的戰鬥在 `battle.js`，用的是同一支 `ask`；`live`＝現在這一段數到多少 */
export function seenNow(run, P, live) { const cur = run.path.at(-1), now = { seg: cur.seg, tally: live }, g = taskOf(run, P), segs = g.whole || g.mid ? [...kept(P, run, 'counts', () => countsOf(run)), now] : [now], K = kept(P, run, 'known', () => { const k = known(run, P), m = new Map(); return { ...k, cells: c => { let l = m.get(c); if (!l) m.set(c, l = T.cells(c, k.groups)); return l; } }; }); return c => T.ask(c, segs, K); }
/** 玩家沒了，這一段怎麼收 */
export const lostAs = (loss, left, run, P) => lost(loss, left, taskOf(run, P).ahead);
/** 一段收場那一刻寫進結果的：真的戰鬥在 `result.js`，用的是同樣三支 */
export function endSegment(st, tally, run, P, since) {
  const g = taskOf(run, P), r = settleOne(g, st.ended, seenNow(run, P, tally), { wonAt: st.wonAt, cap: st.cap, can: st.can, due: reached(st), since });
  return { outcome: r.outcome, ended: st.ended, chain: onward(g, st.ended, r.outcome), because: { text: r.text || `result.${r.outcome}.${st.ended}`, args: {} }, stars: r.stars, partialStars: r.partialStars, starCap: st.cap, tally };
}
/** 整條鏈有沒有一套任務 */
const chainGoal = (run, B) => { const g = chainOf(run, B).goal; return !!(g && (g[run.rampage ? 'rampage' : run.arms] || g.common?.win)); };
const groupsOf = (c, run, P) => [argsOf(c).group].flat().flatMap(g => known(run, P).groups(g, argsOf(c).segment));
/** 這個角色在這一段有沒有自己的任務 @param {any} S @param {string | null} role @param {ChainRun} run @returns {boolean} */
export function ownGoal(S, role, run) {
  const R = role ? S.roles[role] : null; if (!R) return false;
  if (typeof R.goal === 'string') return ownGoal(S, R.goal.slice(1), run);
  if (!R.goal) return !!R.shareWith && ownGoal(S, R.shareWith, run);
  return !!(R.goal[run.rampage ? 'rampage' : run.arms] || R.goal.common?.win);
}
/** 整條鏈的任務，換好的那一份。戰鬥中、段間、結算都是這一份 @param {ChainRun} run @param {Pack} P @returns {any} */
/** 這一段有沒有這一隊：角色、分隊、無雙分批進場的 @param {any} S @param {string} g @returns {boolean} */
const inSeg = (S, g) => !!S.roles[g] || !!byId(S.groups, g) || [S.rampage?.scale, S.rampage?.byArms?.historic?.scale].flat().some((/** @type {any} */ x) => x && (x.id ?? x.group) === g);

// ════════ 五、組開戰設定：誰開、帶入什麼（0-5d 定案，沒改） ════════

/** 角色的單位記在哪個名字底下：`shareWith` 寫被共用的那一個 @param {any} S @param {string} g */
export const unitOf = (S, g) => S.roles?.[g]?.shareWith ?? g;
/** 這一段誰開：玩家、電腦、不出場。電腦開的和玩家開的一樣有單位、一樣記進結果 @param {any} S @param {string | null} me @param {ChainRun} run @param {any} B 套好補丁的 @returns {Record<string, 'player' | 'ai' | 'absent'>} */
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
 * @param {ChainRun} run @param {Pack} P
 * @returns {{ init: Record<string, any>, from: Record<string, number>, world: Record<string, any>, vals: Record<string, any>, crew: Record<string, 'player' | 'ai' | 'absent'>, miss: string[] }}
 */
export function carryIn(run, P) {
  const cur = run.path.at(-1); if (cur?.kind !== 'seg' || cur.result) throw Error('最後一步不是還沒打的段');
  const B = resolved(run, P), S = byId(B.segments, cur.seg), prev = run.path.slice(0, -1), who = crew(S, cur.role, run, B);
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
      if (r && (!g || u)) { if ((from['=' + c.as] ?? -1) < i) { from['=' + c.as] = i; vals[c.as] = c.count.when ? +judge(c.count.when, { ...run, path: prev }, P) : g ? u?.ammo : r.units.filter(x => x.group === c.count.group && x.life === 'ok').length; } }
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
 * @param {ChainRun} saved @param {any} B 這一版的戰役檔 @returns {{ run: ChainRun | null, dropped: string[] }}
 */
export function fitRun(saved, B) {
  const ch = byId(B.chains, saved.chain), last = saved.path.at(-1), dropped = /** @type {string[]} */ ([]); if (!ch) return { run: null, dropped };
  const ids = ch.steps.map(stepId), S = last?.kind === 'seg' ? byId(B.segments, last.seg) : null;
  if (last && (!ids.includes(last.step) || (last.kind === 'seg' && (!S || (last.role && !S.roles[last.role]))))) return { run: null, dropped };
  const path = saved.path.filter(s => { const ok = ids.includes(s.step) && (s.kind !== 'seg' || byId(B.segments, s.seg)) && (s.kind !== 'choice' || byId(byId(B.choices, s.choice)?.options, s.picked)); if (!ok) dropped.push(s.step); return ok; });
  const variants = saved.variants.filter(v => byId(B.variants, v) || (dropped.push(v), false));
  return { run: { ...saved, path, variants }, dropped };
}

// ════════ 六、開場前就要擋下的壞路線（檢查工具照這個做） ════════

/** 一條鏈用得到的兵器與無雙 @param {any} ch @returns {[string, 0 | 2 | 3][]} */
export const combosOf = ch => [...ch.arms.map((/** @type {string} */ a) => [a, 0]), ...(ch.rampageArms ?? ch.arms).flatMap((/** @type {string} */ a) => [[a, 2], [a, 3]])];
/** 開頭的整場紀錄 @param {any} B @param {any} ch @param {string} arms @param {number} rampage @param {object} [more] @returns {ChainRun} */
export const fresh = (B, ch, arms, rampage, more = {}) => /** @type {any} */ ({ schema: 1, campaign: B.id, scene: ch.scene, chain: ch.id, arms, rampage, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [], ...more });

/** @param {Pack} P @returns {string[]} 每一條一句；空的＝都走得完、都有人判 */
export function checkRoutes(P) {
  const B = P.file, segs = Object.fromEntries(B.segments.map((/** @type {any} */ s) => [s.id, s])); /** @type {Set<string>} */ const bad = new Set();
  for (const ch of B.chains) {
    const ids = ch.steps.map(stepId), E = (/** @type {string} */ m) => bad.add(`chains.${ch.id}：${m}`), segSteps = ch.steps.filter((/** @type {any} */ s) => s.seg), many = segSteps.length > 1 || !ch.steps.at(-1).seg;
    if (new Set(ids).size !== ids.length) { E('步驟代號重複'); continue; }
    let stop = false; const firstSeg = ch.steps.findIndex((/** @type {any} */ s) => s.seg);
    ch.steps.forEach((/** @type {any} */ s, /** @type {number} */ i) => {
      const q = s.choices ?? (s.transit && byId(B.transits, s.transit)?.options);
      if (q && !byId(B.choices, q)) { E(`${ids[i]} 要的選擇 ${q} 不存在`); stop = true; }
      for (const o of q ? byId(B.choices, q)?.options ?? [] : []) for (const e of o.effect ?? []) {
        if (e.goto && e.goto !== 'end') { const j = ids.indexOf(e.goto); if (j < 0) E(`${ids[i]} 的選項 ${o.id} 要跳到 ${e.goto}，這條鏈沒有這一步`); else if (j <= i) E(`${ids[i]} 的選項 ${o.id} 往回跳到 ${e.goto}，會繞圈`); if (j <= i) stop = true; }
        if (i > firstSeg && hitsGoal(e, ch.id)) E(`${ids[i]} 的選項 ${o.id} 改了任務，可是前面已經打過一段：任務只能在第一段以前改`);
      }
      if (s.seg && !segs[s.seg]) { E(`沒有段 ${s.seg}`); stop = true; }
      if (s.seg && !s.roles?.length) { E(`${ids[i]} 沒有角色可以選`); stop = true; }
      for (const r of s.seg && segs[s.seg] ? s.roles ?? [] : []) if (!segs[s.seg].roles[r]) { E(`${ids[i]} 沒有角色 ${r}`); stop = true; }
    });
    for (const s of segSteps) for (const ev of segs[s.seg]?.events ?? []) for (const q of [ev.do].flat().map((/** @type {any} */ d) => d?.choice).filter(Boolean)) for (const o of byId(B.choices, q)?.options ?? []) if ((o.effect ?? []).some((/** @type {any} */ e) => hitsGoal(e, ch.id))) E(`${s.seg} 戰鬥中的選項 ${o.id} 改了任務：任務只能在第一段以前改`);
    if (stop) continue;
    // 帶入接不到：來源在這條鏈裡，可是排在後面
    ch.steps.forEach((/** @type {any} */ s, /** @type {number} */ i) => { for (const c of s.seg ? segs[s.seg].carry ?? [] : []) {
      const at = (/** @type {any} */ x) => x.steps.findIndex((/** @type {any} */ y) => stepId(y) === c.from || y.seg === c.from), to = (/** @type {any} */ x) => x.steps.findLastIndex((/** @type {any} */ y) => y.seg === s.seg);
      if (!B.chains.some((/** @type {any} */ x) => at(x) >= 0 && at(x) < to(x))) E(`${ids[i]} 要從 ${c.from} 帶 ${c.group ?? c.as ?? '世界'}，可是${at(ch) < 0 ? '沒有這一段' : '它排在後面'}`);
    } });
    for (const [arms, rampage] of combosOf(ch)) {
      const run0 = fresh(B, ch, arms, rampage), D = resolved(run0, P), whole = chainGoal(run0, D), g = whole ? wholeGoal(run0, P) : null, name = `${arms}${rampage ? ' ×' + rampage : ''}`;
      // 合稱只在自己那一段有效：整條路線問的條件（任務、星、題目、步驟的 when、選項的 showIf、帶入的 count.when）用了兩段指不同隊的名字，要寫 segment。08 搬的時候連這一段一起搬，`meanings` 是核心 `makeRoute` 給的
      /** @type {[string, any][]} */ const across = [...(g ? /** @type {[string, any][]} */ ([['win', g.win], ['lose', g.lose], ['hopeless', g.hopeless], ...g.stars.map((/** @type {any} */ c, /** @type {number} */ i) => ['stars.' + i, c]), ...(g.partial ?? []).map((/** @type {any} */ p, /** @type {number} */ i) => ['partial.' + i, p.when])]) : []),
        ...(chainOf(run0, D).goal?.[arms]?.orders ?? []).map((/** @type {any} */ o) => ['orders.' + o.id, o.when]), ...(D.badges ?? []).filter((/** @type {any} */ b) => (!b.scene || b.scene === ch.scene) && (!b.arms || b.arms.includes(arms))).map((/** @type {any} */ b) => ['badges.' + b.id, b.when]),
        ...ch.steps.flatMap((/** @type {any} */ s) => { const q = s.choices ?? (s.transit && byId(D.transits, s.transit)?.options); return [[stepId(s) + '.when', s.when], ...(q ? byId(D.choices, q).options.map((/** @type {any} */ o) => [`${q}.${o.id}.showIf`, o.showIf]) : []), ...(s.seg ? (byId(D.segments, s.seg).carry ?? []).map((/** @type {any} */ c) => [`${s.seg}.carry.${c.as ?? c.group ?? 'world'}`, c.count?.when]) : [])]; })];
      let torn = false; for (const [where, c] of across) for (const x of leaves(c)) for (const n of T.calls(x)) {
        const l = routeOf(P).meanings(n, run0, B), w = argsOf(x).segment; if (!w && l.length > 1) { torn = true; E(`${where} 用的 ${n} 在兩段是不同的隊：${l.map(q => `${q.segs.join('、')} 是 ${q.groups.join('、')}`).join('；')}。寫 segment 說是哪一段，或換個名字；每一段都要的，拆成 all，一段寫一條`); }
        if (w && l.some(q => q.groups.join() !== n) && !l.some(q => q.segs.includes(w))) E(`${where} 要看 ${w} 那一段的 ${n}，可是只有 ${l.flatMap(q => q.segs).join('、')} 有它`);
      }
      if (torn) continue;
      ch.steps.forEach((/** @type {any} */ s, /** @type {number} */ i) => { if (!s.seg) return; const S = byId(D.segments, s.seg);
        for (const r of s.roles) {
          if ((S.roles[r].unit ?? '@arms') === '@arms' && !B.arms[arms]?.units?.[r]) E(`${ids[i]} 的角色 ${r} 在 ${arms} 沒有機種`);
          // 打不完：好幾段的鏈，每一段都要有自己的收場。例外只有「整條鏈沒有任務、這個角色在這一段有」，照單段規則收
          if (many && !S.endWhen && (whole || !ownGoal(S, r, run0))) E(`${ids[i]}（${r}、${name}）沒有 endWhen，這一段打不完`);
          if (many && !whole && !S.endWhen && ownGoal(S, r, run0) && !(S.events ?? []).some((/** @type {any} */ e) => [e.do].flat().some((/** @type {any} */ d) => d?.end))) { const t = taskOf({ ...run0, path: [/** @type {any} */ ({ kind: 'seg', step: ids[i], seg: s.seg, role: r, restarts: 0, result: null })] }, P); if (t.hold) E(`${ids[i]}（${r}、${name}）的任務要守到收場，卻沒寫什麼時候收`); }
          for (const [k, G] of Object.entries(S.roles[r].goal ?? {})) if (G && typeof G === 'object' && 'hopeless' in G) E(`${ids[i]} 的 ${r} 把 hopeless 寫在段的任務（${k}）：只有整條鏈的任務用得到`);
          if (many && S.endWhen && !timed(S.endWhen)) E(`${ids[i]} 的 endWhen 沒有時間保底`);
          if (leaves(S.endWhen).some(x => 'win' in x)) { const t = taskOf({ ...run0, path: [/** @type {any} */ ({ kind: 'seg', step: ids[i], seg: s.seg, role: r, restarts: 0, result: null })] }, P); if (t.mid || t.hold) E(`${ids[i]}（${r}、${name}）的 endWhen 寫了 win，可是${t.mid ? '這是中間段，沒有輸贏' : '這一段的任務要守到收場才會贏'}，永遠不會成立`); }
          if (!many && [S.roles[r].onPlayerLost].flat().some((/** @type {any} */ x) => x?.when === 'next-seg')) E(`${ids[i]} 的 ${r} 寫了 next-seg，可是只有這一段`);
        } });
      // 任務要看的段：這條鏈要有，而且不能同時寫「這一段」和「每一段」
      /** @type {[string, any][]} */ const asks = [...(g ? /** @type {[string, any][]} */ ([['win', g.win], ['lose', g.lose], ['hopeless', g.hopeless], ...g.stars.map((/** @type {any} */ c, /** @type {number} */ i) => ['stars.' + i, c]), ...(g.partial ?? []).map((/** @type {any} */ p, /** @type {number} */ i) => ['partial.' + i, p.when]), ...(rampage ? [] : (chainOf(run0, D).goal[arms]?.orders ?? []).map((/** @type {any} */ o) => ['orders.' + o.id, o.when]))]) : []), ...ch.steps.map((/** @type {any} */ s) => [stepId(s) + '.when', s.when])];
      for (const [where, c] of asks) for (const x of leaves(c)) { const w = argsOf(x).segment; const none = !w && argsOf(x).group ? groupsOf(x, run0, P).filter(q => q !== 'player' && !segSteps.some((/** @type {any} */ s) => { return inSeg(byId(D.segments, s.seg), q); })) : []; if (none.length) E(`${where} 問的隊 ${none.join('、')}，這條鏈每一段都沒有`); if (w && !ch.steps.some((/** @type {any} */ s) => s.seg === w)) E(`${where} 要看 ${w} 那一段，這條鏈沒有它`); if (w && argsOf(x).eachSegment) E(`${where} 同時寫了 segment 和 eachSegment`); }
      if (whole) for (const s of segSteps) for (const r of s.roles) if (ownGoal(byId(D.segments, s.seg), r, run0) && !B.chains.some((/** @type {any} */ c) => c !== ch && c.steps.some((/** @type {any} */ x) => x.seg === s.seg))) E(`${stepId(s)} 的 ${r} 有自己的 goal，可是整條鏈有一套任務，它永遠不會用到`);
      /** 前面走過的段也有同名的隊伍：要嘛帶過來，要嘛明寫從新的開始，不准悄悄變回全新 @param {any} s @param {string[]} trail */
      const renew = (s, trail) => {
        const S = segs[s.seg], kept = new Set([...(S.carry ?? []).map((/** @type {any} */ c) => c.group && unitOf(S, c.group)), ...(S.fresh ?? [])]), names = (/** @type {any} */ X) => [...X.groups.map((/** @type {any} */ x) => x.id), ...Object.keys(X.roles).filter(r => !X.roles[r].shareWith)];
        for (const id of trail) { const b = segs[ch.steps[ids.indexOf(id)]?.seg]; const l = b ? names(S).filter(n => !kept.has(n) && names(b).includes(n)) : []; if (l.length) E(`${stepId(s)} 的 ${l.join('、')} 在 ${id} 就有了：寫 carry 帶過來，或寫進 fresh 表示故意從新的開始`); }
      };
      /** 每一條路線；條件不知道答案的兩種都走 @param {number} i @param {any} last @param {Record<string, string>} chose @param {string[]} trail */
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
        else if (!whole) for (const r of last.roles) if (!ownGoal(byId(D.segments, last.seg), r, run0)) E(`路線 ${trail.join(' → ')} 停在 ${stepId(last)}，鏈和這一段（${r}）都沒有 goal，沒有人判輸贏`);
      };
      go(0, null, {}, []);
    }
  }
  return [...bad];
}
/** 這個補丁會不會動到這條鏈的任務：改任務裡的一格，或把包著它的整塊換掉 @param {any} e @param {string} id */
const hitsGoal = (e, id) => { const p = e.set ?? e.add ?? e.remove, g = `chains.${id}.goal`; return typeof p === 'string' && (p === g || p.startsWith(g + '.') || g.startsWith(p + '.')); };
/** 收場有沒有時間保底：最外層是 `{"t": 秒}`，或放進 `any`。從某件事起算的不算 @param {any} c @returns {boolean} */
const timed = c => 't' in c ? typeof c.t === 'number' || !c.t.after : Array.isArray(c.any) && c.any.some(timed);
/** 只知道選過什麼時，條件成不成立；不知道是 null @param {any} c @param {Record<string, string>} chose @returns {boolean | null} */
function maybe(c, chose) {
  if (!c) return true;
  if (c.not) { const v = maybe(c.not, chose); return v === null ? null : !v; }
  if (c.all) { const v = c.all.map((/** @type {any} */ x) => maybe(x, chose)); return v.includes(false) ? false : v.includes(null) ? null : true; }
  if (c.any) { const v = c.any.map((/** @type {any} */ x) => maybe(x, chose)); return v.includes(true) ? true : v.includes(null) ? null : false; }
  if (c.chose) return chose[c.chose.choice] === c.chose.option;
  return null;
}
