// 這一段的任務與整場無雙：挑好這種兵器的那一套，題目、時間乘數都換好，核心只照做。規則在設計書一第 17 題。
import { CONDITIONS } from './tables/index.js';
import { condition } from './ready.js';
import { isObj, clone } from './shape.js';

const byId = (l, id) => l?.find((x) => x.id === id);
const parts = (c) => c.all ?? c.any ?? (Array.isArray(c.of) ? c.of : null);
const nameOf = (c) => Object.keys(c)[0];
export function leaves(c, out = []) {
  if (!c) return out;
  const l = parts(c);
  if (l) for (const x of l) leaves(x, out);
  else if (c.not) leaves(c.not, out);
  else out.push(c);
  return out;
}
/** 有沒有要守到收場的：條件表的 hold；套了 not 的一律算 */
export function guarded(c) {
  const l = parts(c);
  if (l) return l.some(guarded);
  if (c.not) return true;
  const a = c[nameOf(c)];
  const { hold } = CONDITIONS[nameOf(c)];
  const most = isObj(a) && ('atMost' in a || 'atMostFrac' in a || 'maxRun' in a) && !('atLeast' in a || 'atLeastFrac' in a);
  return hold === 'yes' || (hold === 'atMost' && most);
}
/** 時間乘數與場長上限。整條鏈一套星的讀鏈最後一段的，其他讀這一段的；段沒寫讀整場的，都沒寫用預設 */
export function times(run, file, S) {
  const ch = byId(file.chains, run.chain);
  const from = ch.goal ? byId(file.segments, ch.steps.findLast((s) => s.seg).seg) : S;
  const all = file.rampage;
  const own = from.rampage ?? {};
  const old = run.arms === 'historic';
  const h = (old && own.byArms?.historic) || {};
  const H = (old && all.byArms?.historic) || {};
  const land = ch.steps.some((s) => s.seg && byId(file.segments, s.seg).play === 'landing');
  const limit = own.failAfterSec ?? all.failAfterSec ?? (land ? 720 : 600);
  return {
    scale: (old ? h.timeScale ?? H.timeScale ?? 1.5 : 1) * (run.rampage === 3 ? h.x3TimeScale ?? own.x3TimeScale ?? H.x3TimeScale ?? all.x3TimeScale ?? 1.5 : 1),
    cap: own.timeCapSec ?? all.timeCapSec ?? (land ? 660 : 540),
    failAfter: isObj(limit) ? limit[`x${run.rampage}`] : limit,
  };
}
/**
 * 把 "@order" 那一條換成這次的題目。只有沉法看沉法，只有 when 看 when，兩個都有就兩個都要；沒選題目永遠不成立（最多兩顆星）。
 * 沉的是誰：題目寫了 target 用它的，沒寫用星星那一條自己的 group。
 */
