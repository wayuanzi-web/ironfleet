// 無雙：倍增的對象、兩種兵器的敵軍要一樣、玩家加強、目標時間和場長上限（規定 31）。
import { members } from './segments.js';
import { countOf } from './numbers.js';
import { rampageArms, pickOf, expand, segsOf, stepId } from '../expand.js';
import { goalOf, taskOf, named } from './goals.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const split = (v, x) => (isObj(v) ? v[`x${x}`] : v);
export const idOf = (x) => x.id ?? (Array.isArray(x.group) ? x.group.join('＋') : x.group);
const playerSides = (S) => new Set(Object.values(S.roles).map((r) => r.side).filter(Boolean));

export function checkRampage(file, report) {
  if (file.rampage.choices && file.rampage.choices.join() !== '2,3') report.bad('rampage.choices', '一定是 [2, 3]');
  for (const S of file.segments) {
    const chains = file.chains.filter((c) => rampageArms(c).length && c.steps.some((s) => s.seg === S.id));
    const p = `segments.${S.id}.rampage`;
    if (!S.rampage) { if (chains.length) report.bad(p, '開無雙走得到這一段，必填'); continue; }
    if (!chains.length) report.warn(p, '寫了，可是開無雙走不到這一段');
    scale(file, S, p, report);
    for (const x of S.rampage.patch ?? []) if (/\.goal(\.|$)/.test(x.set ?? x.add ?? x.remove)) report.bad(`${p}.patch`, '不准改 goal；無雙的任務寫在 goal.rampage');
    const h = S.rampage.byArms?.historic;
    if (!h) { if (chains.some((c) => rampageArms(c).includes('historic'))) report.bad(`${p}.byArms.historic`, '有史實走得到，必填'); continue; }
    if (!h.playerBoost) { if (S.rampage.scale.length) report.bad(`${p}.byArms.historic.playerBoost`, '有敵群倍增就要加強玩家的兵器，必填'); } else if (!(JSON.stringify(h.playerBoost).match(/:\d+(\.\d+)?/g) ?? []).some((x) => +x.slice(1) > 1)) report.bad(`${p}.byArms.historic.playerBoost`, '至少一格要大於 1');
    for (const [i, x] of (h.patch ?? []).entries()) { const t = x.set ?? x.add ?? x.remove; if (!/^roles\.[^.]+\.start(\.|$)/.test(t)) report.bad(`${p}.byArms.historic.patch.${i}`, `史實無雙只准改 roles.<角色>.start，不能改 ${t}（敵軍要和穿越無雙一樣）`); }
    for (const k of Object.keys(h.scale ?? {})) if (!S.rampage.scale.some((x) => idOf(x) === k)) report.bad(`${p}.byArms.historic.scale.${k}`, '沒有這一群');
  }
  for (const c of file.chains) if (rampageArms(c).length && !segsOf(file, c).some((S) => S.rampage?.scale?.length)) report.bad(`chains.${c.id}`, '開無雙走得到，可是沒有一段有倍增的敵群（scale）');
  sameEnemies(file, report);
  for (const c of file.chains) for (const a of rampageArms(c)) onward(c, expand(file, pickOf(c.id, a, 2)).file, report);
}
/**
 * 前段倍增過、又帶進後段的：總數照帶進來的，不再乘。後段也要有進場表接著管（不然多出來的沒有地方放），
 * 而且一筆管的隊要和前段一樣，第幾個是誰才對得上
 */
