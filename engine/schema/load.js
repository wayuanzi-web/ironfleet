// 從代號找到檔、升到現在的版本、套變體與規則包。讀檔的那一支由外面傳進來：read(路徑) → 物件，沒有這個檔就回傳 undefined。
import { upgrade } from './migrate.js';
import { merge } from './checks/local.js';
import { isBlank } from './checks/files.js';
import { isObj } from './shape.js';

/** "包.名字@變體" → [包, 名字, 變體] */
export function splitId(id) {
  const [, pack, name, variant] = /^(?:(_?[a-z]+)\.)?([a-z0-9-]+)(?:@(.+))?$/.exec(id) ?? [];
  return [pack, name, variant];
}
const inUnits = (file) => (id) => { const [p, n] = splitId(id); return p && `packs/${p}/units/${n}/${file}.json`; };
/** 一種檔放在哪裡 */
export const PATHS = {
  campaign: (id) => { const [p, n] = splitId(id); return p && `packs/${p}/campaigns/${n}.json`; },
  overrides: (id) => { const [p, n] = splitId(id); return p && `packs/${p}/overrides/${n}.json`; },
  rules: (id) => { const [p, n] = splitId(id); return p && `packs/${p}/rules/${n}.json`; },
  unit: inUnits('unit'), weapon: inUnits('weapon'), hull: inUnits('hull'), sink: inUnits('sink'),
  pack: (id) => `packs/${id}/pack.json`,
  timeline: (id) => `packs/${id}/timeline.json`,
  terrain: (id, pack) => `packs/${pack}/terrain/${id}/terrain.json`,
  anchors: (id, pack) => `packs/${pack}/terrain/${id}/anchors.json`,
  mode: (id) => `modes/${id}/mode.json`,
  fx: (id) => `packs/common/fx/${id}/fx.json`,
  ground: () => 'packs/common/rules/ground.json', score: () => 'packs/common/rules/score.json',
  ammo: () => 'packs/common/rules/ammo.json', 'sink-kinds': () => 'packs/common/rules/sink.json',
};
/** 變體合併好；沒有那個變體回傳 undefined */
export function withVariant(j, variant) {
  if (!j || !variant) return j;
  if (!isObj(j.variants) || !Object.hasOwn(j.variants, variant)) return undefined;
  const { variants, ...base } = j;
  return merge(base, variants[variant]);
}

/**
 * 一間資料室。pack＝目前這個戰區（場景代號不寫包名，先在自己的包找，再找 common 與 others）
 * rules＝照順序套的規則包：兵器與武器沒寫 @變體 的，用規則包選的那一個，後面的蓋前面的
 */
export function makeLibrary(read, { pack = 'common', others = [], rules = [] } = {}) {
  const cache = new Map();
  const file = (format, path) => {
    if (!path) return undefined;
    if (!cache.has(path)) { const j = read(path); cache.set(path, j === undefined ? undefined : upgrade(format, j).file); }
    return cache.get(path);
  };
  const get = (format, id = '') => file(format, PATHS[format](id, pack));
  const packs = [...new Set([pack, 'common', ...others])];
  const place = (format, id) => packs.map((p) => file(format, PATHS[format](id, p))).find(Boolean);
  const chosen = new Map();
  for (const r of rules) for (const u of get('rules', r)?.use ?? []) chosen.set(u.unit ?? u.weapon, u.variant);
  const varied = (format) => (id) => {
    const [p, n, v] = splitId(id);
    return withVariant(get(format, id), v ?? chosen.get(`${p}.${n}`));
  };
  const [unit, weapon] = [varied('unit'), varied('weapon')];
  const HAS = {
    unit: (id) => { const u = get('unit', id); return !u ? false : isBlank(u) ? '這個兵器的 unit.json 還沒填，只有代號' : unit(id) ? true : `這個兵器沒有變體 ${splitId(id)[2]}`; },
    weapon: (id) => (!get('weapon', id) ? false : weapon(id) ? true : `這個武器沒有變體 ${splitId(id)[2]}`),
    rule: (id) => Boolean(get('rules', id)),
    // 還沒有任何效果、任何座位檔以前，沒辦法說誰不在
    fx: (id) => (read('packs/common/fx/defaults.json') === undefined ? undefined : Boolean(get('fx', id))),
    seat: (id) => (read('engine/schema/pad/vocab.json') === undefined ? undefined : !/(^|\/)package$/.test(id) && read(`seats/${id}.json`) !== undefined),
    terrain: (id) => id === 'open-sea' || Boolean(place('terrain', id)),
  };
  return {
    get, unit, weapon,
    hull: (id) => get('hull', id),
    sink: (id) => get('sink', id),
    /** 這個兵器、武器實際用哪一個變體；沒有就是 null */
    variantOf: (id) => { const [p, n, v] = splitId(id); return v ?? chosen.get(`${p}.${n}`) ?? null; },
    terrain: (id) => place('terrain', id),
    anchors: (id) => place('anchors', id),
    tides: (id) => place('terrain', id)?.tides,
    has: (kind, id) => HAS[kind]?.(id),
  };
}
/** 替換表：打包的最後一層。關著的時候原樣交回去 */
export function applyOverrides(campaign, table) {
  if (!table?.on) return campaign;
  const swapUnit = (u) => table.units?.[u] ?? u;
  const at = (s) => { const n = s.slice(1); return Object.hasOwn(table.anchors ?? {}, n) ? `@${table.anchors[n]}` : s; };
  const go = (v, key) => {
    if (Array.isArray(v)) return v.map((x) => go(x, key));
    if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, go(x, k)]));
    if (typeof v !== 'string') return v;
    if (v[0] === '@') return at(v);
    if (key === 'terrain') return table.terrain?.[v] ?? v;
    return swapUnit(v);
  };
  const out = go(campaign);
  for (const S of out.segments) {
    for (const g of S.groups ?? []) if (table.livery?.[g.id]) g.livery = table.livery[g.id];
    for (const [r, R] of Object.entries(S.roles ?? {})) if (table.livery?.[r]) R.livery = table.livery[r];
  }
  return out;
}
/** 替換表本身：換過去的要同一類、同一組分區；換場景要對照到用過的每一個接點。used：這一場用到的接點名（不含 @） */
export function checkOverrides(table, campaign, lib, used, report) {
  for (const [a, b] of Object.entries(table.units ?? {})) {
    const [x, y] = [lib.unit(a), lib.unit(b)];
    if (!x || !y) { report.bad(`units.${a}`, `找不到 ${x ? b : a}`); continue; }
    if (x.class !== y.class) report.bad(`units.${a}`, `不同類：${x.class} 換成 ${y.class}`);
    const zones = (id) => (lib.hull(id)?.zones ?? []).map((z) => z.zone).sort().join();
    if (zones(a) !== zones(b)) report.bad(`units.${a}`, `${b} 的分區名稱和 ${a} 不同`);
  }
  const names = new Set(campaign.segments.map((S) => S.world?.terrain));
  for (const [a, b] of Object.entries(table.terrain ?? {})) {
    if (!names.has(a)) report.bad(`terrain.${a}`, '這一場沒有用到這個場景');
    const to = lib.anchors(b);
    if (!to) { report.bad(`terrain.${a}`, `沒有場景 ${b}`); continue; }
    for (const n of used(a)) {
      const t = table.anchors?.[n] ?? n;
      if (!to.anchors[t] && !to.sets?.[t]) report.bad(`anchors.${n}`, `換到 ${b} 以後，這一場用到的 ${n} 沒有對照`);
    }
  }
}
