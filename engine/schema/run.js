// 整場紀錄（ChainRun）和這一版內容怎麼對：換版後接不接得上、要套哪幾層補丁、誰開哪一型、帶的東西還在不在。
// setup.js 也用這裡的，所以 fitRun 說接得上的，buildSetup 就組得出來。
import { expand, orderSpots, pickOf, stepId } from './expand.js';
import { ordersOf } from './goal.js';
import { gapOf } from './orders.js';
import { makeLibrary } from './load.js';
import { clone, isObj } from './shape.js';

export const RUN_SCHEMA = 1;
const byId = (l, id) => l?.find((x) => x.id === id);
const LEVELS = ['easy', 'normal', 'hard'];

/** 代用的換上去：分隊、角色、進場表、整場的兵器 */
function substitute(file) {
  const swap = new Map(file.substitutes.map((x) => [x.unit, x.use]));
  if (!swap.size) return;
  const go = (v) => {
    if (Array.isArray(v)) v.forEach(go);
    else if (isObj(v)) for (const [k, x] of Object.entries(v)) { if (k === 'unit' && swap.has(x)) v[k] = swap.get(x); else go(x); }
  };
  go(file.segments);
  for (const a of Object.values(file.arms)) for (const [r, u] of Object.entries(a.units)) a.units[r] = swap.get(u) ?? u;
}
/** 途中問的那一題：航程的 options */
const askedBy = (campaign, s) => (s.kind === 'choice' ? s.choice : s.kind === 'transit' && s.picked ? byId(campaign.transits, s.transit)?.options : null);
/** 選了、可是點名的隊這一次不在的那幾筆：回傳要多丟的和要說的 */
function lostIn(source, file, pick) {
  const drop = [];
  const say = [];
  const ch = byId(source.chains, pick.chain);
  for (const [q, o] of pick.choices) (byId(byId(source.choices, q)?.options, o)?.effect ?? []).forEach((e, n) => {
    const [S] = e.group ? orderSpots(source, ch, ch.steps.findIndex((s) => (s.choices ?? byId(source.transits, s.transit)?.options) === q), e.group, pick.walked) : [];
    const gap = S && gapOf(byId(file.segments, S.id), e);
    if (!gap) return;
    drop.push(`${q}.${o}.${n}`);
    say.push(lostOrder(q, o, e, gap));
  });
  return { drop, say };
}
export const lostOrder = (q, o, e, gap) => `選項 ${q}.${o} ${e.group ? `改 ${e.group} 的命令` : '的動作'}：這一段沒有 ${gap.id}`;
/** 照整場紀錄套好補丁、換好代用。lib＝這一包的資料室；bad＝套不上的補丁；skipped＝隊伍已經不在、略過的選項，一樣一句 */
export function openRun(run, campaign) {
  const { files, ...source } = campaign;
  const pick = pickOf(run.chain, run.arms, run.rampage, {
    difficulty: run.difficulty, variants: run.variants, challenges: run.challenges, order: run.pickedOrder,
    choices: run.path.flatMap((s) => { const q = askedBy(campaign, s); return q ? [[q, s.picked]] : []; }),
    walked: run.path.filter((s) => s.kind === 'seg').map((s) => s.step),
  });
  let { file, bad } = expand(source, pick);
  // 選項叫人去找已經拿掉的隊：那一筆不套，命令照原來的
  const { drop, say: skipped } = lostIn(source, file, pick);
  if (drop.length) ({ file, bad } = expand(source, { ...pick, drop }));
  // 變化、題目、挑戰卡疊在一起沒查過：要改的東西前一層已經拿掉，就不改；兩層都要拿掉的，本來就一樣
  for (const x of bad) if (x.gone) skipped.push(`${x.path}：${x.gone} 已經拿掉了`);
  bad = bad.filter((x) => !x.gone);
  substitute(file);
  const others = [...new Set(Object.keys(files).map((p) => /^packs\/([^/]+)/.exec(p)?.[1]).filter(Boolean))];
  return { file, bad, skipped, lib: makeLibrary((p) => files[p], { pack: file.id.split('.')[0], others, rules: file.rules ?? [] }) };
}
/** 這個角色這一次開哪一型；沒有是 null。seg＝套好補丁的那一段 */
export function unitOf(file, seg, arms, role) {
  const R = seg.roles[role];
  if (!R) return null; // 變化把這個角色拿掉了
  if (R.unit && R.unit !== '@arms') return R.unit;
  return file.arms[arms]?.units[role] ?? (R.shareWith ? unitOf(file, seg, arms, R.shareWith) : null);
}
/** 自己配的：武器不在包裡、掛點不存在的拿掉，太重的少掛。回傳 { stores, dropped } */
export function fitStores(stores, id, lib) {
  const dropped = [];
  const { stations } = lib.hull(id) ?? {};
  const load = new Map();
  const left = stores.flatMap((s) => {
    const no = (why) => { dropped.push(why); return []; };
    if (!isObj(s) || typeof s.store !== 'string' || typeof s.station !== 'string' || !Number.isInteger(s.count) || s.count < 1) return no('看不懂的一格掛載');
    const w = lib.weapon(s.store);
    if (!w) return no(`武器 ${s.store}`);
    if (stations && !Object.hasOwn(stations, s.station)) return no(`掛點 ${s.station}`);
    const room = (stations?.[s.station].maxKg ?? Infinity) - (load.get(s.station) ?? 0);
    const count = w.massKg ? Math.min(s.count, Math.floor(room / w.massKg + 1e-6)) : s.count;
    load.set(s.station, (load.get(s.station) ?? 0) + (w.massKg ?? 0) * count);
    if (count < s.count) dropped.push(`掛點 ${s.station} 太重，${s.store} 只掛 ${count}`);
    return count ? [{ ...s, count }] : [];
  });
  return { stores: left, dropped };
}
/** 選的那一套還在不在：整套不在、什麼都不剩就是 null（用預設） */
function fitLoadout(chosen, id, lib) {
  if (chosen === null || chosen === undefined) return { loadout: null, dropped: [] };
  const pick = typeof chosen === 'string' ? { name: chosen } : chosen;
  if (!isObj(pick) || (pick.stores !== undefined && !Array.isArray(pick.stores)) || (pick.stores === undefined && pick.name !== undefined && typeof pick.name !== 'string')) return { loadout: null, dropped: ['看不懂的掛載'] };
  if (pick.stores) {
    const { stores, dropped } = fitStores(pick.stores, id, lib);
    return { loadout: stores.length ? { ...pick, stores } : null, dropped };
  }
  const has = lib.unit(id).loadouts ?? {};
  if (pick.name === undefined || Object.hasOwn(has, pick.name) || (pick.name === 'default' && !Object.keys(has).length)) return { loadout: chosen, dropped: [] };
  return { loadout: null, dropped: [`掛載 ${pick.name}`] };
}

