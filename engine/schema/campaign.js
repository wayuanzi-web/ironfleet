// 查一份戰役檔：先查原文，再把每一種玩法真的展開，展開後的再查一次。
import { makeReport } from './report.js';
import { makeChecker, isObj } from './shape.js';
import { picksOf, expand, segsOf, stepId } from './expand.js';
import { checkWhole } from './checks/whole.js';
import { checkGoals } from './checks/goals.js';
import { checkSegment } from './checks/segments.js';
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
  const c = makeChecker(report, outside);
  c.object('戰役檔', file, '');
  const slots = [];
  const done = { report, slots, texts: c.texts, refs: c.refs };
  const rules = () => {
    checkWhole(file, report, outside);
    checkGoals(file, report);
    checkRampage(file, report);
    for (const S of file.segments) checkSegment(file, S, report, outside);
    checkRoutes(file, report);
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
/** 每一種玩法展開以後再查一次 */
function each(file, report, look, slots) {
  const classOf = look.classOf ?? ((u) => look.unit?.(u)?.class);
  const covers = new Map();
  for (const { label, pick, plain } of picksOf(file)) {
    const { file: D, bad, covers: over } = expand(file, pick);
    for (const x of bad) report.bad(x.path, x.say);
    for (const x of over) covers.set(`${x.path} ${x.by}`, x);
    if (bad.length) continue;
    report.at = `展開 ${label}`;
    const ch = D.chains.find((x) => x.id === pick.chain);
    const c = makeChecker(report, { ...look, segment: segmentFinder(D) });
    for (const S of segsOf(D, ch)) {
      c.object('段', S, `segments.${S.id}`);
      checkSegment(D, S, report, look);
      const A = S.world?.terrain === 'open-sea' ? S.world.anchors : look.anchors?.(S.world?.terrain)?.anchors;
      checkArrivals(S, report, look, (name) => { const a = A?.[name.slice(1)]; return a?.line ?? (a?.at ? [a.at] : null); });
      if (plain) slots.push({ chain: ch.id, segment: S.id, arms: pick.arms, rampage: pick.rampage, ...noteSlots(D, S, pick.arms, pick.rampage, classOf, report) });
    }
    if (pick.rampage) checkTimes(D, ch, pick.arms, pick.rampage, report);
    report.at = '';
  }
  for (const x of covers.values()) report.info(x.path, `${x.by} 蓋掉 ${x.over}`);
}
