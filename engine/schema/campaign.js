// 查一份戰役檔：先查原文，再把每一種玩法真的展開，展開後的再查一次。
import { makeReport } from './report.js';
import { makeChecker, isObj } from './shape.js';
import { T } from './tables/index.js';
import { picksOf, expand, segsOf, stepId, orderSpots } from './expand.js';
import { gapOf } from './orders.js';
import { checkWhole } from './checks/whole.js';
import { checkGoals } from './checks/goals.js';
import { checkSegment, checkAim } from './checks/segments.js';
import { checkLoadouts, checkOrderPart, checkCalled } from './checks/parts.js';
import { checkRampage, checkTimes } from './checks/rampage.js';
import { checkRoutes } from './checks/routes.js';
import { checkArrivals, noteSlots } from './checks/numbers.js';
import { noteLasting } from './checks/lasting.js';

/** 段的代號，或步驟代號 → 那一段 */
export function segmentFinder(file) {
  const seg = (id) => file.segments?.find?.((s) => s?.id === id);
  return (id) => seg(id) ?? seg(file.chains?.flatMap?.((c) => c?.steps ?? []).find((s) => s && stepId(s) === id)?.seg);
}
/**
 * look：到檔案外面查用的（shape.js 的 has、anchors、tides，加上這幾支，都可以不給）：
 *   unit(代號)　兵器表　　terrain(場景)　地形檔　　classOf(代號)　哪一類；沒給就讀 unit
 *   special　{ exempt: [場次], quiet: [場次] }　准用任務物件的、不做連殺的
 * 回傳 { report, slots, texts, refs }
 */
