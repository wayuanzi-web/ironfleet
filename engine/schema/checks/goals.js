// 任務與星星：四格各要寫什麼、哪裡不准點名彈種與枚數（規定 31）。
import { NAMING } from '../tables/index.js';
import { segsOf, rampageArms } from '../expand.js';
import { leaves, nameOf, argsOf } from '../conds.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** 沿著 shareWith 與 "@角色" 找到真的那一份 goal */
export function goalOf(S, role, seen = new Set()) {
  const R = S.roles?.[role];
  if (!R || seen.has(role)) return null;
  seen.add(role);
  if (typeof R.goal === 'string') return goalOf(S, R.goal.slice(1), seen);
  return R.goal ?? (R.shareWith ? goalOf(S, R.shareWith, seen) : null);
}
/** 某一格換好的任務（common 疊上那一格；"@段" 用那一段的同一格） */
export function taskOf(file, S, G, key, role) {
  let [g, common] = [G?.[key], G?.common];
  if (typeof g === 'string') {
    const o = goalOf(file.segments.find((x) => x.id === g.slice(1)) ?? {}, role);
    [g, common] = [isObj(o?.[key]) ? o[key] : null, o?.common];
  }
  return g || common ? { ...common, ...g } : null;
}
/** 三種不准點名的格子裡，找出點名了什麼 */
function naming(v, p, report) {
  if (Array.isArray(v)) return v.forEach((x, i) => naming(x, `${p}.${i}`, report));
  if (!isObj(v)) return undefined;
  for (const [k, x] of Object.entries(v)) {
    if (NAMING.includes(k)) report.bad(`${p}.${k}`, '點名彈種、枚數只准寫在 goal.historic（穿越、無雙都不限武器）');
    if (k === 'released' && isObj(x) && [x.group ?? 'player'].flat().includes('player')) report.bad(`${p}.released`, '算玩家投了幾枚，只准寫在 goal.historic');
    if (k !== 'patch') naming(x, `${p}.${k}`, report);
  }
  return undefined;
}
export function checkGoal(G, p, need, report) {
  if (!isObj(G)) return;
  if (G.common?.stars) report.bad(`${p}.common.stars`, '星星不可以寫在 common，三格各寫各的');
  for (const k of ['common', 'breakthrough', 'rampage']) if (isObj(G[k])) naming(G[k], `${p}.${k}`, report);
  for (const k of need) {
    const g = G[k];
    const q = `${p}.${k}`;
    if (typeof g === 'string') continue;
    if (!g) { report.bad(q, '這一種走得到這裡，必填'); continue; }
    if (!g.win && !G.common?.win) report.bad(`${q}.win`, '沒有寫怎樣算贏（common 也沒有）');
    if (!Array.isArray(g.stars)) { report.bad(`${q}.stars`, '必填，三顆'); continue; }
    if (!(g.stars[0] && nameOf(g.stars[0]) === 'win' && g.stars[0].win === true)) report.bad(`${q}.stars.0`, '第一顆一定是 {"win": true}');
    const usesOrder = JSON.stringify(g.stars).includes('"@order"');
    if (k === 'rampage' && g.orders?.length) report.bad(`${q}.orders`, '無雙沒有指定打法');
    if (usesOrder && !g.orders?.length) report.bad(`${q}.orders`, '星星用了 "@order"，沒有寫輪流的題目');
    if (usesOrder && g.orders?.filter((o) => o.inTurn !== false).length < 4) report.warn(`${q}.orders`, '會給星的題目少於 4 種，容易重複');
  }
}
/** 這幾條鏈走得到哪幾格 */
export function needOf(chains) {
  const out = [];
  for (const a of ['historic', 'breakthrough']) if (chains.some((c) => c.arms.includes(a))) out.push(a);
  if (chains.some((c) => rampageArms(c).length)) out.push('rampage');
  return out;
}
/** 贏的條件點名了誰。用哪一種條件點名都算（打沉、噸數、打歪、不讓它到、近身通過…），不列清單，才不會漏。one：只要一條只點一個名字的 */
export const named = (c, one = false) => leaves(isObj(c) ? c : null).map((x) => argsOf(x).group ?? []).filter((g) => !one || !Array.isArray(g)).flat().filter((g) => typeof g === 'string');
/** 這一段、這個角色的敵人 */
const foes = (file, S, role) => { const mine = S.roles?.[role]?.side ?? S.roles?.[S.roles?.[role]?.shareWith]?.side; return S.groups.filter((g) => file.relations.some(([a, b, k]) => k === 'enemy' && ((a === mine && b === g.side) || (b === mine && a === g.side)))).map((g) => g.id); };
/** 主要目標：贏的條件點名的敵人，加上無雙加硬的 */
export function mainTargets(file, S, G, role) {
  const open = (l) => l.flatMap((g) => S.sets?.[g] ?? [g]);
  const enemy = foes(file, S, role);
  return [...new Set([...open([S.rampage?.mainTough?.group ?? []].flat()), ...open(['common', 'historic', 'breakthrough', 'rampage'].flatMap((k) => named(isObj(G?.[k]) ? G[k].win : null))).filter((g) => enemy.includes(g))])];
}
export function checkGoals(file, report) {
  for (const ch of file.chains) if (ch.goal) checkGoal(ch.goal, `chains.${ch.id}.goal`, needOf([ch]), report);
  for (const S of file.segments) for (const [r, R] of Object.entries(S.roles)) {
    const p = `segments.${S.id}.roles.${r}.goal`;
    const mine = file.chains.filter((c) => c.steps.some((s) => s.seg === S.id && s.roles?.includes(r)));
    if (typeof R.goal === 'string') { if (!S.roles[R.goal.slice(1)]) report.bad(p, `這一段沒有角色 ${R.goal.slice(1)}`); else if (!goalOf(S, r)) report.bad(p, `${R.goal} 自己也沒有任務`); }
    if (isObj(R.goal)) {
      checkGoal(R.goal, p, needOf(mine), report);
      if (typeof R.goal.rampage === 'string') {
        const T = file.segments.find((x) => x.id === R.goal.rampage.slice(1));
        if (!T) report.bad(`${p}.rampage`, `沒有段 ${R.goal.rampage.slice(1)}`);
        else if (!isObj(goalOf(T, r)?.rampage)) report.bad(`${p}.rampage`, `段 ${T.id} 的 ${r} 沒有寫 goal.rampage`);
      }
      for (const k of ['common', 'historic', 'breakthrough', 'rampage']) if (R.goal[k]?.hopeless) report.bad(`${p}.${k}.hopeless`, 'hopeless 是問「整條鏈還贏不贏得了」，只寫在 chains[].goal，段自己的任務讀不到');
    }
  }
  // 無雙只有一份：同一個場次兩條鏈各打各的段時，後一份用 "@段" 指過去
  for (const scene of new Set(file.chains.map((c) => c.scene))) {
    const cs = file.chains.filter((c) => c.scene === scene && !c.goal && !c.part && rampageArms(c).length);
    for (const [i, a] of cs.entries()) for (const b of cs.slice(i + 1)) {
      const [sa, sb] = [segsOf(file, a), segsOf(file, b)];
      const own = (list, not, ch) => list.filter((S) => !not.includes(S)).flatMap((S) => ch.steps.find((s) => s.seg === S.id).roles.filter((r) => isObj(goalOf(S, r)?.rampage)).map((r) => [S.id, r]));
      for (const [s1, r] of own(sa, sb, a)) for (const [s2, r2] of own(sb, sa, b)) if (r === r2) report.bad(`segments.${s2}.roles.${r}.goal.rampage`, `無雙的任務只有一份：這個場次的 ${s1} 已經寫了，這裡寫 "@${s1}"`);
    }
  }
}
