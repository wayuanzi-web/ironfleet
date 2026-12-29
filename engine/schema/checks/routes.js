// 路線：走不走得完、有沒有人判輸贏、任務問的段在不在、同名的隊伍有沒有交代。
import { stepId, combosOf, pickOf, expand, rampageArms } from '../expand.js';
import { touches } from '../patch.js';
import { leaves, guarded, timed, maybe, argsOf, nameOf } from '../conds.js';
import { goalOf, taskOf } from './goals.js';

const byId = (l, id) => l?.find((x) => x.id === id);
const pathOf = (e) => e.set ?? e.add ?? e.remove ?? '';

export function checkRoutes(file, report) {
  for (const ch of file.chains) {
    const p = `chains.${ch.id}`;
    const ids = ch.steps.map(stepId);
    const segSteps = ch.steps.filter((s) => s.seg);
    const many = segSteps.length > 1 || !ch.steps.at(-1).seg;
    if (new Set(ids).size !== ids.length) { report.bad(p, '步驟代號重複：同一段走兩次要各寫一個 id'); continue; }
    if (!segSteps.length) { report.bad(p, '一段都沒有'); continue; }
    if (!steps(file, ch, ids, many, p, report)) continue;
    carried(file, ch, ids, p, report);
    battleChoices(file, ch, p, report);
    for (const [arms, x] of combosOf(ch)) walk(file, ch, ids, many, arms, x, p, report);
  }
}
/** 每一步指到的東西在不在、選項跳去哪 */
function steps(file, ch, ids, many, p, report) {
  let ok = true;
  const first = ch.steps.findIndex((s) => s.seg);
  const no = (q, say) => { report.bad(q, say); ok = false; };
  ch.steps.forEach((s, i) => {
    const at = `${p}.steps.${ids[i]}`;
    if (s.transit && !byId(file.transits, s.transit)) no(at, `沒有航程 ${s.transit}`);
    const q = s.choices ?? byId(file.transits, s.transit)?.options;
    if (q && !byId(file.choices, q)) no(at, `沒有選擇 ${q}`);
    const C = byId(file.choices, q);
    if (s.choices && C?.seconds === null && i > 0) report.bad(`choices.${q}.seconds`, '只有鏈的第一步可以不倒數');
    for (const o of C?.options ?? []) for (const e of o.effect ?? []) {
      const w = `choices.${q}.options.${o.id}.effect`;
      if (e.goto && e.goto !== 'end') {
        const j = ids.indexOf(e.goto);
        if (j < 0) no(w, `要跳到 ${e.goto}，鏈 ${ch.id} 沒有這一步`); else if (j <= i) no(w, `從 ${ids[i]} 往回跳到 ${e.goto}，會繞圈`);
      }
      if (e.goto === 'end' && !many) report.bad(w, '只有一段的鏈，選項不可以直接結束');
      if (e.group && !file.segments.some((S) => S.groups.some((g) => g.id === e.group))) report.bad(w, `沒有分隊 ${e.group}`);
      if (i > first && pathOf(e) && touches(pathOf(e), `chains.${ch.id}.goal`)) report.bad(w, '已經打過一段，不可以再換整條鏈的任務；只能在第一段以前改');
      // 整條換掉也算：chains.<鏈>、chains.<鏈>.steps
      if (i > first && pathOf(e) && touches(pathOf(e), `chains.${ch.id}.steps`)) report.bad(w, '已經打過一段，不可以再換這條鏈的步驟');
    }
    if (!s.seg) return;
    const S = byId(file.segments, s.seg);
    if (!S) { no(at, `沒有段 ${s.seg}`); return; }
    if (!s.roles?.length) { no(at, '沒有角色可以選'); return; }
    for (const r of s.roles) {
      if (!S.roles[r]) { no(at, `段 ${s.seg} 沒有角色 ${r}`); continue; }
      for (const a of new Set([...ch.arms, ...rampageArms(ch)])) if ((S.roles[r].unit ?? '@arms') === '@arms' && !file.arms[a]?.units?.[r]) report.bad(at, `角色 ${r} 在 arms.${a}.units 沒有機種`);
    }
    if (!many && s.when) report.bad(`${at}.when`, '只有這一段，不可以跳過');
  });
  // 還沒開打，只問得到選過什麼
  const early = ch.steps.slice(0, first);
  for (const s of early) for (const [w, c] of [[`${p}.steps.${stepId(s)}.when`, s.when], ...(byId(file.choices, s.choices)?.options ?? []).map((o) => [`choices.${s.choices}.options.${o.id}.showIf`, o.showIf])]) for (const x of leaves(c)) if (!x.chose) report.bad(w, `還沒開打，只能問 chose，不能問 ${nameOf(x)}`);
  return ok;
}
/** 帶入的來源要排在前面 */
function carried(file, ch, ids, p, report) {
  ch.steps.forEach((s, i) => {
    for (const c of byId(file.segments, s.seg)?.carry ?? []) {
      const from = (x) => x.steps.findIndex((y) => stepId(y) === c.from || y.seg === c.from);
      const to = (x) => x.steps.findLastIndex((y) => y.seg === s.seg);
      if (!file.chains.some((x) => from(x) >= 0 && from(x) < to(x))) report.bad(`segments.${s.seg}.carry.${c.group ?? c.as ?? c.world?.join('、')}`, `要從 ${c.from} 帶過來，可是${from(ch) < 0 ? `鏈 ${ch.id} 沒有這一段` : `它排在 ${ids[i]} 後面`}`);
    }
  });
}
/** 戰鬥中跳出來的選擇，不可以改整條鏈的任務 */
function battleChoices(file, ch, p, report) {
  for (const s of ch.steps) for (const e of byId(file.segments, s.seg)?.events ?? []) for (const a of [e.do].flat()) for (const o of byId(file.choices, a?.choice)?.options ?? []) for (const x of o.effect ?? []) {
    if (pathOf(x) && touches(pathOf(x), 'chains')) report.bad(`choices.${a.choice}.options.${o.id}.effect`, `這是戰鬥中跳出來的選擇（段 ${s.seg}），不可以改 ${pathOf(x)}`);
  }
}
function walk(file, ch, ids, many, arms, x, p, report) {
  const { file: D } = expand(file, pickOf(ch.id, arms, x));
  const key = x ? 'rampage' : arms;
  const how = `${arms}${x ? ` ×${x}` : ''}`;
  const seg = (id) => byId(D.segments, id);
  const G = byId(D.chains, ch.id).goal;
  const whole = G ? taskOf(D, {}, G, key, null) : null;
  const own = (S, r) => { const t = taskOf(D, S, goalOf(S, r), key, r); return t?.win ? t : null; };
  const last = ch.steps.at(-1);
  if (G && !whole?.win) report.bad(`${p}.goal`, `${how} 沒有寫怎樣算贏`);
  ch.steps.forEach((s, i) => {
    if (!s.seg) return;
    const S = seg(s.seg);
    const q = `segments.${S.id}.endWhen`;
    const ends = S.events?.some((e) => [e.do].flat().some((a) => 'end' in a));
    for (const r of s.roles) {
      const mine = whole ? null : own(S, r);
      const task = whole && i === ch.steps.length - 1 ? whole : mine;
      if (many && !S.endWhen && (whole || !mine)) report.bad(q, `必填：走到 ${ids[i]} 時沒有自己的輸贏，不寫就打不完`);
      else if (!S.endWhen && !ends && task?.win && guarded(task.win)) report.bad(q, `必填：${r}（${how}）的任務要守到收場才算贏，要寫什麼時候收`);
      if (many && S.endWhen && !timed(S.endWhen)) report.bad(q, '沒有時間保底');
      if (leaves(S.endWhen).some((c) => 'win' in c)) {
        if (!task?.win) report.bad(q, `寫了 win，可是 ${ids[i]}（${r}、${how}）是中間段，沒有輸贏，永遠不會成立`);
        else if (guarded(task.win)) report.bad(q, `寫了 win，可是 ${r}（${how}）的任務要守到收場才會贏，永遠不會成立`);
      }
      if (whole && own(S, r) && !file.chains.some((c) => c !== ch && c.steps.some((y) => y.seg === s.seg && y.roles?.includes(r)) && !c.goal)) report.bad(`segments.${S.id}.roles.${r}.goal`, `整條鏈 ${ch.id} 有一套任務，這一份永遠不會用到`);
      if (task?.win && opens(task.win)) report.bad(`${whole ? p : `segments.${S.id}.roles.${r}`}.goal`, `${how} 贏的條件一開場就成立，坐下就按離開也會贏：至少要有一條是要做到的`);
    }
  });
  // 任務、步驟問的段與分隊，這條鏈要有
  const asks = [];
  const put = (w, c) => { for (const l of leaves(c)) asks.push([w, l]); };
  if (whole) {
    for (const k of ['win', 'lose', 'hopeless']) put(`${p}.goal.${key}.${k}`, whole[k]);
    (whole.stars ?? []).forEach((c, i) => put(`${p}.goal.${key}.stars.${i}`, c));
    (whole.partial ?? []).forEach((c, i) => put(`${p}.goal.${key}.partial.${i}`, c.when));
    if (!x) for (const o of whole.orders ?? []) put(`${p}.goal.${key}.orders.${o.id}`, o.when);
  }
  for (const s of ch.steps) put(`${p}.steps.${stepId(s)}.when`, s.when);
  const has = (S, n) => ['player', 'any', 'leader', 'wingman', 'drone'].includes(n) || n[0] === '@' || S.sets?.[n] || S.roles[n] || S.groups.some((g) => g.id === n) || S.rampage?.scale?.some((y) => y.id === n);
  const segs = ch.steps.filter((s) => s.seg).map((s) => seg(s.seg));
  for (const [w, c] of asks) {
    const a = argsOf(c);
    if (a.segment && !segs.some((S) => S.id === a.segment)) { report.bad(w, `要看 ${a.segment} 那一段，鏈 ${ch.id} 沒有它`); continue; }
    if (a.segment) continue;
    for (const n of [a.group ?? [], a.of ?? [], a.target ?? [], a.who ?? []].flat()) if (typeof n === 'string' && !segs.some((S) => has(S, n))) report.bad(w, `點名了 ${n}，可是鏈 ${ch.id} 的每一段都沒有它`);
  }
  every(D, ch, ids, last, whole, own, seg, how, p, report);
}
/** 一開場就成立的：全部都是「守住」類。one 層是 any 時只要有一條就算 */
function opens(c) {
  if (c.any) return c.any.some(opens);
  if (c.all) return c.all.every(opens);
  if (Array.isArray(c.of)) return c.of.filter(opens).length >= c.atLeast;
  return guarded(c) && !['deny-arrival', 'survive-until'].includes(nameOf(c));
}
/** 每一條路線都走一次；不知道成不成立的，兩種都走 */
function every(D, ch, ids, lastStep, whole, own, seg, how, p, report) {
  const renew = (s, trail) => {
    const S = seg(s.seg);
    const kept = new Set([...(S.carry ?? []).map((c) => c.group && (S.roles[c.group]?.shareWith ?? c.group)), ...(S.fresh ?? [])]);
    const names = (X) => [...X.groups.map((g) => g.id), ...Object.keys(X.roles).filter((r) => !X.roles[r].shareWith)];
    for (const id of trail) {
      const B = seg(ch.steps[ids.indexOf(id)]?.seg);
      const l = B ? names(S).filter((n) => !kept.has(n) && names(B).includes(n)) : [];
      if (l.length) report.bad(`segments.${S.id}.fresh`, `${l.join('、')} 在 ${id} 就有了：寫 carry 帶過來，或寫進 fresh 表示故意從新的開始`);
    }
  };
  const go = (from, last, chose, trail) => {
    for (let i = from; i < ids.length; i++) {
      const s = ch.steps[i];
      const w = maybe(s.when, chose);
      if (w === false) continue;
      if (w === null) go(i + 1, last, chose, trail);
      if (s.seg) { renew(s, trail); last = s; trail = [...trail, ids[i]]; continue; }
      const q = s.choices ?? byId(D.transits, s.transit)?.options;
      if (!q) continue;
      for (const o of byId(D.choices, q).options) {
        if (maybe(o.showIf, chose) === false) continue;
        const t = o.effect?.find((e) => e.goto)?.goto;
        go(t === 'end' ? ids.length : t ? ids.indexOf(t) : i + 1, last, { ...chose, [q]: o.id }, [...trail, `${ids[i]}＝${o.id}`]);
      }
      return;
    }
    if (!last) report.bad(p, `路線 ${trail.join(' → ') || '（空的）'} 一段都沒打就結束`);
    else if (!whole) for (const r of last.roles) if (!own(seg(last.seg), r)) report.bad(p, `路線 ${trail.join(' → ')} 停在 ${stepId(last)}，${r}（${how}）沒有任務，沒有人判輸贏`);
  };
  go(0, null, {}, []);
}
