// 天氣與時間（docs/plans/06-weather.md 第 2、3.1、13 節）：給玩家選的那兩組最多幾格、每一格要有的字、
// 不可以動到敵人總數、輸贏條件、玩家武器；雲多厚、多低、目標附近有沒有洞。
import { PICKED } from '../variants.js';
import { segsOf } from '../expand.js';
import { goalOf, named, taskOf } from './goals.js';
import { countOf } from './numbers.js';
import { spotIn, stand } from '../formation.js';

const byId = (l, id) => l?.find((x) => x.id === id);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** 整份看一次：幾格、字齊不齊、倍率 */
export function checkPicked(file, report) {
  for (const [set, { most, name }] of Object.entries(PICKED)) {
    const all = (file.variants ?? []).filter((v) => v.set === set);
    const mine = all.filter((v) => v.by === 'player');
    for (const v of mine.slice(most)) report.bad(`variants.${v.id}`, `${name}（set: "${set}"）給玩家選的最多 ${most} 格，這是第 ${mine.indexOf(v) + 1} 格；「照這一場」不算`);
    if (mine.length && mine.length === all.length) report.full(`variants.${mine[0].id}`, `${name}這一組少了「照這一場」：加一筆不寫 by 的，什麼都不改就寫 "patch": []。玩家沒選時用它，簡報也要它的字`);
    for (const v of all) for (const [k, what] of [['text', '短名'], ['brief', '簡報那一句'], ['word', '天氣短詞']]) if (v[k] === undefined && !(k === 'text' && v.by === 'player')) report.full(`variants.${v.id}.${k}`, `${name}的每一格都要有${what}`);
  }
  for (const v of file.variants ?? []) if (v.by !== 'player' && (v.scoreMul ?? 1) !== 1) report.bad(`variants.${v.id}.scoreMul`, '種子抽的不加減分，玩家自己選的（by: "player"）才有倍率');
}

/** 哪一方是玩家的敵人 */
function foeOf(file, S) {
  const mine = new Set(Object.values(S.roles).map((r) => r.side).filter(Boolean));
  return (side) => file.relations.some(([a, b, k]) => k === 'enemy' && ((a === side && mine.has(b)) || (b === side && mine.has(a))));
}
/** 開場不算真的在場的，分開數：背景、佈景、等事件叫的、假目標 */
const kindOf = (g) => [(g.presence ?? 'full') !== 'full' && g.presence, g.enter === 'event' && '等事件', g.decoy && '假目標'].filter(Boolean).join('、');
/** 一段裡的敵人有幾個：哪一方、是不是真的在場，各加總；連誰會進場。和玩家敵對的才算 */
function enemies(file, S) {
  const foe = foeOf(file, S);
  const out = {};
  for (const g of S.groups) if (foe(g.side)) { const k = `${g.side}${kindOf(g) && `（${kindOf(g)}）`}`; out[k] = (out[k] ?? 0) + countOf(g); }
  const come = [
    ...(S.lanes ?? []).flatMap((l) => l.waves.map((w) => w.group)),
    ...(S.events ?? []).flatMap((e) => [e.do].flat()).flatMap((a) => [a.spawn ?? [], a.promote ?? []].flat()),
  ].filter((n) => foe(byId(S.groups, n)?.side) || S.sets?.[n]).sort();
  // 數量要看前面那一段的：整張換算表一起比
  for (const g of S.groups) if (foe(g.side) && typeof g.count === 'object') come.push(`${g.id} ${JSON.stringify(g.count)}`);
  return { count: out, come };
}
/** 怎樣算贏、算輸、什麼時候收場；條件點名的合稱、前一段帶進來的也算 */
const ending = (S) => [S.endWhen, S.ceaseFire, S.sets, S.carry, S.ifSkipped, S.fresh, (S.events ?? []).filter((e) => [e.do].flat().some((a) => a.end !== undefined)).map((e) => [e.when, e.do])];
/** 玩家開什麼、帶什麼、打完怎麼辦 */
const GEAR = ['seat', 'preset', 'unit', 'shareWith', 'initial', 'onDry', 'support'];
/** 只給一種兵器的變化：敵人的數目、誰會進場都不可以變，不然兩種兵器的敵人不一樣多 */
export function checkFoes(before, after, ch, id, report) {
  for (const S0 of segsOf(before, ch)) {
    const S = byId(after.segments, S0.id);
    if (S && (!same(enemies(before, S0), enemies(after, S)) || !same(S0.rampage, S.rampage))) report.bad(`variants.${id}.arms`, `只給一種兵器的變化不可以動到敵人：segments.${S0.id}`);
  }
}
/** 天氣、時間套上去前後比一次。before＝同一種玩法沒有這一格的 */
export function checkUntouched(before, after, ch, id, report) {
  const p = `variants.${id}.patch`;
  const what = PICKED[byId(before.variants, id).set].name;
  const no = (where, thing) => report.bad(p, `${what}不可以動到${thing}：${where}`);
  const [c0, c1] = [before, after].map((D) => byId(D.chains, ch.id));
  if (!same(c0, c1)) no(`chains.${ch.id}`, '路線與輸贏條件');
  for (const [k, thing] of [['rampage', '無雙的規則'], ['relations', '誰是敵人'], ['result', '輸贏條件'], ['choices', '選擇'], ['transits', '路線'], ['arms', '玩家武器'], ['substitutes', '玩家武器'], ['rules', '規則包']]) if (!same(before[k], after[k])) no(k, thing);
  for (const S0 of segsOf(before, ch)) {
    const S = byId(after.segments, S0.id);
    const q = `segments.${S0.id}`;
    if (!S) { no(q, '路線與輸贏條件'); continue; }
    const [a, b] = [enemies(before, S0), enemies(after, S)];
    for (const side of new Set([...Object.keys(a.count), ...Object.keys(b.count)])) if ((a.count[side] ?? 0) !== (b.count[side] ?? 0)) no(`${q} 的 ${side} 從 ${a.count[side] ?? 0} 變 ${b.count[side] ?? 0}`, '敵人總數');
    if (!same(a.come, b.come)) no(`${q} 進場的從 ${a.come.join('、') || '沒有'} 變 ${b.come.join('、') || '沒有'}`, '敵人總數');
    if (!same(S0.rampage, S.rampage)) no(`${q}.rampage`, '敵人總數');
    if (!same(ending(S0), ending(S))) no(q, '輸贏條件');
    for (const r of new Set([...Object.keys(S0.roles), ...Object.keys(S.roles)])) {
      const [R0, R] = [S0.roles[r], S.roles[r]];
      if (!R0 || !R) { no(`${q}.roles.${r}`, '玩家可以選的角色'); continue; }
      for (const k of ['side', 'goal', 'onPlayerLost', 'finish']) if (!same(R0[k], R[k])) no(`${q}.roles.${r}.${k}`, '輸贏條件');
      for (const k of GEAR) if (!same(R0[k], R[k])) no(`${q}.roles.${r}.${k}`, '玩家武器');
    }
  }
}

