// 戰役檔點名兵器上的東西：分區、艙、掛載。兵器表、船體檔、沉沒檔還沒做的就不查。
import { RESERVED } from '../tables/index.js';
import { near } from '../shape.js';
import { members } from './segments.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const zonesOf = (look, unit) => look.hull?.(unit)?.zones;

/** 這個名字在這一段是哪幾種兵器。角色照兵器分：兩種都算 */
export function unitsOf(file, S, name) {
  return [...new Set(members(S, name).flatMap((n) => {
    const G = S.groups.find((g) => g.id === n);
    if (G) return [G.unit];
    const u = S.roles[n] && (S.roles[n].unit ?? '@arms');
    return u === '@arms' ? Object.values(file.arms).map((a) => a?.units?.[n]).filter(Boolean) : u ? [u] : [];
  }))];
}
/** 開場狀態點名的分區與艙。units 有兩種以上時（史實、穿越各一種），有一種有就算 */
function state(v, units, p, report, look, key = 'zones') {
  if (!isObj(v)) return;
  const zones = units.map((u) => zonesOf(look, u)).filter(Boolean).flat().map((z) => z.zone);
  const cells = units.map((u) => look.sink?.(u)?.compartments).filter(Boolean).flat().map((x) => x.id);
  const know = (all, z, q, what) => { if (z !== undefined && all.length && !all.includes(z)) report.full(q, `${units.join('、')} 沒有${what} ${z}${near(z, new Set(all))}`); };
  for (const z of Object.keys(v.zones ?? {})) know(zones, z, `${p}.${key}.${z}`, '分區');
  list(v.fires).forEach((x, i) => know(zones, x?.zone, `${p}.fires.${i}.zone`, '分區'));
  list(v.flood).forEach((x, i) => know(cells, x?.zone, `${p}.flood.${i}.zone`, '艙'));
}
function loadout(name, unit, p, report, look) {
  const u = look.unit?.(unit);
  if (!u?.move || name === undefined) return;
  const have = Object.keys(u.loadouts ?? {});
  if (!have.includes(name)) report.full(p, `${unit} 沒有掛載 ${name}${near(name, new Set(have))}`);
}
/** 部位：分區名，或一整類（aa＝全部防空砲）。目標有好幾種時，有一種有就算；有一種還沒有船體檔就不查 */
function partOf(units, who, part, p, report, look) {
  const zones = units.map((u) => zonesOf(look, u));
  if (!zones.length || !zones.every(Boolean)) return;
  const have = new Set(zones.flat().flatMap((z) => [z.zone, z.kind]));
  for (const x of [part].flat()) if (!have.has(x)) report.full(`${p}.part`, `${who} 沒有部位 ${x}${near(x, have)}；寫分區名，或一整類`);
}
/** 命令要打的部位 */
export function checkOrderPart(file, S, order, p, report, look) {
  if (!isObj(order)) return;
  if (order.part !== undefined && order.target !== undefined) {
    const names = [order.target].flat().filter((t) => typeof t === 'string' && t[0] !== '@' && !RESERVED.includes(t));
    partOf(names.flatMap((t) => unitsOf(file, S, t)), names.join('、'), order.part, p, report, look);
  }
  if (order.then) checkOrderPart(file, S, order.then, `${p}.then`, report, look);
}
/** 條件點名的：選擇題與選項、打中哪個部位。S＝那一段；整條鏈的任務、步驟的 when 沒有段，全部的段都算 */
export function checkCalled(file, S, name, a, p, report, look) {
  if (name === 'chose') {
    const all = list(file.choices);
    const q = all.find((x) => x?.id === a.choice);
    if (a.choice === undefined) report.bad(`${p}.choice`, '要寫是哪一題');
    else if (!q) report.bad(`${p}.choice`, `沒有選擇 ${a.choice}${near(a.choice, all.map((x) => x?.id))}`);
    else if (!list(q.options).some((o) => o?.id === a.option)) report.bad(`${p}.option`, a.option === undefined ? '要寫選了哪一個' : `選擇 ${q.id} 沒有 ${a.option}${near(a.option, list(q.options).map((o) => o?.id))}`);
  }
  if (a.part === undefined) return;
  const names = [a.group ?? 'any'].flat();
  // 沒說打誰、寫 any：這一段每一種都算
  const wide = names.some((n) => typeof n !== 'string' || n[0] === '@' || RESERVED.includes(n));
  const units = (S ? [S] : file.segments).flatMap((s) => (wide ? [...s.groups.map((g) => g.id), ...Object.keys(s.roles)] : names).flatMap((n) => unitsOf(file, s, n)));
  partOf(units, wide ? '這裡的每一種兵器都' : names.join('、'), a.part, p, report, look);
}
export function checkParts(file, S, report, look = {}) {
  const p = `segments.${S.id}`;
  for (const g of S.groups) {
    state(g.initial, [g.unit], `${p}.groups.${g.id}.initial`, report, look);
    loadout(g.loadout, g.unit, `${p}.groups.${g.id}.loadout`, report, look);
    checkOrderPart(file, S, g.order, `${p}.groups.${g.id}.order`, report, look);
  }
  for (const [r, R] of Object.entries(S.roles)) {
    state(R.initial, unitsOf(file, S, r), `${p}.roles.${r}.initial`, report, look);
    checkOrderPart(file, S, R.order, `${p}.roles.${r}.order`, report, look);
  }
  for (const c of S.carry ?? []) if (c.group) state(c.worst, unitsOf(file, S, c.group), `${p}.carry.${c.group}.worst`, report, look);
  for (const [n, v] of Object.entries(S.ifSkipped ?? {})) {
    state(v, unitsOf(file, S, n), `${p}.ifSkipped.${n}`, report, look);
    // 這一格什麼都收，別的地方不會講
    for (const k of ['fires', 'flood']) list(v?.[k]).forEach((x, i) => {
      const q = `${p}.ifSkipped.${n}.${k}.${i}`;
      if (!isObj(x)) report.bad(q, '要寫物件 {"zone": …}');
      else if (x.zone === undefined) report.bad(`${q}.zone`, k === 'fires' ? '必填：哪一個分區起火' : '必填：哪一個艙進水');
    });
  }
  for (const e of S.events ?? []) [e.do].flat().forEach((a, i) => {
    if (a.to) checkOrderPart(file, S, a.to, `${p}.events.${e.id}.to`, report, look);
    if (a.zone && a.set) state({ zones: a.set }, [a.zone].flat().flatMap((n) => unitsOf(file, S, n)), `${p}.events.${e.id}.do${Array.isArray(e.do) ? `.${i}` : ''}`, report, look, 'set');
  });
}
/** 每一種兵器推薦的、准用的掛載；指定打法寫的「最順手的掛載」 */
export function checkLoadouts(file, report, look = {}) {
  const orders = (G, roles, p) => {
    if (!isObj(G)) return;
    for (const k of ['common', 'historic', 'breakthrough']) for (const o of list(G[k]?.orders)) if (o.loadout !== undefined) for (const [r, own] of roles) {
      for (const u of new Set((k === 'common' ? ['historic', 'breakthrough'] : [k]).map((a) => ((own ?? '@arms') === '@arms' ? file.arms[a]?.units?.[r] : own)).filter(Boolean))) loadout(o.loadout, u, `${p}.${k}.orders.${o.id}.loadout`, report, look);
    }
  };
  for (const S of file.segments) for (const [r, R] of Object.entries(S.roles)) orders(R.goal, [[r, R.unit]], `segments.${S.id}.roles.${r}.goal`);
  for (const ch of file.chains) {
    const roles = ch.steps.flatMap((s) => (s.roles ?? []).map((r) => [r, file.segments.find((S) => S.id === s.seg)?.roles[r]?.unit]));
    orders(ch.goal, [...new Map(roles.map((x) => [x.join(' '), x])).values()], `chains.${ch.id}.goal`);
  }
  for (const [a, k] of [['historic', 'loadouts'], ['breakthrough', 'recommend']]) for (const [r, l] of Object.entries(file.arms[a]?.[k] ?? {})) {
    const unit = file.arms[a].units[r];
    if (unit) for (const name of l) loadout(name, unit, `arms.${a}.${k}.${r}`, report, look);
  }
}
