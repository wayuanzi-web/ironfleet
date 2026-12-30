// 戰役檔以外的每一種檔：照欄位表查完以後，還要和同資料夾的檔、共用表對得上的事。
import { FORMATS } from '../tables/index.js';
import { makeReport } from '../report.js';
import { makeChecker, isObj } from '../shape.js';
import { WEAPON_CLASS } from '../tables/types.js';
import { selfCross, checkAnchorFile } from './anchors.js';

const list = (v) => (Array.isArray(v) ? v : []);
const has = (o, k) => isObj(o) && Object.hasOwn(o, k);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** 三段數字的版本比大小 */
export function newer(a, b) {
  const [x, y] = [a, b].map((v) => String(v).split('.').map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}
/** 寫了 id、class 這些佔位，還沒填數字的兵器表 */
export const isBlank = (u) => isObj(u) && u.move === undefined && u.sensors === undefined;

// ── 出處 ──
const NOT_FACTS = ['schema', 'assist', 'look', 'seats', 'sources', 'assumed'];
const bare = (p) => p.replace(/^variants\.[^.]+\./, '').split('.').filter((x) => !/^\d+$/.test(x)).join('.');
const under = (p, top) => p === top || p.startsWith(`${top}.`);
/** 哪些數字既沒有出處、也沒標成假設：{ missing: [最外層的格], both: [兩邊都寫的] } */
export function unsourced(j) {
  const sources = list(j.sources).map((x) => bare(String(x?.field ?? '')));
  const assumed = list(j.assumed).map((x) => bare(String(x)));
  const missing = new Set();
  const walk = (v, p) => {
    if (typeof v === 'number') { const b = bare(p); if (![...sources, ...assumed].some((x) => under(b, x))) missing.add(b.split('.').slice(0, 2).join('.')); }
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
  };
  for (const [k, v] of Object.entries(j)) if (!NOT_FACTS.includes(k)) walk(v, k);
  return { missing: [...missing], both: assumed.filter((x) => sources.includes(x)) };
}
function facts(j, report) {
  const { missing, both } = unsourced(j);
  for (const x of both) report.bad('assumed', `${x} 同時寫在 sources 與 assumed，只能一邊`);
  if (missing.length) report.warn('assumed', `沒標出處，也沒列成假設：${missing.join('、')}`);
}

// ── 船體 ──
/** 掛點 `kinds` 裡不是武器的：艦上放飛機的彈射位 */
const LAUNCH = ['floatplane'];
const EFFECTS = ['power', 'rudder', 'firecontrol', 'flightdeck', 'radar', 'speed', 'guns', 'crew', 'flood'];
const STATES = ['hangar', 'parked', 'cargo', 'power'];
const SHIPS = ['ship', 'sub'];
function hull(j, c, by) {
  const { report } = c;
  const zones = new Map(list(j.zones).map((z) => [z?.zone, z]));
  if (zones.size < list(j.zones).length) report.bad('zones', '分區名稱重複');
  const known = (z, p) => { if (z != null && !zones.has(z)) report.bad(p, `沒有分區 ${z}${c.near(z, zones.keys())}`); };
  const joint = (n, p) => { if (n !== undefined && !has(j.joints, n)) report.bad(p, `沒有關節 ${n}${c.near(n, Object.keys(j.joints ?? {}))}`); };
  for (const z of zones.values()) {
    const p = `zones.${z.zone}`;
    known(z.parent, `${p}.parent`);
    for (const e of list(z.effects)) for (const k of typeof e === 'string' ? [e] : Object.keys(e ?? {})) if (!EFFECTS.includes(k)) report.bad(`${p}.effects`, `不認得 ${k}${c.near(k, EFFECTS)}；只收 ${EFFECTS.join('、')}`);
    for (const [i, w] of list(z.whenState).entries()) {
      for (const k of Object.keys(w.if ?? {})) if (!STATES.includes(k)) report.bad(`${p}.whenState.${i}.if`, `只收 ${STATES.join('、')}，現在是 ${k}`);
      for (const x of list(w.chain)) known(x, `${p}.whenState.${i}.chain`);
    }
  }
  const next = (z) => list(zones.get(z)?.whenState).flatMap((w) => list(w.chain));
  for (const z of zones.keys()) {
    const seen = new Set();
    const go = (x) => { for (const y of next(x)) { if (y === z) return true; if (!seen.has(y)) { seen.add(y); if (go(y)) return true; } } return false; };
    if (go(z)) report.bad(`zones.${z}.whenState`, '誘爆的先後繞成圈');
  }
  for (const [n, x] of Object.entries(j.joints ?? {})) {
    joint(x.parent, `joints.${n}.parent`);
    if (x.min > x.max) report.bad(`joints.${n}`, `min 比 max 大：${x.min} → ${x.max}`);
  }
  for (const [n, x] of Object.entries(j.stations ?? {})) for (const k of list(x?.kinds)) if (![...WEAPON_CLASS, ...LAUNCH].includes(k)) report.warn(`stations.${n}.kinds`, `不認得 ${k}，什麼都掛不上；武器只有 ${WEAPON_CLASS.join('、')}，放飛機的彈射位寫 ${LAUNCH.join('、')}`);
  for (const [n, x] of Object.entries(j.muzzles ?? {})) joint(x.joint, `muzzles.${n}.joint`);
  const drops = Object.keys(j.drops ?? {});
  for (const [n, x] of Object.entries(j.breaches ?? {})) {
    known(x.zone, `breaches.${n}.zone`);
    joint(x.joint, `breaches.${n}.joint`);
    if (x.drop !== undefined && !drops.includes(x.drop)) report.bad(`breaches.${n}.drop`, `沒有會掉的零件 ${x.drop}${c.near(x.drop, drops)}`);
  }
  for (const [n, x] of Object.entries(j.drops ?? {})) {
    known(x.zone, `drops.${n}.zone`);
    for (const m of list(x.mounts)) if (!list(j.mounts).some((y) => y.id === m)) report.bad(`drops.${n}.mounts`, `沒有砲座 ${m}${c.near(m, list(j.mounts).map((y) => y.id))}`);
    if (!list(x.nodes).length && !list(x.mounts).length) report.bad(`drops.${n}`, 'nodes、mounts 至少要寫一種，不然沒有東西可以掉');
  }
  for (const m of list(j.mounts)) {
    known(m.zone, `mounts.${m.id}.zone`);
    known(m.magazine, `mounts.${m.id}.magazine`);
    if (Array.isArray(m.arc) && m.arc[0] > m.arc[1]) report.bad(`mounts.${m.id}.arc`, '第一個是小的、第二個是大的');
    for (const x of list(m.muzzles)) if (typeof x === 'string' && !has(j.muzzles, x)) report.bad(`mounts.${m.id}.muzzles`, `沒有砲口 ${x}`);
  }
  for (const [n, x] of Object.entries(j.points ?? {})) known(x.zone, `points.${n}.zone`);
  for (const [n, x] of Object.entries(j.chunks ?? {})) known(x.zone, `chunks.${n}.zone`);
  const kind = by.unit?.class;
  if (SHIPS.includes(kind)) for (const k of ['outline', 'aimCells']) if (!j[k]) report.bad(k, '船必填');
  if ([...SHIPS, 'air'].includes(kind) && !Object.keys(j.cuts ?? {}).length) report.bad('cuts', '船與飛機必填：要從哪裡斷');
  const cells = Object.values(j.aimCells ?? {}).flat().sort((a, b) => a - b);
  const tight = cells.findIndex((x, i) => i && x - cells[i - 1] < 8);
  if (tight > 0) report.warn('aimCells', `${cells[tight - 1]} 與 ${cells[tight]} 離不到 8 公尺；船艙短的可以這樣，其他的要拉開`);
  if (by.sink) hullSink(j, by.sink, zones, report);
}
function hullSink(j, sink, zones, report) {
  const at = (l) => [...l].sort((a, b) => a - b);
  const [a, b] = [at(Object.values(j.cuts ?? {}).filter((x) => x.axis === 'z').map((x) => x.at)), at(list(sink.cuts))];
  if (!same(a, b)) report.bad('cuts', `和沉沒檔的斷點不同：這裡 ${a.join('、') || '沒有'}，sink.json ${b.join('、') || '沒有'}`);
  for (const m of list(sink.magazines)) {
    // 有寫砲塔的先看那一座砲吃哪一庫；砲塔不在 mounts 裡、或這一庫不屬於砲塔，用位置對
    const gun = m.turret ? list(j.mounts).find((x) => x.id === m.turret)?.magazine : null;
    const over = [...zones.values()].some((z) => ['magazine', 'fuel'].includes(z.kind) && z.at[2] - (z.size?.[2] ?? 0) / 2 < m.z1 && z.at[2] + (z.size?.[2] ?? 0) / 2 > m.z0);
    if (!gun && !over) report.bad('zones', `沉沒檔的彈藥庫 ${m.id}（前後 ${m.z0} 到 ${m.z1}）對不到任何彈藥庫分區`);
  }
}

// ── 沉沒檔 ──
function sink(j, c, by) {
  const { report } = c;
  if (!(j.z0 < j.z1)) report.bad('z1', '船尾要在船頭後面（z0 小於 z1）');
  const ids = new Set(list(j.compartments).map((x) => x.id));
  for (const x of list(j.compartments)) for (const to of list(x.to)) if (!ids.has(to)) report.bad(`compartments.${x.id}.to`, `沒有艙 ${to}`);
  for (const x of list(j.magazines)) if (!ids.has(x.id)) report.bad(`magazines.${x.id}`, '沒有同名的艙');
  for (const k of Object.keys(j.openings ?? {})) if (k !== '*' && !ids.has(k)) report.bad(`openings.${k}`, `沒有艙 ${k}`);
  const z = list(j.stations).map((x) => x.z);
  if (z.some((x, i) => i && x <= z[i - 1])) report.bad('stations', '剖面要從船頭排到船尾');
  const d = j.deckMap;
  if (d && (d.y?.length !== d.nz || d.y.some((r) => r.length !== d.nx))) report.bad('deckMap.y', `要 ${d.nz} 排、每排 ${d.nx} 格`);
  if (by.unit && !SHIPS.includes(by.unit.class)) report.bad('', '只有船與潛艦有沉沒檔');
}

// ── 兵器表、武器 ──
function unit(j, c, by) {
  const { report } = c;
  facts(j, report);
  // 沒寫 weapon 的砲座，part 就是武器代號
  list(j.mounts).forEach((m, i) => { if (m && !m.weapon && typeof m.part === 'string') c.refer('weapon', m.part, `mounts.${i}.part`); });
  const h = by.hull;
  if (!h) return;
  const zones = list(h.zones).map((z) => z.zone);
  const known = (z, p) => { if (z !== undefined && !zones.includes(z)) report.bad(p, `船體檔沒有分區 ${z}${c.near(z, zones)}`); };
  list(j.engines).forEach((x) => known(x.zone, `engines.${x.id}.zone`));
  list(j.emits).forEach((x) => known(x.zone, `emits.${x.id}.zone`));
  list(j.mounts).forEach((x, i) => known(x.zone, `mounts.${i}.zone`));
  if (SHIPS.includes(j.class) && !by.sink) report.full('', '船要有 sink.json');
  for (const [n, l] of Object.entries(j.loadouts ?? {})) hang(n, l, h, c);
}
/** 一套掛載：掛點在不在、收不收這一種，擋；多重只列出（設計書二第 4 節之四），標準與加量、單一掛點與合計都算 */
function hang(n, l, h, c) {
  const { report } = c;
  const one = Array.isArray(l);
  const at = (part, i) => ['loadouts', n, part, i].filter((x) => x !== '').join('.');
  const stores = list(one ? l : l.stores);
  for (const [part, all] of [[one ? '' : 'stores', stores], ['plus', list(l.plus)]]) all.forEach((s, i) => {
    const st = h.stations?.[s.station];
    if (!st) { report.bad(`${at(part, i)}.station`, `船體檔沒有掛點 ${s.station}${c.near(s.station, Object.keys(h.stations ?? {}))}`); return; }
    const w = c.look.weapon?.(s.store);
    if (w && st.kinds?.length && !st.kinds.includes(w.class)) report.bad(`${at(part, i)}.store`, `掛點 ${s.station} 只收 ${st.kinds.join('、')}，${s.store} 是 ${w.class}`);
  });
  const k = c.look.get?.('ammo')?.plus ?? 2;
  for (const [name, all] of [['標準', stores], ['加量', l.plus ?? stores.map((s) => ({ ...s, count: Math.ceil(s.count * k) }))]]) {
    const load = new Map();
    for (const s of all) if (h.stations?.[s.station]) load.set(s.station, (load.get(s.station) ?? 0) + (c.look.weapon?.(s.store)?.massKg ?? 0) * s.count);
    const over = (kg, max, who) => { if (kg > max + 1e-6) report.info(`loadouts.${n}`, `${name}：${who}最多 ${Math.round(max)} 公斤，現在 ${Math.round(kg)}`); };
    for (const [id, kg] of load) over(kg, h.stations[id].maxKg ?? Infinity, `掛點 ${id} `);
    over([...load.values()].reduce((x, y) => x + y, 0), Object.values(h.stations ?? {}).reduce((x, st) => x + (st.maxKg ?? Infinity), 0), '全部掛點合計');
  }
}
const GRID = { minM: 'maxM', minRangeM: 'maxRangeM' };
function weapon(j, c) {
  const { report } = c;
  facts(j, report);
  for (const k of ['lock', 'release']) for (const [a, b] of Object.entries(GRID)) if (j[k]?.[a] >= j[k]?.[b]) report.bad(`${k}.${b}`, `要大於 ${a}（${j[k][a]}）`);
  list(j.ammo).forEach((a) => list(a.pen).forEach((x, i, l) => { if (i && x[0] <= l[i - 1][0]) report.bad(`ammo.${a.id}.pen`, '距離要由近排到遠'); }));
}

// ── 場景 ──
const MAX_FINE_M = 25000;
function terrain(j, c, by) {
  const { report } = c;
  const out = j.outer;
  for (const h of [...list(j.height), ...(out?.height ? [out.height] : [])]) if (h.bytes !== h.nx * h.ny * 2) report.bad(`height.${h.id}.bytes`, `要等於格數 × 2（${h.nx} × ${h.ny} × 2 ＝ ${h.nx * h.ny * 2}），現在是 ${h.bytes}`);
  if (j.radiusM > MAX_FINE_M) report.bad('radiusM', `細地形最多 ${MAX_FINE_M} 公尺，更遠的用 outer`);
  if (out) {
    if (!(out.radiusM > j.radiusM) || out.radiusM > 60000) report.bad('outer.radiusM', `要大於細地形的 ${j.radiusM}、不超過 60000，現在是 ${out.radiusM}`);
    if (out.height?.stepM < 60 || out.height?.stepM > 250) report.bad('outer.height.stepM', `要 60–250，現在是 ${out.height.stepM}`);
  }
  for (const z of list(j.zones)) if (list(z.poly).length >= 3 && selfCross(z.poly)) report.bad(`zones.${z.id}.poly`, '邊自己交叉了');
  const base = new Map(list(by.ground?.ground).map((g) => [g.id, g]));
  for (const g of base.size ? list(j.ground) : []) {
    const b = base.get(g.id);
    if (!b) { report.bad(`ground.${g.id}`, `共用的地面種類表沒有這一種${c.near(g.id, base.keys())}`); continue; }
    const diff = Object.keys(g).filter((k) => !same(g[k], b[k]));
    if (diff.length) report.info(`ground.${g.id}`, `和共用表不同：${diff.map((k) => `${k} ${JSON.stringify(b[k])} → ${JSON.stringify(g[k])}`).join('、')}`);
  }
}

// ── 包、時間線、規則包、共用表、效果 ──
function pack(j, c, by) {
  const { report, look } = c;
  if (j.fake && j.id !== '_fake') report.bad('fake', '只有 _fake 可以寫 true');
  for (const n of list(j.needs)) if (look.pack?.(n) === false) report.bad('needs', `沒有包 ${n}`);
  if (by.engine && newer(j.engine, by.engine)) report.bad('engine', `要的引擎 ${j.engine} 比現在的 ${by.engine} 新`);
}
/** 時間線。訊息只寫第幾格，不印那一格寫的代號：檢查的紀錄是公開的，寫錯的可能是鎖住的場 */
function timeline(j, c) {
  const { report, look } = c;
  const known = (name, p, n) => {
    if (typeof name !== 'string') return null;
    if (!/^[a-z0-9-]+\/.+$/.test(name)) { report.bad(p, `第 ${n} 格要寫成「戰役代號/場次」`); return null; }
    const s = look.scene?.(name);
    if (s === null) report.bad(p, `第 ${n} 格寫的，沒有這一場：看戰役代號、場次有沒有打錯`);
    if (s?.tier === 'locked') report.bad(p, `第 ${n} 格是鎖住的，不可以出現`);
    return s;
  };
  const seen = new Set();
  for (const ch of list(j.chapters)) {
    list(ch.scenes).forEach((x, i) => {
      known(x, `chapters.${ch.id}.scenes`, i + 1);
      if (seen.has(x)) report.bad(`chapters.${ch.id}.scenes`, `第 ${i + 1} 格的場出現兩次`);
      seen.add(x);
    });
    if (ch.first && !list(ch.scenes).includes(ch.first)) report.bad(`chapters.${ch.id}.first`, '要是這一章 scenes 裡的一場');
  }
  const line = list(j.mainline);
  mainline(line, report);
  line.forEach((m, i) => {
    const s = known(m.scene, `mainline.${i}.scene`, i + 1);
    if (!s || s.tier === 'locked') return;
    if (s.open === false) report.bad(`mainline.${i}.scene`, '還不在公開名單上（tools/check/public.json），主線不能放');
    if (m.role && !s.roles.includes(m.role)) report.bad(`mainline.${i}.role`, `那一場沒有角色 ${m.role}${c.near(m.role, s.roles)}`);
    if (m.arms && !s.arms.includes(m.arms)) report.bad(`mainline.${i}.arms`, `那一場沒有 ${m.arms}`);
    // 沒寫兵器就照玩家選的：指定的角色每一種兵器都要有，不然選到另一種就開不了
    const lack = m.role && s.roles.includes(m.role) ? (m.arms ? [m.arms] : s.arms).filter((a) => s.arms.includes(a) && s.rolesOf && !s.rolesOf[a]?.includes(m.role)) : [];
    if (lack.length) report.bad(`mainline.${i}.${m.arms ? 'role' : 'arms'}`, `這個角色在那一場沒有 ${lack.join('、')}${m.arms ? '，換一個角色或兵器' : '；玩家選了它就開不了，要寫死 arms 或換一個角色'}`);
  });
}
/** 主線的順序：主線的場（支線跟在它那一場後面）→ 一張終戰卡 → 終戰以後的 */
function mainline(line, report) {
  const say = (i, k, s) => report.bad(`mainline.${i}${k && `.${k}`}`, s);
  const kindOf = (m) => (m.end ? 'end' : m.epilogue ? 'epilogue' : m.side !== undefined ? 'side' : 'main');
  const first = (k, v) => line.findIndex((m) => m[k] === v);
  const end = line.findIndex((m) => m.end);
  let road = null; // 最近一場主線的
  line.forEach((m, i) => {
    if (m.scene !== undefined && first('scene', m.scene) < i) say(i, 'scene', `和第 ${first('scene', m.scene) + 1} 格是同一場，在主線出現兩次`);
    if (m.card !== undefined && first('card', m.card) < i) say(i, 'card', `和第 ${first('card', m.card) + 1} 格同一張，一格一張`);
    if (typeof m.card === 'string' && !m.card.startsWith('line.card.')) say(i, 'card', '過場卡的代號開頭是 line.card.');
    if (m.end) {
      for (const k of ['scene', 'role', 'arms', 'side', 'epilogue']) if (m[k] !== undefined) say(i, k, '終戰卡只寫 card，沒有場可以打');
      if (i > end) say(i, 'end', '終戰卡只有一張');
      return;
    }
    if (m.scene === undefined) say(i, 'scene', '必填：不是終戰卡就要寫是哪一場');
    if (m.epilogue && m.side !== undefined) say(i, 'side', '終戰以後的不可以又是支線');
    if (m.epilogue && (end < 0 || i < end)) say(i, 'epilogue', '終戰以後的要放在終戰卡後面');
    if (!m.epilogue && end >= 0 && i > end) say(i, '', '終戰卡後面只放 epilogue 的場');
    const at = line.findIndex((x) => x.scene === m.side && kindOf(x) === 'main');
    if (kindOf(m) === 'side' && m.side !== road) say(i, 'side', at >= 0 ? `支線要緊接在它掛的那一場（第 ${at + 1} 格）後面` : '主線沒有它寫的那一場，支線掛不上去');
    if (kindOf(m) === 'main') road = m.scene;
  });
  if (line.length && end < 0) report.bad('mainline', '少了終戰卡：{"card":"line.card.…","end":true}');
  if (line.length && !line.some((m) => kindOf(m) === 'main')) report.bad('mainline', '一場主線的都沒有');
}
function rules(j, c) {
  const { report, look } = c;
  const seen = new Set();
  list(j.use).forEach((u, i) => {
    const kind = u.unit ? 'unit' : 'weapon';
    const id = u[kind];
    if (!id) return;
    if (seen.has(id)) report.bad(`use.${i}`, `${id} 選了兩次`);
    seen.add(id);
    const it = look[kind]?.(id);
    if (it && !has(it.variants, u.variant)) report.bad(`use.${i}.variant`, `${id} 沒有變體 ${u.variant}${c.near(u.variant, Object.keys(it.variants ?? {}))}`);
  });
  for (const x of list(j.notYet)) if (seen.has(x)) report.bad('notYet', `${x} 又寫在 use，又說還沒有`);
}
function mode(j, c) {
  for (const x of list(j.nextContact)) if (c.look.command && !c.look.command(x)) c.report.bad('nextContact', `沒有 ${x}`);
}
function fx(j, c) {
  const { report } = c;
  if (typeof j.id === 'string' && j.id.split('.')[0] !== j.family) report.bad('family', `要和編號點號前面一樣：${j.id.split('.')[0]}`);
  if (['blast', 'splash'].includes(j.family)) for (const k of ['chargeKg', 'medium']) if (!list(j.reads).includes(k)) report.bad('reads', `${j.family} 族一定要有 ${k}`);
  if (j.level > j.targetLevel) report.warn('targetLevel', '目標等級比現在低');
}
const sinkKinds = (j, c) => { if (new Set(j.order).size !== list(j.order).length) c.report.bad('order', '同一種寫了兩次'); };

const MORE = { hull, sink, unit, weapon, terrain, pack, timeline, rules, mode, fx, 'sink-kinds': sinkKinds };
/** 只有這幾種放在和自己同名的資料夾裡 */
const NAMED = ['unit', 'weapon', 'hull', 'sink', 'terrain', 'pack', 'rules', 'mode', 'fx', 'overrides'];
/**
 * 查一份檔。format 是 FORMATS 的名字；戰役檔用 campaign.js 的 checkCampaign。
 * look：和戰役檔的一樣，另外可以有 weapon(代號)、pack(代號)、scene("戰役/場次") → { tier, roles, arms, rolesOf, open }，沒有就回傳 null；rolesOf＝兵器 → 有哪幾個角色；open＝在不在公開名單上，不知道就不寫
 * by：旁邊的檔 { name: 資料夾名, unit, hull, sink, terrain, ground, engine }，沒有就不比
 */
export function checkFile(format, j, look = {}, by = {}) {
  const report = makeReport();
  const c = makeChecker(report, look);
  const done = { report, texts: c.texts, refs: c.refs };
  if (!FORMATS[format]) throw new Error(`沒有格式 ${format}，有的是 ${Object.keys(FORMATS).join('、')}`);
  if (format === 'unit' && isBlank(j)) {
    for (const k of ['id', 'class', 'schema', 'model']) if (j[k] === undefined) report.bad(k, '〔兵器表〕必填');
    report.info('', '還沒填兵器表：只有代號與模型，被戰役用到以前要填');
    return done;
  }
  if (format === 'anchors') { checkAnchorFile(j, by.terrain, c); return done; }
  c.object(FORMATS[format], j, '');
  if (!isObj(j)) return done;
  if (by.name && NAMED.includes(format) && typeof j.id === 'string' && j.id.split('.').pop() !== by.name.split('.').pop()) report.bad('id', `要和檔案的位置同名（${by.name}），現在是 ${j.id}`);
  if (!report.count('bad')) MORE[format]?.(j, c, by);
  return done;
}
