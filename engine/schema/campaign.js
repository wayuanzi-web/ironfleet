// 查一份戰役檔：先查原文，再把每一種玩法真的展開，展開後的再查一次。
import { makeReport } from './report.js';
import { makeChecker, isObj, scopeOf } from './shape.js';
import { T } from './tables/index.js';
import { combosOf, picksOf, pickOf, expand, layersOf, segsOf, orderSpots } from './expand.js';
import { pathOf, touches } from './patch.js';
import { checkWhole } from './checks/whole.js';
import { checkGoals } from './checks/goals.js';
import { checkSegment, checkAim } from './checks/segments.js';
import { checkLoadouts, checkOrderPart, checkCalled } from './checks/parts.js';
import { checkRampage, checkTimes } from './checks/rampage.js';
import { checkRoutes } from './checks/routes.js';
import { checkArrivals, noteSlots } from './checks/numbers.js';
import { noteLasting } from './checks/lasting.js';
import { checkFoes, checkUntouched } from './checks/untouched.js';
import { checkClouds, checkPicked, noteClouds } from './checks/weather.js';
import { checkBound, checkFleet } from './checks/fleet.js';
import { fitsPlay, groupOf, isPicked } from './variants.js';
import { checkChain, gapOf, hiddenBy, sceneOf, segmentFinder, settle } from './settle.js';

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
    checkPicked(file, report);
    checkGoals(file, report);
    checkRampage(file, report);
    for (const S of file.segments) checkSegment(file, S, report, outside);
    bounds(file, report);
    checkLimits(file, report);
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
/** 指定打法改目的地的，每一個用得到它的段都看 */
function bounds(file, report) {
  const see = (S, G, p) => { for (const k of ['common', 'historic', 'breakthrough']) if (isObj(G?.[k])) checkBound(S, G[k].orders, `${p}.${k}.orders`, report); };
  for (const S of file.segments) for (const [r, R] of Object.entries(S.roles)) if (isObj(R.goal)) see(S, R.goal, `segments.${S.id}.roles.${r}.goal`);
  for (const ch of file.chains) if (isObj(ch.goal)) for (const S of segsOf(file, ch)) see(S, ch.goal, `chains.${ch.id}.goal`);
}
/** 變化限定了玩法：一種都用不到的擋；某種玩法整組都沒得抽的只列出 */
function checkLimits(file, report) {
  const plays = file.chains.flatMap((ch) => combosOf(ch, file.rampage?.choices));
  const all = file.variants ?? [];
  for (const v of all) if (!plays.some(([a, x]) => fitsPlay(v, a, x))) report.bad(`variants.${v.id}`, 'arms、rampage 寫的玩法，這一場一種都沒有，永遠抽不到');
  for (const g of new Set(all.map(groupOf))) {
    const mine = all.filter((v) => groupOf(v) === g);
    const none = [...new Set(plays.filter(([a, x]) => !mine.some((v) => fitsPlay(v, a, x))).map(([a, x]) => `${a}${x ? ` ×${x}` : ''}`))];
    if (none.length && none.length < new Set(plays.map(([a, x]) => `${a}${x}`)).size) report.info(`variants.${mine[0].id}`, `${g} 這一組在 ${none.join('、')} 一個都不抽，照檔案原文`);
  }
}
/** 戰鬥中才問的選項，展開以後點名的隊、接點不在了：要改命令的那一隊不在、選項因此不出現，只提醒；去找的、放出來的不在就擋 */
function lostInFight(file, D, ch, put, look) {
  for (const S of segsOf(file, ch)) for (const q of asked(S)) for (const o of byId(file.choices, q)?.options ?? []) {
    const now = byId(D.segments, S.id);
    if (!now) continue;
    const at = `choices.${q}.options.${o.id}`;
    // 原文就有的錯，前面查原文時說過了
    const hidden = hiddenBy(now, o, look);
    if (hidden && !hiddenBy(S, o, look)) put('warn', `${at}.showIf`, `${hidden.say}，這個選項不會出現`);
    (o.effect ?? []).forEach((e, n) => {
      const gap = gapOf(now, e, look);
      if (!gap || gapOf(S, e, look)) return;
      put(gap.own ? 'warn' : 'bad', `${at}.effect.${n}`, gap.own ? `沒有 ${gap.name}，選了這一項也不會動它` : gap.name === undefined ? gap.say : `沒有 ${gap.name}，這一項去找它或放它`);
    });
  }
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
 * 兩樣疊在一起：各自都對，合起來有錯（一樣拿掉了一隊，另一樣還去找它）。開場會退回前一個有效的（settle.js），這裡先說出來。
 * 要擋的：過關條件點了它的名、沒有前一個可以退的。組開場組到一半才發現的，tools/check/format/tryout.js 真的組一次去看。
 * 只配碰得到的：有一樣讓什麼不見了，或兩樣改到同一隊、同一件事。
 */
function pairs(file, look, all) {
  const out = [];
  const moved = JSON.stringify(file.segments).match(/"offset"|"aheadM"/);
  for (const { label, pick } of mixesOf(file)) {
    const { file: D, skipped } = settle(file, pick, { look });
    // 兩樣疊起來以後，艦隊還站得開、走得到
    if (moved) {
      const r = makeReport();
      for (const S of segsOf(D, byId(D.chains, pick.chain))) checkFleet(S, all, r);
      for (const x of r.list) if (x.level === 'bad' && !out.some((z) => z.path === x.path && z.say === x.say)) out.push({ ...x, label });
    }
    for (const y of skipped) {
      const must = y.back || /\.goal\./.test(y.spot ?? '');
      const say = must ? `${y.say}：${y.spot} 沒有它就不能玩，兩樣碰在一起時要各自寫好` : `${y.say}，開場會略過這一筆`;
      if (!out.some((z) => z.path === y.path && z.say === say)) out.push({ level: must ? 'bad' : y.spot ? 'warn' : 'info', path: y.path, say, label });
    }
  }
  return out;
}
/** 兩樣疊在一起、可能互相影響的每一種 */
export function* mixesOf(file) {
  const all = picksOf(file);
  for (const ch of file.chains) for (const [arms, x] of combosOf(ch, file.rampage?.choices)) {
    const mine = all.filter(({ plain, pair, pick }) => !plain && !pair && pick.chain === ch.id && pick.arms === arms && pick.rampage === x);
    const base = haves(expand(file, pickOf(ch.id, arms, x)).file, ch);
    const less = mine.filter((m) => { const now = new Set(haves(expand(file, m.pick).file, ch)); return base.some((n) => !now.has(n)); });
    const spots = new Map(mine.map((m) => [m, spotsOf(file, m.pick)]));
    for (const [i, a] of mine.entries()) for (const b of mine.slice(i + 1)) {
      if (slotOf(file, a) === slotOf(file, b)) continue;
      if (!less.includes(a) && !less.includes(b) && !spots.get(a).some((p) => spots.get(b).some((q) => touches(p, q)))) continue;
      yield {
        label: `${a.label}＋${b.label.split('・').slice(2).join('・')}`,
        pick: { ...a.pick, variants: [...a.pick.variants, ...b.pick.variants], challenges: [...a.pick.challenges, ...b.pick.challenges], choices: [...a.pick.choices, ...b.pick.choices], order: a.pick.order ?? b.pick.order, difficulty: a.pick.difficulty === 'normal' ? b.pick.difficulty : a.pick.difficulty },
      };
    }
  }
}
/** 這一份裡別人靠得到的東西：場景、隊（哪一方、怎麼進場、在哪）、角色、集合、事件、接點、走廊。少了或換了一樣，靠它的就可能壞 */
const haves = (D, ch) => segsOf(D, ch).flatMap((S) => {
  const s = scopeOf(S);
  return [
    `場景 ${s.terrain}`, ...s.names, ...[...s.events].map((e) => `事件 ${e}`), ...Object.keys(S.world?.anchors ?? {}).map((a) => `@${a}`),
    ...S.groups.map((g) => `${g.id} ${g.side} ${g.enter} ${g.at !== undefined || g.offset !== undefined}`), ...Object.entries(S.roles).map(([r, R]) => `${r} ${R.side}`),
    ...Object.entries(S.sets ?? {}).flatMap(([k, l]) => l.map((n) => `${k} ${n}`)), ...(S.lanes ?? []).flatMap((l) => l.waves.map((w) => `走廊 ${w.group}`)),
  ].map((n) => `${S.id} ${n}`);
});
/** 這一種玩法另外加的，改到哪幾隊、哪幾件事 */
const spotsOf = (file, pick) => layersOf(file, pick).filter((l) => !l.own).flatMap((l) => l.patch.map((x) => `${l.base}${pathOf(x)}`.split('.').slice(0, 4).join('.')));
/** 每一條鏈都還在，都走得下去 */
const whole = (file, D) => Array.isArray(D.chains) && file.chains.every((o) => {
  const ch = D.chains.find((x) => x?.id === o.id);
  return ch && Array.isArray(ch.steps) && ch.steps.every((s) => s && typeof s === 'object') && ch.arms && typeof ch.arms === 'object';
});
/** 把鏈弄壞的是哪一筆：少了它就好的那一筆；不只一筆的，說那一層 */
function breaker(file, pick) {
  const layers = layersOf(file, pick);
  const keys = layers.flatMap((l) => l.patch.map((x, n) => `${l.name}.${x?.n ?? n}`));
  return keys.find((k) => whole(file, expand(file, pick, new Set([k])).file)) ?? layers.at(-1)?.name ?? '';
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
    if (!whole(file, D)) { report.bad(breaker(file, pick), `這一筆把整條鏈，或鏈的步驟、兵器拿掉或寫壞了，這一場走不下去`); continue; }
    report.at = `展開 ${label}`;
    const rest = () => {
      const ch = D.chains.find((x) => x.id === pick.chain);
      const c = makeChecker(report, { ...look, segment: segmentFinder(D), called: calledIn(D, report, look) });
      for (const S of segsOf(D, ch)) {
        c.object('段', S, `segments.${S.id}`);
        checkSegment(D, S, report, look);
        checkFleet(S, look, report);
        const A = S.world?.terrain === 'open-sea' ? S.world.anchors : look.anchors?.(S.world?.terrain)?.anchors;
        checkArrivals(S, report, look, (name) => { const a = A?.[name.slice(1)]; return a?.line ?? (a?.at ? [a.at] : null); });
        if (plain) slots.push({ chain: ch.id, segment: S.id, arms: pick.arms, rampage: pick.rampage, ...noteSlots(D, S, pick.arms, pick.rampage, classOf, report) });
      }
      checkChain(D, ch, c);
      if (plain) noteClouds(D, ch, pick, look, (path, say) => put('warn', path, say));
      for (const id of pick.variants) {
        const v = byId(file.variants, id);
        // 只給一種兵器的：兩種兵器的敵人要一樣多
        const alone = v.arms && new Set(v.arms).size === 1;
        if (!isPicked(v) && !alone) continue;
        const { file: before } = expand(file, { ...pick, variants: pick.variants.filter((v) => v !== id) });
        const o = byId(before.chains, pick.chain);
        if (alone) checkFoes(before, D, o, pick, id, look, report);
        if (!isPicked(v)) continue;
        checkUntouched(before, D, o, pick, id, look, report);
        checkClouds(before, D, o, pick, id, look, report);
      }
      for (const x of gone) put('warn', x.path, `沒有 ${x.name}，這一筆不會動它`);
      lostInFight(file, D, ch, put, sceneOf(look));
      if (pick.rampage) checkTimes(D, ch, pick.arms, pick.rampage, report);
    };
    // 展開以後少了必填的格子：已經講了，後面看不下去就算了。沒有錯還壞掉，是檢查自己寫錯，照樣丟出去
    try { rest(); } catch (e) { if (!report.count('bad')) throw e; }
    report.at = '';
  }
  // 展開就已經有錯的，兩兩疊起來也會錯，先不看
  if (!report.count('bad')) for (const x of pairs(file, sceneOf(look), look)) lost.set(`${x.path} ${x.say}`, x);
  for (const x of lost.values()) report[x.level](x.path, `展開 ${x.label}：${x.say}`);
  for (const x of covers.values()) report.info(x.path, `${x.by} 蓋掉 ${x.over}`);
}
