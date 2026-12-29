// 只有一段的戰役怎麼判輸贏與星數（0-5d 第 5 輪，**定案**），和整場無雙換進核心的那一格。
//
// 分界：一條鏈只有一個 `seg` 步驟，而且它是最後一步（前面可以有出擊前的選擇）＝「只有一段」。擊沉大和就是。
// 後面還有航程、選擇或別的段的，整條鏈怎麼收尾**未定案**，在 07-chain/，由 0-5e 定；這支程式不引用它。
// 設計書的參考，不是引擎：1-1、1-2 照它寫，把 check.mjs 改成正式測試，然後刪掉這個資料夾。核對：
//   tsc --noEmit --allowJs --checkJs --strict --target es2023 --module nodenext docs/plans/07-single/single.mjs
//
/** @typedef {import('../../../engine/public.d.ts').ChainRun} ChainRun */
/** @typedef {import('../../../engine/public.d.ts').RampageSetup} RampageSetup */
/** @typedef {import('../../../engine/public.d.ts').SegEnd} SegEnd */
/** @typedef {import('../../../engine/public.d.ts').StarResult} StarResult */
/** 戰役檔。檢查工具查過才走到這裡 @typedef {any} Campaign */
/** 換好的任務：核心在戰鬥中、收場時都只看這一份 @typedef {{ win: any, lose?: any, stars: any[], partial?: any[] }} Goal */

const clone = (/** @type {any} */ x) => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const isObj = (/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v);
const byId = (/** @type {any[]} */ l, /** @type {string} */ id) => l?.find(x => x.id === id);
const nameOf = (/** @type {any} */ c) => Object.keys(c)[0];
const parts = (/** @type {any} */ c) => c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);
export const STEP_SEC = 1 / 60;

/** 是不是「只有一段」 @param {any} ch */
export const isSingle = ch => ch.steps.filter((/** @type {any} */ s) => s.seg).length === 1 && !!ch.steps.at(-1).seg;

// ════════ 一、schema/：換成核心看的那一份 ════════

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
/** 套好每一層的戰役檔。順序照手冊4 §3.5：兵器 → 無雙 → 史實無雙 → 變化 → 出擊前選的 → 題目 → 難度 → 挑戰卡 @param {ChainRun} run @param {Campaign} B0 @returns {Campaign} */
export function resolve(run, B0) {
  const B = clone(B0), segs = new Set(byId(B.chains, run.chain).steps.map((/** @type {any} */ s) => s.seg));
  for (const S of B.segments) if (segs.has(S.id)) {
    const p = `segments.${S.id}.`; patch(B, S.byArms?.[run.arms], p);
    if (run.rampage) { patch(B, S.rampage?.patch, p); if (run.arms === 'historic') patch(B, S.rampage?.byArms?.historic?.patch, p); }
  }
  for (const v of run.variants) patch(B, byId(B.variants, v)?.patch);
  for (const s of run.path) if (s.kind === 'choice') patch(B, byId(byId(B.choices, s.choice).options, s.picked)?.effect);
  if (run.pickedOrder) for (const S of B.segments) if (segs.has(S.id)) for (const R of Object.values(S.roles)) patch(B, byId(R.goal?.[run.arms]?.orders, run.pickedOrder)?.patch, `segments.${S.id}.`);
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
 * @param {ChainRun} run @param {Campaign} B0 @param {(name: string) => any} swap 把 `@接點`、`@passRule` 這些換成內容 @returns {Goal}
 */
export function goalOf(run, B0, swap) {
  const B = resolve(run, B0), cur = /** @type {any} */ (run.path.at(-1)), S = byId(B.segments, cur.seg), key = run.rampage ? 'rampage' : run.arms;
  /** 角色的 goal；`shareWith` 與 `"@角色"` 找到真的那一份 @param {any} s @param {string} r @returns {any} */
  const ofRole = (s, r) => { const R = s.roles[r]; return typeof R.goal === 'string' ? ofRole(s, R.goal.slice(1)) : R.goal ?? (R.shareWith ? ofRole(s, R.shareWith) : null); };
  const G = byId(B.chains, run.chain).goal ?? ofRole(S, cur.role); let g = G?.[key], common = G?.common;
  if (typeof g === 'string') { const o = ofRole(byId(B.segments, g.slice(1)), cur.role); g = o?.[key]; common = o?.common; }  // "@段"：用那一段的同一格
  const out = clone({ ...common, ...g }); if (!out.win || !out.stars) throw Error('沒有任務');
  if (run.rampage) { const t = times(run, B, S); for (const s of out.stars) if (s.win?.within) s.win.within = Math.min(t.cap, s.win.within * t.scale); }
  // 輸的條件沒寫數量的，讀贏的那一套 `protect`；連殺沒寫時限的，讀整場的
  const guard = leaves(out.win).find(c => c.protect)?.protect;
  for (const c of [out.win, out.lose, ...out.stars, ...(out.partial ?? []).map((/** @type {any} */ p) => p.when)].flatMap(c => leaves(c))) {
    if (c['protect-failed'] && c['protect-failed'].atLeast === undefined && guard) c['protect-failed'].atLeast = guard.atLeast;
    if (c.streak && c.streak.windowSec === undefined) c.streak.windowSec = B.rampage.comboSec ?? 10;
  }
  /** @param {any} v @returns {any} */
  const names = v => typeof v === 'string' && v[0] === '@' ? swap(v) : Array.isArray(v) ? v.map(names) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, names(x)])) : v;
  return names(out);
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

