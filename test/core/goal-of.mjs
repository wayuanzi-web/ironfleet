// 測試用：把戰役檔換成核心看的任務（`goal`、`rampage`）。這是 `engine/schema/`（1-2）的工作；它做好以前，核心的測試和 docs/plans/07-chain/ 先用這一份，做好以後改用它的、刪掉這個檔。
/** @typedef {import('../../engine/public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../../engine/public.d.ts').RampageSetup} RampageSetup */
/** @typedef {import('../../engine/core/end.js').Goal} Goal */
/** @typedef {import('../../engine/core/end.js').Kinds} Kinds */
/** @typedef {any} Campaign */
import { leaves, guarded } from '../../engine/core/end.js';

const clone = (/** @type {any} */ x) => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const isObj = (/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v);
const byId = (/** @type {any[]} */ l, /** @type {string} */ id) => l?.find(x => x.id === id);
export const STEP_SEC = 1 / 60;

/** @param {any} root @param {any[]} list @param {string} [pre] */
function patch(root, list, pre = '') {
  const at = (/** @type {any} */ o, /** @type {string} */ k) => Array.isArray(o) ? byId(o, k) ?? o[/** @type {any} */ (k)] : o?.[k];
  for (const p of list ?? []) {
    if (!p.set && !p.add && !p.remove) continue;           // 選項的 effect 裡還有別的動作
    const ks = (pre + (p.set ?? p.add ?? p.remove)).split('.'), last = /** @type {string} */ (ks.pop()); let o = root;
    for (const k of ks) { const n = at(o, k); if (n === undefined) throw Error(`補丁走不到 ${pre}${p.set ?? p.add ?? p.remove}`); o = n; }
    const i = Array.isArray(o) ? o.findIndex(x => x?.id === last) : -1;
    if (p.set) o[i < 0 ? last : i] = clone(p.to); else if (p.add) (o[last] ??= []).push(clone(p.item)); else if (i >= 0) o.splice(i, 1); else if (Array.isArray(o)) o.splice(+last, 1); else delete o[last];
  }
}
/** 選過的，照先後：出擊前、段間選的，和航程途中問的那一題 @param {ChainRun} run @param {Campaign} B @returns {[string, string][]} */
export const picks = (run, B) => run.path.flatMap(s => /** @type {[string, string][]} */ (s.kind === 'choice' ? [[s.choice, s.picked]] : s.kind === 'transit' && s.picked ? [[byId(B.transits, s.transit).options, s.picked]] : []));
/** 套好每一層的戰役檔。順序照手冊4 §3.5：兵器 → 無雙 → 史實無雙 → 變化 → 出擊前選的 → 題目 → 難度 → 挑戰卡 @param {ChainRun} run @param {Campaign} B0 @returns {Campaign} */
export function resolve(run, B0) {
  const B = clone(B0), segs = new Set(byId(B.chains, run.chain).steps.map((/** @type {any} */ s) => s.seg));
  for (const S of B.segments) if (segs.has(S.id)) {
    const p = `segments.${S.id}.`; patch(B, S.byArms?.[run.arms], p);
    if (run.rampage) { patch(B, S.rampage?.patch, p); if (run.arms === 'historic') patch(B, S.rampage?.byArms?.historic?.patch, p); }
  }
  for (const v of run.variants) patch(B, byId(B.variants, v)?.patch);
  for (const [q, o] of picks(run, B0)) patch(B, byId(byId(B.choices, q).options, o)?.effect);
  if (run.pickedOrder) for (const S of B.segments) if (segs.has(S.id)) for (const G of [byId(B.chains, run.chain).goal, ...Object.values(S.roles).map((/** @type {any} */ R) => R.goal)]) patch(B, byId(G?.[run.arms]?.orders, run.pickedOrder)?.patch, `segments.${S.id}.`);
  patch(B, B.byDifficulty?.[run.difficulty]?.patch);
  for (const c of run.challenges) patch(B, byId(B.challenges, c)?.patch);
  return B;
}

/** 時間乘數與場長上限。整條鏈一套星的讀鏈最後一段的，其他讀這一段的；段沒寫讀整場的，都沒寫用預設 @param {ChainRun} run @param {Campaign} B @param {any} S 這一段 */
export function times(run, B, S) {
  const ch = byId(B.chains, run.chain), from = ch.goal ? byId(B.segments, ch.steps.findLast((/** @type {any} */ s) => s.seg).seg) : S;
  const all = B.rampage, own = from.rampage ?? {}, hist = run.arms === 'historic', h = hist ? own.byArms?.historic ?? {} : {}, H = hist ? all.byArms?.historic ?? {} : {};
  const land = ch.steps.some((/** @type {any} */ s) => s.seg && byId(B.segments, s.seg).play === 'landing'), limit = own.failAfterSec ?? all.failAfterSec ?? (land ? 720 : 600);
  return {
    scale: (hist ? h.timeScale ?? H.timeScale ?? 1.5 : 1) * (run.rampage === 3 ? h.x3TimeScale ?? own.x3TimeScale ?? H.x3TimeScale ?? all.x3TimeScale ?? 1.5 : 1),
    cap: own.timeCapSec ?? all.timeCapSec ?? (land ? 660 : 540),
    failAfter: isObj(limit) ? limit['x' + run.rampage] : limit,
  };
}