export function orderIn(v, order) {
  if (Array.isArray(v)) return v.map((x) => orderIn(x, order));
  if (!isObj(v)) return v;
  const c = v['sink-class'];
  if (c?.class !== '@order') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, orderIn(x, order)]));
  if (!order) return { any: [] };
  const sink = order.class && { 'sink-class': { ...c, group: order.target ?? c.group, class: order.class } };
  const when = order.when && clone(order.when);
  return sink && when ? { all: [sink, when] } : sink || when;
}
/** 規則寫 "@passRule" "@weapon" 的意思就是「用角色與玩法零件的」「用武器自己的」：核心本來就這樣找，拿掉 */
const plain = (v) => {
  if (Array.isArray(v)) return v.map(plain);
  if (!isObj(v)) return v;
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => !(k === 'rule' && typeof x === 'string')).map(([k, x]) => [k, plain(x)]));
};
/** 這個角色這一段的任務原文：共用的＋這一種的。key＝historic、breakthrough、rampage */
function wordsOf(file, ch, S, role, key) {
  const ofRole = (s, r) => {
    const R = s.roles[r];
    return typeof R?.goal === 'string' ? ofRole(s, R.goal.slice(1)) : R?.goal ?? (R?.shareWith ? ofRole(s, R.shareWith) : null);
  };
  let G = ch.goal ?? ofRole(S, role);
  if (typeof G?.[key] === 'string') G = ofRole(byId(file.segments, G[key].slice(1)), role); // "@段"：用那一段的同一格
  return clone({ ...G?.common, ...G?.[key] });
}
/** 這個角色這一段抽得到的題目 */
export const ordersOf = (file, ch, S, role, arms) => wordsOf(file, ch, S, role ?? ch.steps.find((s) => s.seg === S.id).roles[0], arms).orders ?? [];
/** 現在這一步：哪一段、哪條鏈、哪個角色（沒有玩家的看第一個）、讀哪一格 */
function here(run, file) {
  const cur = run.path.at(-1);
  const S = byId(file.segments, cur.seg);
  const ch = byId(file.chains, run.chain);
  return { S, ch, key: run.rampage ? 'rampage' : run.arms, role: cur.role ?? ch.steps.find((s) => s.seg === S.id).roles[0] };
}
/** 這次的題目；沒選、這個角色沒有這一題是 null。整條鏈沒有一個角色有的丟例外 */
export function orderOf(run, file) {
  if (!run.pickedOrder) return null;
  const { S, ch, key, role } = here(run, file);
  const order = byId(wordsOf(file, ch, S, role, key).orders, run.pickedOrder);
  if (order || run.rampage) return order ?? null;
  const segs = ch.steps.filter((s) => s.seg);
  // 好幾段、每段各有任務的：題目是別段那個角色的，這一段就沒有題目
  if (segs.length > 1 && segs.some((s) => s.roles.some((r) => byId(ordersOf(file, ch, byId(file.segments, s.seg), r, run.arms), run.pickedOrder)))) return null;
  throw new Error(`沒有這一題 ${run.pickedOrder}`);
}
/** 連殺沒寫時限的，讀整場的；寫 "@規則" 的拿掉。任務與路線問的條件要換得一樣，核心照字認是不是同一條 */
export function tidy(c, file) {
  const out = plain(c);
  for (const x of leaves(out)) if (x.streak && x.streak.windowSec === undefined) x.streak.windowSec = file.rampage?.comboSec ?? 10;
  return out;
}
/** 這一段的任務（角度還是檔案的寫法，由 placed 換）。file＝套好補丁的戰役檔 */
export function goalOf(run, file) {
  const { S, ch, key, role } = here(run, file);
  const raw = wordsOf(file, ch, S, role, key);
  if (!raw.win || !raw.stars) throw new Error(`${S.id}：${role} 沒有 ${key} 的任務`);
  const order = orderOf(run, file);
  const out = tidy(orderIn({ win: raw.win, lose: raw.lose ?? null, stars: raw.stars, partial: raw.partial ?? [], ...(raw.hopeless && { hopeless: raw.hopeless }) }, order), file);
  if (run.rampage) {
    const t = times(run, file, S);
    for (const s of out.stars) for (const c of leaves(s)) if (c.win?.within) c.win.within = Math.min(t.cap, c.win.within * t.scale);
  }
  // 輸的條件沒寫數量的，讀贏的那一套 protect
  const guard = leaves(out.win).find((c) => c.protect)?.protect;
  for (const c of [out.win, out.lose, out.hopeless, ...out.stars, ...out.partial.map((p) => p.when)].flatMap((x) => leaves(x))) {
    if (c['protect-failed'] && c['protect-failed'].atLeast === undefined && guard?.atLeast !== undefined) c['protect-failed'].atLeast = guard.atLeast;
  }
  return { ...out, partial: out.partial.map((p) => ({ ...p, hold: guarded(p.when) })), hold: guarded(out.win) };
}
/** 任務換成核心用的寫法：角度、接點。x＝位置怎麼換（看 ready.js 的 turn） */
export const placed = (g, x) => ({
  win: condition(g.win, x), lose: g.lose && condition(g.lose, x), stars: g.stars.map((s) => condition(s, x)),
  partial: g.partial.map((p) => ({ when: condition(p.when, x), stars: p.stars, text: p.text, hold: p.hold })), hold: g.hold,
  ...(g.hopeless && { hopeless: condition(g.hopeless, x) }),
});
/** 整場無雙換好的設定；沒開是 null。carried＝玩家這一架帶的：[{ id, class }]；usedSec＝前面打完的段用掉幾秒，核心的 playedSec 算 */
export function rampageOf(run, file, carried, usedSec = 0) {
  if (!run.rampage) return null;
  const R = file.rampage;
  const sec = R.refillSec ?? 2;
  const each = (id) => (isObj(sec) ? sec[id] ?? sec.default ?? 2 : sec);
  return {
    refillSec: Object.fromEntries(carried.filter((w) => w.class !== 'store' && !R.exempt?.includes(w.id)).map((w) => [w.id, w.class === 'gun' ? 0 : each(w.id)])),
    comboSec: R.comboSec ?? 10, showCombo: R.combo ?? true, respawnSec: R.respawn?.delaySec ?? 3,
    failAfterSec: times(run, file, byId(file.segments, run.path.at(-1).seg)).failAfter,
    usedSec,
  };
}
const CELLS = { damage: 1, blast: 1, shellSpeed: 1, reload: 1, salvo: 1, aimAssist: 1 };
/** 玩家加強：每一種武器六格。找的順序：角色＋武器 → 角色 → 武器 → 整份；武器先認代號再認種類。沒寫是 null */
export function boostOf(run, file, S, role, carried) {
  const B = run.rampage && run.arms === 'historic' ? S.rampage?.byArms?.historic?.playerBoost : null;
  if (!B) return null;
  const mine = B.byRole?.[role];
  const table = (w) => {
    const of = (x) => [x?.byWeapon?.[w.id], x?.byWeapon?.[w.id.split('@')[0]], x?.byWeapon?.[w.class]];
    const look = [...of(mine), mine, ...of(B), B];
    return Object.fromEntries(Object.entries(CELLS).map(([k, d]) => [k, look.find((x) => x?.[k] !== undefined)?.[k] ?? d]));
  };
  return Object.fromEntries(carried.filter((w) => w.class !== 'store').map((w) => [w.id, table(w)]));
}