const texts = (l) => Array.isArray(l) && l.every((x) => typeof x === 'string');
/** 紀錄自己有沒有壞；回傳原因或 null */
function broken(r) {
  if (!isObj(r) || !Array.isArray(r.path)) return '紀錄壞掉了';
  if (r.schema !== RUN_SCHEMA) return `紀錄的格式是第 ${r.schema} 版，現在是第 ${RUN_SCHEMA} 版`;
  if (!texts(r.variants) || !texts(r.challenges) || ![0, 2, 3].includes(r.rampage) || !LEVELS.includes(r.difficulty) || (r.pickedOrder !== null && typeof r.pickedOrder !== 'string')) return '紀錄壞掉了';
  const ok = (s) => isObj(s) && typeof s.step === 'string' && (s.kind === 'choice' || s.kind === 'transit' || (s.kind === 'seg' && typeof s.seed === 'number' && isObj(s.slots) && isObj(s.slots.attackers) && (s.role === null || typeof s.role === 'string')));
  return r.path.length && r.path.every(ok) ? null : '走過的步壞掉了';
}
/** 換版以後，存著的整場紀錄還接不接得上。dropped＝丟掉、換掉了什麼，一樣一句 */
export function fitRun(saved, campaign) {
  const dropped = [];
  const no = (why) => ({ run: null, dropped: [...dropped, why] });
  const why = broken(saved);
  if (why) return no(why);
  if (saved.campaign !== campaign.id) return no(`不是這一場的紀錄：${saved.campaign}`);
  const ch = byId(campaign.chains, saved.chain);
  if (!ch || ch.scene !== saved.scene) return no(`路線 ${saved.chain} 已經不在`);
  const arms = saved.rampage ? ch.rampageArms ?? ch.arms : ch.arms;
  if (!arms.includes(saved.arms)) return no(`路線 ${saved.chain} 已經不能用 ${saved.arms}`);
  if (saved.rampage && campaign.rampage?.choices && !campaign.rampage.choices.includes(saved.rampage)) return no(`這一場已經沒有無雙 ${saved.rampage} 倍`);
  const run = clone(saved);
  const keep = (l, all, what) => l.filter((id) => byId(all, id) || (dropped.push(`${what} ${id}`), false));
  run.variants = keep(run.variants, campaign.variants, '變化');
  run.challenges = keep(run.challenges, campaign.challenges, '挑戰卡');

  // 走過的步
  const at = (s) => ch.steps.find((x) => stepId(x) === s.step);
  const fit = (s) => {
    const now = at(s);
    if (!now) return '步驟';
    if (s.kind === 'choice') return now.choices === s.choice && byId(campaign.choices, s.choice) ? null : '選擇';
    if (s.kind === 'transit') return now.transit === s.transit && byId(campaign.transits, s.transit) ? null : '航程';
    return now.seg === s.seg && (s.role === null || (now.roles?.includes(s.role) && Object.hasOwn(byId(campaign.segments, s.seg)?.roles ?? {}, s.role))) ? null : '段或角色';
  };
  const last = run.path.at(-1);
  if (fit(last)) return no(`最後一步 ${last.step} 已經不在`);
  run.path = run.path.filter((s) => { const lost = fit(s); if (lost) dropped.push(`${lost} ${s.step}`); return !lost; });
  // 選的那一個不在了：用新版的預設。航程算好的結果照存著的，不重算
  for (const s of run.path) {
    const q = byId(campaign.choices, askedBy(campaign, s));
    if (!q || byId(q.options, s.picked)) continue;
    dropped.push(`選項 ${q.id}.${s.picked}，改用 ${q.default}`);
    s.picked = q.default;
  }
  run.path = withNew(run.path, ch, campaign, dropped);
  if (last.kind !== 'seg') return { run: keepOrder(run, campaign, ch, dropped), dropped };

  // 這一步坐的、帶的、打的
  const { file, lib } = openRun({ ...run, pickedOrder: null }, campaign);
  for (const s of run.path) {
    if (s.kind !== 'seg' || s.role === null) continue;
    const id = unitOf(file, byId(file.segments, s.seg), run.arms, s.role);
    if (!id || !lib.unit(id)?.move) { if (s === last) return no(`角色 ${s.role} 已經沒有可以開的`); continue; }
    const now = fitLoadout(s.loadout, id, lib);
    s.loadout = now.loadout;
    dropped.push(...now.dropped);
  }
  return { run: keepOrder(run, file, ch, dropped, last), dropped };
}
/** 新版在走過的步中間多問了一題：補上預設。有條件才問的不補，條件要核心才判得了；被選項跳過去的也不補 */
function withNew(path, ch, campaign, dropped) {
  const out = [];
  let from = 0;
  for (const s of path) {
    const to = ch.steps.findIndex((x) => stepId(x) === s.step);
    for (const x of ch.steps.slice(from, to)) {
      const q = x.choices && !x.when && !path.some((y) => y.step === stepId(x)) && byId(campaign.choices, x.choices);
      if (!q) continue;
      dropped.push(`沒選過 ${q.id}，用 ${q.default}`);
      out.push({ kind: 'choice', step: stepId(x), choice: q.id, picked: q.default });
    }
    out.push(s);
    const jump = byId(byId(campaign.choices, askedBy(campaign, s))?.options, s.picked)?.effect?.find((e) => e.goto)?.goto;
    from = Math.max(to + 1, ch.steps.findIndex((x) => stepId(x) === jump));
  }
  return out;
}
/** 題目只問這一步坐的角色有沒有；還沒坐下的，後面任何一個角色有就留著 */
function keepOrder(run, file, ch, dropped, last) {
  if (!run.pickedOrder) return run;
  const seats = last ? [[last.seg, last.role]] : ch.steps.filter((s) => s.seg).flatMap((s) => s.roles.map((r) => [s.seg, r]));
  if (seats.some(([seg, role]) => byId(ordersOf(file, ch, byId(file.segments, seg), role, run.arms), run.pickedOrder))) return run;
  dropped.push(`題目 ${run.pickedOrder}`);
  return { ...run, pickedOrder: null };
}