/**
 * 這一段的任務，換好的那一份（`BattleSetup.goal`）。鏈有自己的 `goal` 就用鏈的，沒有用這個角色的。
 * @param {ChainRun} run @param {Campaign} B0 @param {(name: string) => any} swap 把 `@接點`、`@passRule` 這些換成內容 @param {Kinds} kinds @returns {Goal}
 */
export function goalOf(run, B0, swap, kinds) {
  const B = resolve(run, B0), cur = /** @type {any} */ (run.path.at(-1)), S = byId(B.segments, cur.seg), key = run.rampage ? 'rampage' : run.arms;
  /** 角色的 goal；`shareWith` 與 `"@角色"` 找到真的那一份 @param {any} s @param {string} r @returns {any} */
  const ofRole = (s, r) => { const R = s.roles[r]; return typeof R.goal === 'string' ? ofRole(s, R.goal.slice(1)) : R.goal ?? (R.shareWith ? ofRole(s, R.shareWith) : null); };
  const G = byId(B.chains, run.chain).goal ?? ofRole(S, cur.role); let g = G?.[key], common = G?.common;
  if (typeof g === 'string') { const o = ofRole(byId(B.segments, g.slice(1)), cur.role); g = o?.[key]; common = o?.common; }  // "@段"：用那一段的同一格
  let out = clone({ ...common, ...g }); if (!out.win || !out.stars) throw Error('沒有任務');
  // 題目：`{"sink-class": {"class": "@order"}}` 整條換掉，不是只換字
  const order = run.pickedOrder ? byId(out.orders, run.pickedOrder) : null; if (run.pickedOrder && !order) throw Error('沒有這一題 ' + run.pickedOrder);
  delete out.orders; out = orderIn(out, order);
  if (run.rampage) { const t = times(run, B, S); for (const s of out.stars) if (s.win?.within) s.win.within = Math.min(t.cap, s.win.within * t.scale); }
  // 輸的條件沒寫數量的，讀贏的那一套 `protect`；連殺沒寫時限的，讀整場的
  const guard = leaves(out.win).find(c => c.protect)?.protect;
  for (const c of [out.win, out.lose, ...out.stars, ...(out.partial ?? []).map((/** @type {any} */ p) => p.when)].flatMap(c => leaves(c))) {
    if (c['protect-failed'] && c['protect-failed'].atLeast === undefined && guard) c['protect-failed'].atLeast = guard.atLeast;
    if (c.streak && c.streak.windowSec === undefined) c.streak.windowSec = B.rampage.comboSec ?? 10;
  }
  /** @param {any} v @returns {any} */
  const names = v => typeof v === 'string' && v[0] === '@' ? swap(v) : Array.isArray(v) ? v.map(names) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, names(x)])) : v;
  const done = names(out); for (const p of done.partial ?? []) p.hold = guarded(p.when, kinds);
  return { ...done, hold: guarded(done.win, kinds) };
}

/**
 * 把 `"@order"` 那一條換成這次的題目。只有沉法 → 看沉法；只有 `when` → 看 `when`；兩個都有 → 兩個都要；沒選題目 → 永遠不成立（最多兩顆星）。
 * 沉的是誰：題目寫了 `target` 用它的，沒寫用星星那一條自己的 `group`。
 * @param {any} v @param {any} order @returns {any}
 */
export function orderIn(v, order) {
  if (Array.isArray(v)) return v.map(x => orderIn(x, order));
  if (!isObj(v)) return v;
  const c = v['sink-class'];
  if (c?.class !== '@order') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, orderIn(x, order)]));
  if (!order) return { any: [] };
  const sink = order.class && { 'sink-class': { ...c, group: order.target ?? c.group, class: order.class } }, when = order.when && clone(order.when);
  return sink && when ? { all: [sink, when] } : sink ?? when;
}

/**
 * 整場無雙換好的設定（`BattleSetup.rampage`）；沒開是 null。
 * @param {ChainRun} run @param {Campaign} B0 @param {{ id: string, gun: boolean }[]} carried 玩家這一架帶的每一種消耗品；`gun`＝機砲、機槍 @returns {RampageSetup | null}
 */
export function rampageOf(run, B0, carried) {
  if (!run.rampage) return null;
  const B = resolve(run, B0), R = B.rampage, S = byId(B.segments, /** @type {any} */ (run.path.at(-1)).seg), sec = R.refillSec ?? 2;
  const each = (/** @type {string} */ id) => isObj(sec) ? sec[id] ?? sec.default ?? 2 : sec;
  return {
    refillSec: Object.fromEntries(carried.filter(w => !R.exempt?.includes(w.id)).map(w => [w.id, w.gun ? 0 : each(w.id)])),
    comboSec: R.comboSec ?? 10, showCombo: R.combo ?? true, respawnSec: R.respawn?.delaySec ?? 3,
    failAfterSec: times(run, B, S).failAfter,
    // 前面打完的段加起來；重來過的只算留著的那一次。段間、過場、暫停沒有跑步數，所以本來就不算
    usedSec: run.path.reduce((n, s) => n + (s.kind === 'seg' && s.result ? s.result.step * STEP_SEC : 0), 0),
  };
}
