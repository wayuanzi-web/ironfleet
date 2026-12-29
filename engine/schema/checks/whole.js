// 整份戰役檔：場次、兵器、狀態、代用、遊戲加的、鎖住的場的特例（規定 31、規定 27）。
import { rampageArms, segsOf, stepId } from '../expand.js';
import { goalOf, mainTargets } from './goals.js';

const byId = (l, id) => l?.find((x) => x.id === id);
const FAKE = /^_fake\./;

export function checkWhole(file, report, look = {}) {
  const { arms } = file;
  const fiction = file.fictional || file.chains.every((c) => c.fictional);
  if (!arms.historic && !fiction) report.bad('arms.historic', '不是假想（fictional）的場一定要有史實');
  if (arms.historic && !file.scaleNote?.length) report.bad('scaleNote', '有史實的場至少寫一筆「遊戲改了什麼」；真的沒改寫 {"kind": "none"}');
  if (arms.breakthrough.loadouts) report.bad('arms.breakthrough.loadouts', '穿越不准限制掛載，只能寫 recommend');
  if (!file.sides.some((s) => s.playable)) report.bad('sides', '至少一方要 "playable": true');
  for (const [i, [a, b]] of file.relations.entries()) {
    for (const x of [a, b]) if (!byId(file.sides, x)) report.bad(`relations.${i}`, `沒有陣營 ${x}`);
    if (file.relations.slice(0, i).some(([x, y]) => (x === a && y === b) || (x === b && y === a))) report.bad(`relations.${i}`, `${a} 和 ${b} 前面寫過了，每一對只寫一次`);
  }
  for (const s of new Set((file.variants ?? []).filter((v) => v.by !== 'player').map((v) => v.set ?? v.id))) {
    const all = file.variants.filter((v) => (v.set ?? v.id) === s);
    if (all.every((v) => v.weight === 0)) report.warn(`variants.${all[0].id}.weight`, `${all.map((v) => v.id).join('、')} 的權重全是 0，永遠抽不到`);
  }
  // 場次特例由外面給：哪幾場准有不補的任務物件、哪幾場不准連殺
  const scenes = [...new Set(file.chains.map((c) => c.scene))];
  const { exempt = [], quiet = [] } = look.special ?? {};
  if (file.rampage.exempt?.length && !FAKE.test(file.id) && !scenes.every((s) => exempt.includes(s))) report.bad('rampage.exempt', `不補的任務物件只准用在 ${exempt.join('、') || '指定的場次'}`);
  if (scenes.some((s) => quiet.includes(s)) && file.rampage.combo !== false) report.bad('rampage.combo', '這個場次不做連殺，要寫 false');
  // 預選
  const d = file.defaults;
  if (d) {
    const ch = byId(file.chains, d.chain);
    if (!ch) report.bad('defaults.chain', `沒有鏈 ${d.chain}`);
    else {
      if (!ch.steps.find((s) => s.seg)?.roles?.includes(d.role)) report.bad('defaults.role', `鏈 ${ch.id} 的第一段選不到 ${d.role}`);
      if (!(d.rampage ? rampageArms(ch) : ch.arms).includes(d.arms)) report.bad('defaults.arms', `鏈 ${ch.id} 走不到 ${d.arms}`);
    }
  }
  for (const s of scenes) {
    const cs = file.chains.filter((c) => c.scene === s);
    const all = new Set(cs.flatMap((c) => [...c.arms, ...rampageArms(c)]));
    if (!cs.some((c) => c.arms.includes('breakthrough'))) report.bad(`chains（${s}）`, '這個場次沒有穿越走得到的鏈');
    if (arms.historic && !all.has('historic') && !cs.every((c) => c.fictional)) report.bad(`chains（${s}）`, '這個場次沒有史實走得到的鏈，也沒有標假想');
    for (const a of all) {
      if (!arms[a]) report.bad(`arms.${a}`, `鏈用得到 ${a}，這裡沒寫`);
      if (!file.status[s]?.[a]) report.bad(`status.${s}.${a}`, '這個場次走得到這一種兵器，缺一格');
      if (!cs.some((c) => rampageArms(c).includes(a))) report.bad(`chains（${s}）`, `${a} 沒有無雙走得到的鏈（每一種兵器都要能開無雙）`);
      if (!cs.some((c) => c.arms.includes(a))) report.warn(`chains（${s}）`, `${a} 只有開無雙才走得到`);
      if (file.status[s]?.[a] === 'done') {
        const roles = new Set(cs.filter((c) => c.arms.includes(a)).flatMap((c) => c.steps.flatMap((x) => x.roles ?? [])));
        if (roles.size && [...roles].every((r) => arms[a]?.wip?.includes(r))) report.bad(`status.${s}.${a}`, '全部角色都還在製作中（wip），不能標 done');
      }
    }
    for (const a of Object.keys(file.status[s] ?? {})) if (!all.has(a)) report.bad(`status.${s}.${a}`, '這個場次走不到這一種兵器');
    // 一格成績只能對到一條鏈
    const keys = new Map();
    for (const c of cs) if (!c.part) for (const st of c.steps) for (const r of st.roles ?? []) for (const [a, x] of [...c.arms.map((y) => [y, 'r0']), ...rampageArms(c).map((y) => [y, 'r2、r3'])]) {
      const k = `${r}／${a}／${x}`;
      keys.set(k, (keys.get(k) ?? new Set()).add(c.id));
    }
    for (const [k, set] of keys) if (set.size > 1) report.bad(`chains（${s}）`, `成績 ${k} 有兩條鏈會寫：${[...set].join('、')}；其中一條要標 part`);
  }
  for (const s of Object.keys(file.status)) if (!scenes.includes(s)) report.bad(`status.${s}`, '沒有這個場次');
  // 每一種兵器的角色
  for (const a of ['historic', 'breakthrough']) for (const k of ['loadouts', 'recommend', 'wip']) {
    const v = arms[a]?.[k];
    for (const r of Array.isArray(v) ? v : Object.keys(v ?? {})) if (!arms[a].units[r]) report.bad(`arms.${a}.${k}`, `units 裡沒有角色 ${r}`);
  }
  // 無雙加的東西、代用、沉沒參數指到的在不在
  const groups = new Map(file.segments.flatMap((S) => [...S.groups, ...(S.rampage?.patch ?? []).map((x) => x.item).filter((x) => x?.unit)].map((g) => [g.id, g])));
  const events = new Set(file.segments.flatMap((S) => (S.events ?? []).map((e) => e.id)));
  for (const x of file.gameAdded ?? []) if (!groups.has(x.id) && !events.has(x.id) && !byId(file.transits, x.id)) report.bad(`gameAdded.${x.id}`, '找不到這個分隊、事件或航程');
  for (const k of ['historic', 'breakthrough', 'rampage']) for (const g of Object.keys(file.sinkTuning?.[k] ?? {})) {
    const G = groups.get(g);
    if (!G) report.bad(`sinkTuning.${k}.${g}`, '沒有這個分隊');
    else if (!['ship', 'sub', undefined].includes(look.unit?.(G.unit)?.class)) report.bad(`sinkTuning.${k}.${g}`, '不是船，沒有沉沒參數');
  }
  for (const [i, x] of (file.substitutes ?? []).entries()) {
    const [a, b] = [look.unit?.(x.unit), look.unit?.(x.use)];
    if (a?.class && b?.class && a.class !== b.class) report.bad(`substitutes.${i}.use`, `代替的要是同一類：${x.unit} 是 ${a.class}，${x.use} 是 ${b.class}`);
    if (file.substitutes.findIndex((y) => y.unit === x.unit) !== i) report.bad(`substitutes.${i}.unit`, '同一種兵器寫了兩次');
  }
  publicParts(file, report, groups);
  tankers(file, report, look, groups);
  unused(file, report);
  if (file.byDifficulty) for (const [d2, v] of Object.entries(file.byDifficulty)) for (const [i, x] of (v.patch ?? []).entries()) if (!(('set' in x) && /(^|\.)goal\./.test(x.set) && (typeof x.to === 'number' || /\.hopeless$/.test(x.set)))) report.bad(`byDifficulty.${d2}.patch.${i}`, '難度只准動電腦六項、任務裡的門檻數字，和跟著門檻改的 hopeless');
  for (const [i, v] of (file.challenges ?? []).entries()) for (const x of v.patch) if (/^arms(\.|$)|\.playerBoost(\.|$)|\.roles\.[^.]+\.(unit|onDry)(\.|$)/.test(x.set ?? x.add ?? x.remove)) report.bad(`challenges.${v.id ?? i}.patch`, '挑戰卡不准動玩家的兵器與掛載');
  for (const v of file.variants ?? []) if (v.by !== 'player') for (const x of v.patch) {
    const t = x.set ?? x.add ?? x.remove;
    if (/(^|\.)goal(\.|$)|^date$|^rules(\.|$)|\.world\.terrain$/.test(t)) report.bad(`variants.${v.id}.patch`, `抽到的變化不准動 ${t}；只有給玩家選年份的（by: "player"）可以`);
  }
}
/** 公開的場：主要目標與玩家開的不可以是代用的 */
function publicParts(file, report, groups) {
  const swapped = new Set((file.substitutes ?? []).map((x) => x.unit));
  if (file.tier !== 'public' || !swapped.size) return;
  for (const a of ['historic', 'breakthrough']) for (const [r, u] of Object.entries(file.arms[a]?.units ?? {})) if (swapped.has(u)) report.bad('substitutes', `公開的場不可以代用玩家開的：arms.${a}.units.${r} 是 ${u}`);
  for (const S of file.segments) for (const r of Object.keys(S.roles)) {
    const G = file.chains.find((c) => c.goal && c.steps.some((s) => s.seg === S.id))?.goal ?? goalOf(S, r);
    for (const g of mainTargets(file, S, G, r)) if (swapped.has(groups.get(g)?.unit)) report.bad('substitutes', `公開的場不可以代用主要目標：segments.${S.id}.groups.${g} 是 ${groups.get(g).unit}`);
  }
}
/** 飛到空中補給的那一架是遊戲加的：只給穿越，史實無雙也沒有 */
function tankers(file, report, look, groups) {
  for (const S of file.segments) for (const [r, R] of Object.entries(S.roles)) for (const x of Object.values(R.onDry?.do || Array.isArray(R.onDry) ? { all: R.onDry } : R.onDry ?? {}).flat()) {
    if (x?.do !== 'resupply' || typeof x.at !== 'string' || !groups.has(x.at) || look.unit?.(groups.get(x.at).unit)?.class !== 'air') continue;
    const g = byId(file.gameAdded, x.at);
    if (!g) report.bad('gameAdded', `${r} 在空中補給靠 ${x.at}，要在這裡標明是遊戲加的`);
    else if (g.arms.join() !== 'breakthrough' || g.rampageArms) report.bad(`gameAdded.${g.id}`, '空中補給只有穿越有：arms 只寫 ["breakthrough"]，不寫 rampageArms');
  }
}
function unused(file, report) {
  const used = new Set(file.chains.flatMap((c) => segsOf(file, c).map((S) => S.id)));
  for (const S of file.segments) if (!used.has(S.id)) report.warn(`segments.${S.id}`, '沒有一條鏈用到');
  const asked = JSON.stringify(file.segments.map((S) => S.events ?? []));
  for (const q of file.choices ?? []) if (!file.chains.some((c) => c.steps.some((s) => s.choices === q.id)) && !file.transits?.some((t) => t.options === q.id) && !asked.includes(`"choice":"${q.id}"`)) report.warn(`choices.${q.id}`, '沒有人用到');
  for (const t of file.transits ?? []) if (!file.chains.some((c) => c.steps.some((s) => s.transit === t.id))) report.warn(`transits.${t.id}`, '沒有一條鏈用到');
  for (const c of file.chains) {
    if (c.side && !byId(file.sides, c.side)?.playable) report.bad(`chains.${c.id}.side`, `${c.side} 不是玩家可以選的一方`);
    if (c.part && !c.steps.some((s) => s.seg === c.part)) report.bad(`chains.${c.id}.part`, '這條鏈沒有這一段');
    for (const s of c.steps) if (stepId(s) !== s.seg && byId(file.segments, stepId(s))) report.bad(`chains.${c.id}.steps.${stepId(s)}`, '步驟代號和別的段同名，帶入（carry）會分不出來');
  }
}
