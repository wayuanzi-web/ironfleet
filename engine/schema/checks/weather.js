// 天氣與時間（docs/plans/06-weather.md 第 2、3.1、13 節）：給玩家選的那兩組最多幾格、每一格要有的字、
// 雲多厚、多低、目標附近有沒有洞。哪些不可以動到在 untouched.js。
import { PICKED } from '../variants.js';
import { segsOf } from '../expand.js';
import { goalOf, named, taskOf } from './goals.js';
import { badCells, foeOf } from './untouched.js';

const byId = (l, id) => l?.find((x) => x.id === id);

/** 整份看一次：幾格、字齊不齊、倍率 */
export function checkPicked(file, report) {
  for (const [set, { most, name }] of Object.entries(PICKED)) {
    const all = (file.variants ?? []).filter((v) => v.set === set);
    const mine = all.filter((v) => v.by === 'player');
    for (const v of mine.slice(most)) report.bad(`variants.${v.id}`, `${name}（set: "${set}"）給玩家選的最多 ${most} 格，這是第 ${mine.indexOf(v) + 1} 格；「照這一場」不算`);
    if (mine.length && mine.length === all.length) report.full(`variants.${mine[0].id}`, `${name}這一組少了「照這一場」：加一筆不寫 by 的，什麼都不改就寫 "patch": []。玩家沒選時用它，簡報也要它的字`);
    for (const v of all) for (const [k, what] of [['text', '短名'], ['brief', '簡報那一句'], ['word', '天氣短詞']]) if (v[k] === undefined && !(k === 'text' && v.by === 'player')) report.full(`variants.${v.id}.${k}`, `${name}的每一格都要有${what}`);
    for (const v of all) for (const say of badCells(file, v)) report.bad(`variants.${v.id}.patch`, say);
  }
  for (const v of file.variants ?? []) if (v.by !== 'player' && (v.scoreMul ?? 1) !== 1) report.bad(`variants.${v.id}.scoreMul`, '種子抽的不加減分，玩家自己選的（by: "player"）才有倍率');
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
  // 這一種玩法要打贏的那幾隊；護著的、自己人不算
  const slot = pick.rampage ? 'rampage' : pick.arms;
  const foe = foeOf(file, S);
  const names = new Set(roles.flatMap(([r]) => named(taskOf(file, S, ch.goal ?? goalOf(S, r), slot, r)?.win)).flatMap((n) => S.sets?.[n] ?? [n]));
  const targets = [...names].map((n) => byId(S.groups, n)).filter((g) => g && foe(g.side)).map((g) => at(g.at)).filter(Boolean);
  const early = (e) => typeof e.when?.t === 'number' && e.when.t <= CLOUD.bySec;
  const holes = [...(S.areas ?? []), ...(S.events ?? []).filter(early).flatMap((e) => [e.do].flat()).map((a) => a.area).filter(Boolean)].filter((a) => a.kind === 'cloud-hole' && (a.radiusM ?? 0) >= CLOUD.holeRadiusM);
  // 有一個位置查不到（場景還沒做、跟著走廊進場）就只看有沒有洞
  const near = (a) => { const h = at(a.at); return !h || !targets.length || targets.some((t) => Math.hypot(t[0] - h[0], t[1] - h[1]) <= CLOUD.nearM); };
  if (!holes.some(near)) out.push([p, `雲量 ${cloud.cover}，主要目標 ${CLOUD.nearM / 1000} 公里內要放一個洞（areas 的 cloud-hole，半徑 ${CLOUD.holeRadiusM} 公尺以上；用時間表放的要在 ${CLOUD.bySec} 秒內）`]);
  return out;
}
const anchorsOf = (S, look) => (S.world.terrain === 'open-sea' ? S.world.anchors : look.anchors?.(S.world.terrain)?.anchors) ?? {};
/** 位置、一串位置、線 → 每一點的 [東, 北]；查不到的不算 */
export function pointsOf(S, look, v) {
  if (typeof v === 'string') { const a = anchorsOf(S, look)[v.slice(1)]; return a?.line ?? (a?.at ? [a.at] : []); }
  return !Array.isArray(v) ? [] : typeof v[0] === 'number' ? [v] : v.flatMap((x) => pointsOf(S, look, x));
}
/** 位置 → [東, 北]；查不到是 null */
function spotter(S, look) {
  const A = anchorsOf(S, look);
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