function onward(ch, file, report) {
  const seg = (s) => file.segments.find((S) => S.id === s.seg);
  const lineOf = (S, g) => S.rampage?.scale?.find((x) => members(S, x.group).includes(g));
  ch.steps.forEach((s, i) => {
    const S = seg(s);
    for (const c of S?.carry ?? []) {
      const [g] = c.group ? members(S, c.group) : [];
      const G = S.groups.find((x) => x.id === g);
      if (!G) continue;
      for (const from of ch.steps.slice(0, i).filter((x) => stepId(x) === c.from || x.seg === c.from)) {
        const B = seg(from);
        const src = B && members(B, c.group);
        const was = src && lineOf(B, src[0]);
        if (!was) continue;
        const p = `segments.${S.id}.rampage.scale`;
        const now = lineOf(S, g);
        if (!now) { report.bad(p, `${g} 在 ${B.id} 倍增過又帶過來，這一段也要有一筆管它（總數照帶進來的，不會再乘）`); continue; }
        const [a, b] = [members(B, was.group), members(S, now.group)];
        const same = a.length === b.length && a.every((x) => b.includes(x));
        if (!same && (b.length > 1 || was.queue?.length)) report.bad(`${p}.${idOf(now)}`, `${g} 在 ${B.id} 倍增過又帶過來，這一筆管的隊要和 ${B.id} 那一筆一樣（${a.join('、')}）${was.queue?.length ? '' : '，或只管它一隊'}`);
        const n = src.reduce((k, x) => k + countOf(B.groups.find((y) => y.id === x) ?? { count: 0 }), 0);
        if (typeof G.count !== 'object' && src.every((x) => typeof B.groups.find((y) => y.id === x)?.count !== 'object') && countOf(G) !== n) report.bad(`segments.${S.id}.groups.${g}.count`, `${g} 在 ${B.id} 是 ${n} 個、倍增過又帶過來，這一段也要寫 ${n} 個`);
      }
    }
  });
}
function scale(file, S, p, report) {
  const mine = playerSides(S);
  const foe = (g) => file.relations.some(([a, b, k]) => k === 'enemy' && ((g.side === a && mine.has(b)) || (g.side === b && mine.has(a))));
  const added = (S.rampage.patch ?? []).filter((x) => x.add === 'groups').map((x) => x.item);
  // 任務直接點它的名字、而且只有一個，就是主要目標；點的是一整群（集合、清單）的不算
  const goals = [...file.chains.filter((c) => c.goal && c.steps.some((s) => s.seg === S.id)).map((c) => c.goal), ...Object.keys(S.roles).map((r) => goalOf(S, r))];
  const mains = new Set(goals.flatMap((G) => named(isObj(G?.rampage) ? G.rampage.win ?? G.common?.win : null, true)).filter((g) => !S.sets?.[g]));
  const tough = new Set(members(S, S.rampage.mainTough?.group));
  for (const g of tough) if (!S.groups.some((x) => x.id === g)) report.bad(`${p}.mainTough.group`, `沒有分隊 ${g}`);
  const seen = new Map();
  for (const x of S.rampage.scale) {
    const q = `${p}.scale.${idOf(x)}`;
    for (const g of members(S, x.group)) {
      const G = [...S.groups, ...added].find((y) => y.id === g);
      if (!G) { report.bad(q, `沒有分隊 ${g}`); continue; }
      if (!foe(G)) report.bad(q, `${g} 不是敵方，不能倍增`);
      if (seen.has(g)) report.bad(q, `${g} 已經在 ${seen.get(g)} 那一群`);
      seen.set(g, idOf(x));
      // 單獨一個的主要目標變成好幾個，任務就變了；本來就是一大群的不算
      if (!x.allowMain && (tough.has(g) || (mains.has(g) && (G.count ?? 1) === 1))) report.bad(`${q}.allowMain`, `${g} 是主要目標，要倍增就要在這裡寫一句為什麼（語言檔代號）`);
    }
    if (x.launchFrom && !S.groups.some((g) => members(S, x.launchFrom).includes(g.id))) report.bad(`${q}.launchFrom`, `沒有分隊 ${x.launchFrom}`);
  }
}
/** 史實無雙與穿越無雙各走哪些段，配成一對一對：同一段走兩種兵器的自己和自己比；各走各的鏈，同一個角色的第幾段對第幾段 */
function pairs(file) {
  const out = new Map();
  const put = (h, b, hs, bs) => { const k = `${hs} ${bs}`; if (!out.has(k)) out.set(k, { h, b, hs, bs }); };
  const segs = (c) => c.steps.filter((s) => s.seg);
  const open = file.chains.filter((c) => rampageArms(c).length);
  const has = (a) => open.filter((c) => rampageArms(c).includes(a));
  for (const S of file.segments) {
    const [h, b] = ['historic', 'breakthrough'].map((a) => has(a).find((c) => segs(c).some((s) => s.seg === S.id)));
    if (h && b) put(h, b, S.id, S.id);
  }
  const lost = [];
  for (const h of has('historic').filter((c) => !c.part && !rampageArms(c).includes('breakthrough'))) for (const b of has('breakthrough').filter((c) => !c.part && c.scene === h.scene && !rampageArms(c).includes('historic'))) {
    const [x, y] = [segs(h), segs(b)];
    if (!x[0].roles?.some((r) => y[0].roles?.includes(r))) continue;
    if (x.length !== y.length) { lost.push([h, x.length, b, y.length]); continue; }
    x.forEach((s, i) => put(h, b, s.seg, y[i].seg));
  }
  return { pairs: [...out.values()], lost };
}
/** 展開以後逐群比：史實無雙和穿越無雙的敵友要一模一樣 */
function sameEnemies(file, report) {
  const all = pairs(file);
  for (const [h, n, b, m] of all.lost) report.bad(`chains.${h.id}`, `史實無雙和穿越無雙的敵友要一樣，可是這條走 ${n} 段、${b.id} 走 ${m} 段，對不起來；無雙的段數要相同`);
  const modern = new Set(Object.values(file.arms.breakthrough.units).filter((u) => !Object.values(file.arms.historic?.units ?? {}).includes(u)));
  for (const { h: hc, b: bc, hs, bs } of all.pairs) {
    const [h, b] = [[hc, 'historic', hs], [bc, 'breakthrough', bs]].map(([c, a, id]) => expand(file, pickOf(c.id, a, 2)).file.segments.find((s) => s.id === id));
    if (!h || !b) continue;
    const p = `segments.${hs}`;
    const at = hs === bs ? '' : `（史實走 ${hs}，穿越走 ${bs}）`;
    const same = (x, y, q, what) => {
      for (const id of new Set([...x.keys(), ...y.keys()])) if (!x.has(id) || !y.has(id)) report.bad(`${q}.${id}`, `史實無雙和穿越無雙的敵友要一樣：只有${x.has(id) ? '史實' : '穿越'}無雙有這一群${at}`); else what(x.get(id), y.get(id), `${q}.${id}`);
    };
    const groups = (S) => new Map(S.groups.map((g) => [g.id, g]));
    same(groups(h), groups(b), `${p}.groups`, (x, y, q) => {
      for (const k of ['side', 'unit', 'count', 'initial', 'order', 'loadout', 'presence', 'enter']) if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) report.bad(`${q}.${k}`, `史實無雙和穿越無雙不一樣；敵友的機型、數量、狀態、命令要相同${at}`);
    });
    // 變幾倍是乘在底數上：底數、哪幾群會變多，也要一樣
    if (hs !== bs && h.rampage && b.rampage) {
      const scale = (S) => new Map(S.rampage.scale.map((s) => [idOf(s), { base: s.base ?? members(S, s.group).reduce((n, g) => n + countOf(S.groups.find((x) => x.id === g) ?? { count: 0 }), 0), who: members(S, s.group).sort().join('、') }]));
      same(scale(h), scale(b), `${p}.rampage.scale`, (x, y, q) => { if (x.base !== y.base || x.who !== y.who) report.bad(q, `史實無雙和穿越無雙倍增的底數或對象不一樣：${x.who} ${x.base}、${y.who} ${y.base}${at}`); });
      if (JSON.stringify(h.rampage.mainTough) !== JSON.stringify(b.rampage.mainTough)) report.bad(`${p}.rampage.mainTough`, `史實無雙和穿越無雙的主要目標加硬要一樣${at}`);
    }
    // 史實的單位清單裡不可以混進只有穿越才用的兵器
    for (const g of h.groups) if (modern.has(g.unit)) report.bad(`${p}.groups.${g.id}.unit`, `${g.unit} 是穿越才有的兵器，史實（開無雙也一樣）不可以出現`);
  }
}