export function checkCampaign(file, look = {}) {
  const report = makeReport();
  const swap = new Map((Array.isArray(file?.substitutes) ? file.substitutes : []).map((x) => [x?.unit, x?.use]));
  // 有代用的，問的是代用的那一個在不在
  const has = look.has && ((kind, id) => look.has(kind, kind === 'unit' ? swap.get(id) ?? id : id));
  const outside = { ...look, has, segment: isObj(file) ? segmentFinder(file) : undefined };
  const c = makeChecker(report, { ...outside, called: calledIn(file, report, outside) });
  c.object('戰役檔', file, '');
  const slots = [];
  const done = { report, slots, texts: c.texts, refs: c.refs };
  const rules = () => {
    checkWhole(file, report, outside);
    checkGoals(file, report);
    checkRampage(file, report);
    for (const S of file.segments) checkSegment(file, S, report, outside);
    checkRoutes(file, report);
    checkLoadouts(file, report, outside);
    choiceOrders(file, c);
    noteLasting(file, report);
    each(file, report, outside, slots);
  };
  if (!report.count('bad')) rules();
  else {
    // 格式已經有錯：其他規則盡量查，查到一半走不下去就算了，修好會再查
    try { rules(); } catch { report.info('', '格式的錯修好以後，還有別的規則要再查一次'); }
  }
  report.at = '';
  return done;
}
/** 條件裡點名的。格子還沒填好（段、分隊不成樣子）就先不查，那邊已經會講 */
const calledIn = (file, report, look) => (name, a, p, S) => {
  if (![file.segments, file.chains].every(Array.isArray) || !file.segments.every((s) => Array.isArray(s?.groups) && isObj(s.roles)) || !isObj(file.arms)) return;
  checkCalled(file, S, name, a, p, report, look);
};
/** 選項改某一隊的命令：拿到它真的會用到的那一段去查名字、位置、打誰、打哪裡 */
function choiceOrders(file, c) {
  const { report } = c;
  const spots = new Map();
  const put = (q, S) => { if (!spots.has(q)) spots.set(q, new Set()); for (const x of S) spots.get(q).add(x); };
  for (const q of file.choices ?? []) for (const o of q.options) (o.effect ?? []).forEach((e, n) => {
    if (!e.group) return;
    const key = `choices.${q.id}.options.${o.id}.effect.${n}`;
    put(key, []);
    for (const ch of file.chains) ch.steps.forEach((s, i) => {
      if ((s.choices ?? file.transits?.find((t) => t.id === s.transit)?.options) === q.id) put(key, orderSpots(file, ch, i, e.group));
      const S = file.segments.find((x) => x.id === s.seg);
      if (S?.groups.some((g) => g.id === e.group) && S.events?.some((x) => [x.do].flat().some((a) => a.choice === q.id))) put(key, [S]);
    });
    if (!spots.get(key).size) report.bad(`${key}.group`, `這一題後面的段沒有 ${e.group}，改了沒有作用`);
    for (const S of spots.get(key)) c.within(c.scopeOf(S), () => {
      const n0 = report.count('bad');
      c.check(T.order, e.order, `${key}.order`);
      if (report.count('bad') > n0) return;
      checkAim(file, S, S.groups.find((g) => g.id === e.group).side, e.order, `${key}.order`, report);
      checkOrderPart(file, S, e.order, `${key}.order`, report, c.look);
    });
  });
}
/** 展開以後，選項點名的隊被無雙、變化拿掉了：要改命令的那一隊不在只提醒，開場會略過；去找的、放出來的不在就擋 */
function lostOrders(file, D, pick, ch, put) {
  const spots = pick.choices.flatMap(([q, o]) => byId(byId(D.choices, q).options, o).effect.flatMap((e, n) => (e.group ? orderSpots(file, ch, ch.steps.findIndex((s) => (s.choices ?? byId(file.transits, s.transit)?.options) === q), e.group).map((S) => ({ S, e, at: `choices.${q}.options.${o}.effect.${n}` })) : [])));
  for (const S of segsOf(file, ch)) for (const q of asked(S)) for (const o of byId(file.choices, q)?.options ?? []) (o.effect ?? []).forEach((e, n) => spots.push({ S, e, at: `choices.${q}.options.${o.id}.effect.${n}`, fight: true }));
  for (const { S, e, at, fight } of spots) {
    const gap = gapOf(byId(D.segments, S.id), e);
    // 原文就沒有的，前面查原文時說過了；出擊前選的，去找誰已經換進命令，展開以後就查得到
    if (!gap || gapOf(S, e) || (!gap.own && !fight)) continue;
    put(gap.own ? 'warn' : 'bad', at, gap.own ? `沒有 ${gap.id}，選了這一項也不會動它` : `沒有 ${gap.id}，這一項去找它或放它`);
  }
}
const byId = (l, id) => l?.find((x) => x.id === id);
/** 這一段戰鬥中會問哪幾題 */
const asked = (S) => (S.events ?? []).flatMap((x) => [x.do].flat()).map((a) => a.choice).filter(Boolean);
/** 每一種玩法展開以後再查一次 */
function each(file, report, look, slots) {
  const classOf = look.classOf ?? ((u) => look.unit?.(u)?.class);
  const covers = new Map();
  const lost = new Map();
  for (const { label, pick, plain } of picksOf(file)) {
    const { file: D, bad, covers: over } = expand(file, pick);
    for (const x of bad) report.bad(x.path, x.say);
    for (const x of over) covers.set(`${x.path} ${x.by}`, x);
    if (bad.length) continue;
    report.at = `展開 ${label}`;
    const ch = D.chains.find((x) => x.id === pick.chain);
    const c = makeChecker(report, { ...look, segment: segmentFinder(D), called: calledIn(D, report, look) });
    for (const S of segsOf(D, ch)) {
      c.object('段', S, `segments.${S.id}`);
      checkSegment(D, S, report, look);
      const A = S.world?.terrain === 'open-sea' ? S.world.anchors : look.anchors?.(S.world?.terrain)?.anchors;
      checkArrivals(S, report, look, (name) => { const a = A?.[name.slice(1)]; return a?.line ?? (a?.at ? [a.at] : null); });
      if (plain) slots.push({ chain: ch.id, segment: S.id, arms: pick.arms, rampage: pick.rampage, ...noteSlots(D, S, pick.arms, pick.rampage, classOf, report) });
    }
    lostOrders(file, D, pick, ch, (level, path, say) => { const k = `${path} ${say}`; if (!lost.has(k)) lost.set(k, { level, path, say, label }); });
    if (pick.rampage) checkTimes(D, ch, pick.arms, pick.rampage, report);
    report.at = '';
  }
  for (const x of lost.values()) report[x.level](x.path, `展開 ${x.label}：${x.say}`);
  for (const x of covers.values()) report.info(x.path, `${x.by} 蓋掉 ${x.over}`);
}