// ════════ 二、core/：什麼時候結束、怎麼判 ════════

/** 「守住」的條件：開場就成立，要到收場那一刻才算數 */
export const GUARD = ['protect', 'hull', 'fuel', 'usable', 'survive', 'undetected', 'escort', 'cease-fire'];
/** @param {any} c @param {any[]} [out] @returns {any[]} */
export function leaves(c, out = []) { if (!c) return out; const l = parts(c); if (l) for (const x of l) leaves(x, out); else if (c.not) leaves(c.not, out); else out.push(c); return out; }
/** 有沒有要守到收場的：上面八個、`not`、只寫「最多幾個」的 @param {any} c @returns {boolean} */
export function guarded(c) {
  const l = parts(c); if (l) return l.some(guarded); if (c.not) return true;
  const a = c[nameOf(c)]; return GUARD.includes(nameOf(c)) || (isObj(a) && ('atMost' in a || 'atMostFrac' in a) && !('atLeast' in a || 'atLeastFrac' in a));
}
/** 條件成不成立；`seen` 是核心每一種條件的判定 @param {any} c @param {(leaf: any) => boolean} seen @param {number | null} [winSec] 贏的那一刻是第幾秒，判星星才有 @returns {boolean} */
export function holds(c, seen, winSec = null) {
  if (c.all) return c.all.every((/** @type {any} */ x) => holds(x, seen, winSec));
  if (c.any) return c.any.some((/** @type {any} */ x) => holds(x, seen, winSec));
  if (Array.isArray(c.of)) return c.of.filter((/** @type {any} */ x) => holds(x, seen, winSec)).length >= c.atLeast;
  if (c.not) return !holds(c.not, seen, winSec);
  if ('win' in c) return winSec !== null && (c.win === true || winSec <= c.win.within);
  return seen(c);
}
/** 打到一半：該不該當場結束。同一步都成立算贏；有要守的，贏要等收場 @param {Goal} goal @param {(leaf: any) => boolean} seen @returns {'won' | 'failed' | null} */
export const midway = (goal, seen) => !guarded(goal.win) && holds(goal.win, seen) ? 'won' : goal.lose && holds(goal.lose, seen) ? 'failed' : null;
/** 場長上限到了沒 @param {RampageSetup | null} r @param {number} step */
export const timeUp = (r, step) => !!r && r.usedSec + step * STEP_SEC >= r.failAfterSec;
/**
 * 收場：輸贏、三顆星、部分達成。達成以後（`wonAt` 有值）才被擊沉、時間到，還是贏。
 * @param {Goal} goal @param {SegEnd} ended @param {(leaf: any) => boolean} seen @param {{ sec: number, wonAt?: number, cap?: 1 | 3 }} at `sec`＝收場是第幾秒，`wonAt`＝打到一半就贏了是第幾秒，`cap`＝最多幾顆星
 */
export function settleOne(goal, ended, seen, at) {
  const cap = at.cap ?? 3, never = ended === 'failed' || ended === 'script-lose';
  const winSec = at.wonAt ?? (ended === 'won' || ended === 'script-win' || (!never && holds(goal.win, seen)) ? at.sec : null);
  const part = winSec === null ? (goal.partial ?? []).filter(p => holds(p.when, seen)).sort((a, b) => b.stars - a.stars)[0] : null;
  const stars = /** @type {[StarResult, StarResult, StarResult]} */ (goal.stars.map((s, i) => ({ ok: winSec !== null && i < cap && holds(s, seen, winSec) })));
  const partialStars = part ? Math.min(part.stars, cap) : 0;
  return { outcome: winSec !== null ? 'win' : part ? 'partial' : 'lose', stars, partialStars, total: winSec !== null ? stars.filter(s => s.ok).length : partialStars };
}