/** 整場與段的時間，換好這一種的乘數。goalSec＝第三顆星那種「幾秒內贏」；沒寫是 null */
export function timesOf(file, S, ch, arms, x) {
  const [R, r] = [file.rampage, S.rampage ?? {}];
  const h = arms === 'historic' ? r.byArms?.historic : null;
  const land = segsOf(file, ch).some((s) => s.play === 'landing');
  const scale = (arms === 'historic' ? h?.timeScale ?? R.byArms?.historic?.timeScale ?? 1.5 : 1)
    * (x === 3 ? h?.x3TimeScale ?? (arms === 'historic' ? R.byArms?.historic?.x3TimeScale : undefined) ?? r.x3TimeScale ?? R.x3TimeScale ?? 1.5 : 1);
  return { scale, cap: r.timeCapSec ?? R.timeCapSec ?? (land ? 660 : 540), failAfter: split(r.failAfterSec ?? R.failAfterSec ?? (land ? 720 : 600), x) };
}
export function checkTimes(file, ch, arms, x, report) {
  for (const S of segsOf(file, ch)) {
    if (!S.rampage) continue;
    const t = timesOf(file, S, ch, arms, x);
    for (const r of ch.steps.filter((s) => s.seg === S.id).flatMap((s) => s.roles)) {
      const g = taskOf(file, S, ch.goal ?? goalOf(S, r), 'rampage', r);
      for (const s of g?.stars ?? []) {
        if (!s.win?.within) continue;
        const sec = Math.round(Math.min(t.cap, s.win.within * t.scale));
        if (t.failAfter <= sec) report.bad(`segments.${S.id}.rampage.failAfterSec`, `場長上限 ${t.failAfter} 秒要比目標時間 ${sec} 秒長`);
      }
    }
  }
}
