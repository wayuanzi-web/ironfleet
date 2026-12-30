// 一段一段看：名字、位置、角色、命令打誰、帶入接不接得上。拿展開後的檔也能查。
import { RESERVED } from '../tables/index.js';
import { rampageArms, combosOf } from '../expand.js';
import { timed } from '../conds.js';
import { FIXED } from '../shape.js';
import { checkParts } from './parts.js';
import { checkOffsets } from './fleet.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const split = (v) => (isObj(v) && (v.historic || v.breakthrough) ? Object.entries(v) : [[null, v]]);
export const members = (S, names) => [names ?? []].flat().flatMap((x) => S.sets?.[x] ?? [x]);
const enemies = (file, a, b) => file.relations.some(([x, y, k]) => k === 'enemy' && ((x === a && y === b) || (x === b && y === a)));
/** 一個名字是哪一方的；player＝這一段玩家可以坐的那幾個 */
function sidesOf(S, name) {
  if (name === 'player') return [...new Set(Object.values(S.roles).map((r) => r.side).filter(Boolean))];
  return members(S, name).map((n) => S.groups.find((g) => g.id === n)?.side ?? S.roles[n]?.side).filter(Boolean);
}

/** 直接寫代號（不是「分隊代號」那一種型別）的格子點了誰的名：集合、走廊、帶入、重新開始的、共用的角色 */
export function calledNames(S, p, report) {
  const group = (n) => S.groups.some((g) => g.id === n);
  const need = (ok, q, spot, n, say) => { if (!ok) report.miss(q, say, n, spot); };
  for (const [k, l] of Object.entries(S.sets ?? {})) l.forEach((g, i) => need(group(g), `${p}.sets.${k}`, `${p}.sets.${k}.${i}`, g, `沒有分隊 ${g}`));
  (S.fresh ?? []).forEach((n, i) => need(group(n) || S.roles[n], `${p}.fresh`, `${p}.fresh.${i}`, n, `沒有叫 ${n} 的分隊或角色`));
  for (const l of S.lanes ?? []) l.waves.forEach((w, i) => need(group(w.group), `${p}.lanes.${l.id}`, `${p}.lanes.${l.id}.waves.${i}.group`, w.group, `沒有分隊 ${w.group}`));
  (S.carry ?? []).forEach((c, i) => need(!c.group || group(c.group) || S.roles[c.group], `${p}.carry.${c.group}`, `${p}.carry.${i}.group`, c.group, `這一段沒有叫 ${c.group} 的分隊或角色`));
  for (const [r, R] of Object.entries(S.roles)) need(!R.shareWith || S.roles[R.shareWith], `${p}.roles.${r}.shareWith`, `${p}.roles.${r}.shareWith`, R.shareWith, `沒有角色 ${R.shareWith}`);
}
export function checkSegment(file, S, report, look = {}) {
  const p = `segments.${S.id}`;
  const chains = file.chains.filter((c) => c.steps.some((s) => s.seg === S.id));
  const { world } = S;
  // 世界
  const sea = world.terrain === 'open-sea';
  if (sea) {
    if (!world.latLon) report.bad(`${p}.world.latLon`, '純海面必填（天色要用）');
    if (world.origin) report.warn(`${p}.world.origin`, '純海面沒有場景中心，這一格沒有用');
  } else {
    if (world.anchors) report.bad(`${p}.world.anchors`, '有場景的段用場景的 anchors.json，這裡不准寫');
    if (look.has?.('terrain', world.terrain) === false) report.full(`${p}.world.terrain`, `還沒有這個場景：${world.terrain}`);
    const T = look.terrain?.(world.terrain);
    const edge = T ? (T.outer?.radiusM ?? T.radiusM) / 1000 : 60;
    if (!world.radiusKm) report.bad(`${p}.world.radiusKm`, '有場景必填');
    else if (look.terrain && world.radiusKm > edge) report.bad(`${p}.world.radiusKm`, `${T ? `場景 ${T.id} 只到` : '最多'} ${edge} 公里，現在是 ${world.radiusKm}`);
    else if (!T && world.radiusKm > 25) report.warn(`${p}.world.radiusKm`, '超過 25：那個場景要有外圈（outer），而且不超過外圈的邊');
    fixedSpots(S, p, report);
  }
  const R = world.radiusKm ?? 40;
  const warn = world.bounds?.warnKm ?? (R < 30 ? R * 0.8 : 25);
  const back = world.bounds?.returnKm ?? (R < 30 ? R * 0.9 : 30);
  if (world.bounds && !(warn < back && back <= R)) report.bad(`${p}.world.bounds`, `要 warnKm < returnKm ≤ 半徑，現在是 ${warn}、${back}、${R}`);
  if (S.env.cloud && S.env.cloud.topM <= S.env.cloud.baseM) report.bad(`${p}.env.cloud.topM`, `雲頂要比雲底高，現在是 ${S.env.cloud.baseM} → ${S.env.cloud.topM}`);
  if (S.endWhen && !timed(S.endWhen)) report.bad(`${p}.endWhen`, '一定要有時間保底：最外層寫 {"t": 秒}，或放進 any 裡；從某件事起算的不算');
  // 名字
  const names = [...S.groups.map((g) => g.id), ...Object.keys(S.roles), ...Object.keys(S.sets ?? {})];
  for (const n of new Set(names.filter((x, i) => names.indexOf(x) !== i))) report.bad(`${p}.groups.${n}`, '分隊、角色、集合不可以同名');
  for (const n of names) if (RESERVED.includes(n)) report.bad(`${p}.groups.${n}`, `${n} 是保留的名字`);
  calledNames(S, p, report);
  // 分隊
  const said = JSON.stringify([S.events ?? [], S.rampage?.scale ?? []]);
  for (const g of S.groups) {
    const q = `${p}.groups.${g.id}`;
    if (!file.sides.some((s) => s.id === g.side)) report.bad(`${q}.side`, `沒有陣營 ${g.side}`);
    const lane = S.lanes?.some((l) => l.waves.some((w) => w.group === g.id));
    if (g.at === undefined && !g.offset && !lane) report.bad(`${q}.at`, '不在走廊裡的一定要寫位置');
    if (g.offset && (g.at !== undefined || lane)) report.bad(`${q}.offset`, lane ? '從走廊進場的不能寫 offset' : 'at 和 offset 只能寫一個');
    const cls = look.unit?.(g.unit)?.class;
    if (cls === 'air' && g.alt === undefined && !lane && !g.decoy) report.bad(`${q}.alt`, '飛機要寫高度');
    if (g.enter === 'event' && !said.includes(`"${g.id}"`) && !Object.entries(S.sets ?? {}).some(([k, l]) => l.includes(g.id) && said.includes(`"${k}"`))) report.warn(q, 'enter 是 "event"，可是沒有人叫它進場');
    if (g.presence === 'backdrop' && g.promote === undefined) report.info(q, '背景單位沒寫 promote：靠近了也不會變成完整的單位');
    if (isObj(g.count) && !S.carry?.some((c) => c.as === g.count.by)) report.bad(`${q}.count`, `沒有帶入值 ${g.count.by}`);
  }
  for (const e of S.events ?? []) for (const a of [e.do].flat()) {
    for (const g of a.spawn ? members(S, a.spawn) : []) { const G = S.groups.find((x) => x.id === g); if (G && G.enter !== 'event') report.bad(`${p}.events.${e.id}.do`, `spawn 只能叫 enter 是 "event" 的分隊：${g}`); }
    if (a.choice && !file.choices?.some((x) => x.id === a.choice)) report.bad(`${p}.events.${e.id}.do`, `沒有選擇 ${a.choice}`);
  }
  checkOffsets(S, p, report);
  targets(file, S, p, report);
  checkParts(file, S, report, look);
  // 角色
  for (const [r, Q] of Object.entries(S.roles)) {
    const q = `${p}.roles.${r}`;
    const mine = chains.filter((c) => c.steps.some((s) => s.seg === S.id && s.roles?.includes(r)));
    if (!mine.length && (Q.unit ?? '@arms') === '@arms') report.warn(q, '沒有一條鏈可以選這個角色');
    const arms = new Set(mine.flatMap((c) => combosOf(c).map(([a]) => a)));
    if (Q.side && !file.sides.some((s) => s.id === Q.side)) report.bad(`${q}.side`, `沒有陣營 ${Q.side}`);
    for (const k of ['preset', 'onPlayerLost', 'onDry', 'bar', 'fuelRule', 'support']) if (isObj(Q[k]) && (Q[k].historic !== undefined || Q[k].breakthrough !== undefined)) for (const a of arms) if (Q[k][a] === undefined) report.bad(`${q}.${k}.${a}`, '分兵器寫，就要每一種都有');
    for (const a of arms) {
      const u = (Q.unit ?? '@arms') === '@arms' ? file.arms[a]?.units?.[r] : Q.unit;
      const kind = typeof u === 'string' ? look.unit?.(u)?.class : undefined;
      if (kind && Q.seat && !SITS[Q.seat]?.includes(kind)) report.bad(`${q}.seat`, `${u} 是 ${kind}，坐不了 ${Q.seat}；${Q.seat} 只收 ${SITS[Q.seat]?.join('、')}`);
    }
    if (Q.shareWith) {
      if (S.roles[Q.shareWith]?.shareWith) report.bad(`${q}.shareWith`, `${Q.shareWith} 自己也是和別人共用，要直接指到最前面那一個`);
      for (const a of arms) if (file.arms[a]?.units?.[r] !== file.arms[a]?.units?.[Q.shareWith]) report.bad(`${q}.shareWith`, `同一個單位要是同一型：arms.${a}.units 的 ${r} 和 ${Q.shareWith} 不同`);
    }
    if (mine.some((c) => c.arms.includes('historic')) && !Q.onDry && !Q.shareWith) report.bad(`${q}.onDry`, '史實、無雙關時武器會打完，必填：打完了怎麼辦');
    for (const [a, l] of split(Q.onPlayerLost)) for (const x of [l ?? []].flat()) if (x.do === 'next-unit' && x.when === 'next-seg' && mine.length && mine.every((c) => c.steps.filter((s) => s.seg).length === 1)) report.bad(`${q}.onPlayerLost${a ? `.${a}` : ''}.when`, '只有這一段，沒有下一段可以換');
  }
  // 同一段的兩種兵器：無雙走得到時只准改環境與位置
  if (chains.some((c) => rampageArms(c).length)) for (const a of ['historic', 'breakthrough']) for (const [i, x] of (S.byArms?.[a] ?? []).entries()) {
    const t = x.set ?? x.add ?? x.remove;
    if (!/^(env|areas)(\.|$)|^groups\.[^.]+\.(at|offset|hdg|alt|formation)(\.|$)|^world\.anchors\./.test(t)) report.bad(`${p}.byArms.${a}.${i}`, `無雙走得到的段，兩種兵器只准差在環境與位置，不能改 ${t}`);
  }
  carry(file, S, p, report);
}
/** 哪一種座位坐得了哪一類兵器 */
const SITS = { air: ['air'], bomber: ['air'], sub: ['sub'], ship: ['ship', 'sub', 'fixed'], tank: ['vehicle', 'fixed'], infantry: ['squad', 'fixed'] };
/** 補丁裡寫死的座標。格子裡的由 shape.js 的「位置」那一種查 */
function fixedSpots(S, p, report) {
  const walk = (v, q, key) => {
    if (Array.isArray(v)) {
      if (['at', 'via', 'spots', 'from', 'path', 'route', 'home'].includes(key) && v.length === 2 && v.every((x) => typeof x === 'number')) report.bad(q, FIXED);
      else v.forEach((x, i) => walk(x, `${q}.${x?.id ?? i}`, key));
    } else if (isObj(v)) for (const [k, x] of Object.entries(v)) if (k !== 'drift' && k !== 'flood') walk(x, `${q}.${k}`, k);
  };
  for (const k of ['byArms', 'rampage']) if (S[k]) walk(S[k], `${p}.${k}`, k);
}
/** 打的對象要是敵人 */
function aim(file, S, from, to, q, report) {
  for (const t of [to ?? []].flat()) if (from && typeof t === 'string' && t !== 'any' && t[0] !== '@') for (const s of new Set(sidesOf(S, t))) if (!enemies(file, from, s)) report[s === from ? 'bad' : 'warn'](q, `打的對象 ${t} 是 ${s}，不是 ${from} 的敵人`);
}
/** 這一方的一個命令，連後續的命令 */
export function checkAim(file, S, from, o, q, report) {
  if (!isObj(o)) return;
  if (['attack', 'intercept', 'ram'].includes(o.do)) aim(file, S, from, o.target, `${q}.target`, report);
  if (o.do === 'launch') for (const g of members(S, o.group)) checkAim(file, S, S.groups.find((x) => x.id === g)?.side, o.then, `${q}.then`, report); else checkAim(file, S, from, o.then, `${q}.then`, report);
}
function targets(file, S, p, report) {
  const order = (from, o, q) => checkAim(file, S, from, o, q, report);
  for (const g of S.groups) order(g.side, g.order, `${p}.groups.${g.id}.order`);
  for (const [r, R] of Object.entries(S.roles)) order(R.side, R.order, `${p}.roles.${r}.order`);
  for (const l of S.lanes ?? []) for (const w of l.waves) aim(file, S, S.groups.find((g) => g.id === w.group)?.side, w.targets, `${p}.lanes.${l.id}.waves`, report);
  for (const e of S.events ?? []) for (const a of [e.do].flat()) if (a.order && a.to) for (const s of new Set([a.order].flat().flatMap((g) => sidesOf(S, g)))) order(s, a.to, `${p}.events.${e.id}.to`);
}
function carry(file, S, p, report) {
  if (!S.carry?.length) return;
  if (S.ifSkipped == null) report.bad(`${p}.ifSkipped`, '有帶入（carry）就必填：前面那一段沒走過時怎麼辦');
  const steps = file.chains.flatMap((c) => c.steps);
  for (const c of S.carry) {
    const name = c.group ?? c.as ?? c.world?.join('、');
    const q = `${p}.carry.${name}`;
    if (!file.segments.some((x) => x.id === c.from) && !steps.some((s) => s.id === c.from)) { report.bad(q, `沒有 ${c.from} 這一段或這一步`); continue; }
    if (S.ifSkipped) for (const k of [c.group, c.as]) if (k && !(k in S.ifSkipped)) report.bad(`${p}.ifSkipped.${k}`, `有帶入 ${k}，這裡沒寫沒走過時用什麼`);
  }
}
