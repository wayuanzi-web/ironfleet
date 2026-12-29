// 查一份戰役檔：先查原文，再把每一種玩法真的展開，展開後的再查一次。
import { makeReport } from './report.js';
import { makeChecker, isObj, scopeOf } from './shape.js';
import { T } from './tables/index.js';
import { combosOf, picksOf, pickOf, expand, segsOf, orderSpots } from './expand.js';
import { checkWhole } from './checks/whole.js';
import { checkGoals } from './checks/goals.js';
import { checkSegment, checkAim } from './checks/segments.js';
import { checkLoadouts, checkOrderPart, checkCalled } from './checks/parts.js';
import { checkRampage, checkTimes } from './checks/rampage.js';
import { checkRoutes } from './checks/routes.js';
import { checkArrivals, noteSlots } from './checks/numbers.js';
import { noteLasting } from './checks/lasting.js';
import { checkChain, gapOf, segmentFinder, settle } from './settle.js';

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
/** 戰鬥中才問的選項，展開以後點名的隊不在了：要改命令的那一隊不在只提醒，開場會略過；去找的、放出來的不在就擋 */
function lostInFight(file, D, ch, put) {
  for (const S of segsOf(file, ch)) for (const q of asked(S)) for (const o of byId(file.choices, q)?.options ?? []) (o.effect ?? []).forEach((e, n) => {
    const now = byId(D.segments, S.id);
    const gap = now && gapOf(now, e);
    // 原文就沒有的，前面查原文時說過了
    if (!gap || gapOf(S, e)) return;
    put(gap.own ? 'warn' : 'bad', `choices.${q}.options.${o.id}.effect.${n}`, gap.own ? `沒有 ${gap.name}，選了這一項也不會動它` : `沒有 ${gap.name}，這一項去找它或放它`);
  });
}
const byId = (l, id) => l?.find((x) => x.id === id);
/** 這一段戰鬥中會問哪幾題 */
const asked = (S) => (S.events ?? []).flatMap((x) => [x.do].flat()).map((a) => a.choice).filter(Boolean);
/** 一種玩法另外加的那一樣是什麼：同一個抽籤、同一題、同一種只會有一個 */
const slotOf = (file, { pick }) => {
  const [v] = pick.variants;
  const [c] = pick.choices;
  return v ? `variant ${byId(file.variants, v).set ?? v}` : pick.challenges.length ? `card ${pick.challenges[0]}` : c ? `choice ${c[0]}` : pick.order ? 'order' : 'difficulty';
};
/**
 * 兩樣疊在一起：一樣拿掉了一隊，另一樣還去找它。開場會退回前一個有效的（settle.js），這裡先說出來；
 * 過關條件點了它的名、或沒有前一個可以退的，要擋。沒有拿掉東西的不用配對。
 */
function pairs(file) {
  const out = [];
  const all = picksOf(file);
  for (const ch of file.chains) for (const [arms, x] of combosOf(ch, file.rampage?.choices)) {
    const mine = all.filter(({ plain, pick }) => !plain && pick.chain === ch.id && pick.arms === arms && pick.rampage === x);
    const namesOf = (pick) => segsOf(expand(file, pick).file, ch).map((S) => scopeOf(S)).flatMap((s, i) => [...s.names, ...s.events].map((n) => `${i} ${n}`));
    const base = namesOf(pickOf(ch.id, arms, x));
    const less = mine.filter((m) => { const now = new Set(namesOf(m.pick)); return base.some((n) => !now.has(n)); });
    less.forEach((a) => mine.forEach((b) => {
      if (a === b || slotOf(file, a) === slotOf(file, b) || (less.includes(b) && less.indexOf(b) < less.indexOf(a))) return;
      const both = { ...a.pick, variants: [...a.pick.variants, ...b.pick.variants], challenges: [...a.pick.challenges, ...b.pick.challenges], choices: [...a.pick.choices, ...b.pick.choices], order: a.pick.order ?? b.pick.order, difficulty: a.pick.difficulty === 'normal' ? b.pick.difficulty : a.pick.difficulty };
      const label = `${a.label}＋${b.label.split('・').slice(2).join('・')}`;
      for (const y of settle(file, both).skipped) {
        const goal = y.back || /\.goal\./.test(y.spot ?? '');
        const say = goal ? `${y.say}：${y.spot} 沒有它就不能玩，兩樣碰在一起時要各自寫好` : `${y.say}，開場會略過這一筆`;
        if (!out.some((z) => z.path === y.path && z.say === say)) out.push({ level: goal ? 'bad' : y.spot ? 'warn' : 'info', path: y.path, say, label });
      }
    }));
  }
  return out;
}
/** 每一種玩法展開以後再查一次 */
function each(file, report, look, slots) {
  const classOf = look.classOf ?? ((u) => look.unit?.(u)?.class);
  const covers = new Map();
  const lost = new Map();
  for (const { label, pick, plain } of picksOf(file)) {
    const { file: D, bad, covers: over, lost: gone } = expand(file, pick);
    const put = (level, path, say) => { const k = `${path} ${say}`; if (!lost.has(k)) lost.set(k, { level, path, say, label }); };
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
    checkChain(D, ch, c);
    for (const x of gone) put('warn', x.path, `沒有 ${x.name}，這一筆不會動它`);
    lostInFight(file, D, ch, put);
    if (pick.rampage) checkTimes(D, ch, pick.arms, pick.rampage, report);
    report.at = '';
  }
  // 展開就已經有錯的，兩兩疊起來也會錯，先不看
  if (!report.count('bad')) for (const x of pairs(file)) lost.set(`${x.path} ${x.say}`, x);
  for (const x of lost.values()) report[x.level](x.path, `展開 ${x.label}：${x.say}`);
  for (const x of covers.values()) report.info(x.path, `${x.by} 蓋掉 ${x.over}`);
}