export const CLOUD = { thickM: 900, baseM: 500, cover: 0.8, holeRadiusM: 750, nearM: 3000, bySec: 30 };
/** 雲的三條規矩，不合的一條一句：[格子, 說什麼, 比大小用的字]。數字都是預設值，所以只提醒；玩家選的天氣、時間才擋 */
function clouds(file, S, ch, pick, look) {
  const { cloud } = S.env;
  if (!cloud) return [];
  const p = `segments.${S.id}.env.cloud`;
  const out = [];
  const thick = cloud.topM - cloud.baseM;
  if (thick > CLOUD.thickM) out.push([`${p}.topM`, `雲層最厚 ${CLOUD.thickM} 公尺（往下約 10 秒出得來），現在是 ${thick}`]);
  if (cloud.baseM < CLOUD.baseM) out.push([`${p}.baseM`, `雲底離海面最少 ${CLOUD.baseM} 公尺，現在是 ${cloud.baseM}`]);
  if (cloud.cover < CLOUD.cover) return out;
  const roles = Object.entries(S.roles).filter(([, R]) => ['strike', 'bombing'].includes(R.play ?? S.play));
  if (!roles.length) return out;
  const at = spotter(S, look);
  const { groups } = stand(S, spotIn((S.world.terrain === 'open-sea' ? S.world.anchors : look.anchors?.(S.world.terrain)?.anchors) ?? {}));
  // 這一種玩法要打贏的那幾隊；護著的、自己人不算
  const slot = pick.rampage ? 'rampage' : pick.arms;
  const foe = foeOf(file, S);
  const names = new Set(roles.flatMap(([r]) => named(taskOf(file, S, ch.goal ?? goalOf(S, r), slot, r)?.win)).flatMap((n) => S.sets?.[n] ?? [n]));
  const targets = [...names].map((n) => byId(groups, n)).filter((g) => g && foe(g.side)).map((g) => at(g.at)).filter(Boolean);
  const early = (e) => typeof e.when?.t === 'number' && e.when.t <= CLOUD.bySec;
  const holes = [...(S.areas ?? []), ...(S.events ?? []).filter(early).flatMap((e) => [e.do].flat()).map((a) => a.area).filter(Boolean)].filter((a) => a.kind === 'cloud-hole' && (a.radiusM ?? 0) >= CLOUD.holeRadiusM);
  // 有一個位置查不到（場景還沒做、跟著走廊進場）就只看有沒有洞
  const near = (a) => { const h = at(a.at); return !h || !targets.length || targets.some((t) => Math.hypot(t[0] - h[0], t[1] - h[1]) <= CLOUD.nearM); };
  if (!holes.some(near)) out.push([p, `雲量 ${cloud.cover}，主要目標 ${CLOUD.nearM / 1000} 公里內要放一個洞（areas 的 cloud-hole，半徑 ${CLOUD.holeRadiusM} 公尺以上；用時間表放的要在 ${CLOUD.bySec} 秒內）`]);
  return out;
}
/** 位置 → [東, 北]；查不到是 null */
function spotter(S, look) {
  const A = (S.world.terrain === 'open-sea' ? S.world.anchors : look.anchors?.(S.world.terrain)?.anchors) ?? {};
  return (v) => {
    const x = Array.isArray(v) && typeof v[0] !== 'number' ? v[0] : v;
    if (typeof x !== 'string') return Array.isArray(x) ? x : null;
    return A[x.slice(1)]?.at ?? null;
  };
}
/** 原文的雲：只提醒 */
export function noteClouds(file, ch, pick, look, warn) {
  for (const S of segsOf(file, ch)) for (const [path, say] of clouds(file, S, ch, pick, look)) warn(path, say);
}
/** 天氣、時間換上去的雲：本來就這樣的不算它的，換了才不合的要擋 */
export function checkClouds(before, after, ch, pick, id, look, report) {
  for (const S of segsOf(after, ch)) {
    const S0 = byId(before.segments, S.id);
    const had = S0 ? clouds(before, S0, ch, pick, look).map((x) => x.join()) : [];
    for (const [path, say] of clouds(after, S, ch, pick, look)) if (!had.includes([path, say].join())) report.full(`variants.${id}.patch`, `${path}：${say}`);
  }
}
