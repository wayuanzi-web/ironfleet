// 前段帶進這一段的：帶進來的單位、數量、彈剩幾成。單位身上的狀態由核心的 carryIn 算，這裡補核心不認識的兩件事：
// 彈剩幾成要知道那一架當時掛哪一套；無雙多出來的敵人，前段乘過就不再乘，用數量換算的先換回沒開無雙時的數量。
import { fitStores, openRun, unitOf } from './run.js';
import { asked } from './route.js';

const byId = (l, id) => l?.find((x) => x.id === id);
const seat = (S, n) => (S.roles?.[n]?.shareWith ? seat(S, S.roles[n].shareWith) : n);
/** 這個名字是哪幾隊：合稱、共用的角色，和核心 carryIn 認的一樣 */
const members = (S, names) => [names].flat().flatMap((n) => S.sets?.[n] ?? [seat(S, n)]);
/** 進場表裡管這一隊的那一筆（檔案的寫法） */
const lineOf = (S, group) => S.rampage?.scale?.find((x) => members(S, x.group).includes(group));
/** 這幾種結局有剩一點就算一個；其他的（沉了、清掉了）要滿一個才算，免得看起來像全滅 */
const UP = ['alive', 'ok'];

/**
 * 玩家與電腦開的角色帶哪一套。加量、自己配的，在兵器表多寫一套（名字＋"+plus"、"custom"），核心照名字拿。
 * 自己配的有掛不上的：拿掉，場照開，missing 說是哪幾樣；一樣都不剩就用預設。
 */
export function loadoutOf(u, run, file, role, chosen, lib, id) {
  const own = file.arms[run.arms];
  const names = Object.keys(u.loadouts);
  const listed = (own.loadouts ?? own.recommend)?.[role]?.[0];
  const pick = typeof chosen === 'string' ? { name: chosen } : chosen ?? {};
  const { stores, dropped } = pick.stores ? fitStores(pick.stores, id, lib) : { stores: [], dropped: [] };
  const missing = dropped.length ? { missing: dropped } : {};
  let name = pick.name ?? listed ?? (run.arms === 'breakthrough' ? names.find((n) => u.loadouts[n].recommended) : undefined) ?? 'default';
  if (stores.length) { name = names.includes('custom') ? 'custom+own' : 'custom'; u.loadouts[name] = { stores }; }
  if (!names.length && !stores.length) return { loadout: 'default', ...missing };
  if (!Object.hasOwn(u.loadouts, name)) throw new Error(`沒有掛載 ${name}，有的是 ${names.join('、')}`);
  const l = u.loadouts[name];
  const more = run.arms === 'breakthrough' ? pick.ammo ?? own.ammoDefault ?? 'plus' : 'standard';
  if (more !== 'plus') return { loadout: name, ...missing };
  const k = lib.get('ammo')?.plus ?? 2;
  u.loadouts[`${name}+plus`] = { ...l, stores: l.plus ?? l.stores.map((s) => ({ ...s, count: Math.ceil(s.count * k) })) };
  return { loadout: `${name}+plus`, ...missing };
}
/** 彈剩幾成：打完一發少一發的（魚雷、炸彈、飛彈、砲彈）剩的除以原本帶的；只有機槍、高射砲的才看它們 */
function leftOf(past, u) {
  const spec = past.lib.unit(u.unit);
  const table = { loadouts: Object.fromEntries(Object.entries(spec.loadouts ?? {}).map(([k, l]) => [k, Array.isArray(l) ? { stores: l } : l])) };
  const had = {};
  for (const s of table.loadouts[tookOf(past, u, table)]?.stores ?? []) had[s.store] = (had[s.store] ?? 0) + s.count;
  for (const m of spec.mounts ?? []) if (m.rounds) had[m.weapon ?? m.part] = (had[m.weapon ?? m.part] ?? 0) + m.rounds;
  const some = Object.keys(had).filter((w) => past.lib.weapon(w)?.class !== 'store');
  const big = some.filter((w) => !['gun', 'flak'].includes(past.lib.weapon(w)?.class));
  const sum = (o) => (big.length ? big : some).reduce((n, w) => n + (o[w] ?? 0), 0);
  return sum(had) ? Math.min(1, sum(u.ammo) / sum(had)) : 1;
}
/** 那一架在那一段帶哪一套，照它是誰認，不照機型：角色照開場時的算法（玩家選的只算玩家那一個），分隊照它自己寫的 */
function tookOf({ run, file, S, lib }, u, table) {
  if (!S.roles[u.group]) return byId(S.groups, u.group)?.loadout ?? 'default';
  const s = run.path.at(-1);
  return loadoutOf(table, run, file, u.group, u.group === s.role ? s.loadout : null, lib, unitOf(file, S, run.arms, u.group)).loadout;
}

/**
 * 這一段（run.path 的最後一步）開場時：carry＝核心 carryIn 算的（沒有帶入是 null），numbers 換好了；
 * count(隊)＝這一隊原來幾個；grown[隊]＝前段已經乘過無雙的：全部幾個、前段那一筆進場表管哪幾隊、依序是誰
 */
export function bring(run, file, campaign, core, lib) {
  const S = byId(file.segments, run.path.at(-1).seg);
  const grown = {};
  const count = (id) => {
    if (grown[id]) return grown[id].count;
    const n = byId(S.groups, id)?.count ?? 1;
    return typeof n === 'number' ? n : core.howMany(n, carry?.numbers ?? {});
  };
  const out = { run, file, S, lib, count, grown };
  if (!S.carry?.length) return { ...out, carry: null };
  if (!core.carryIn || !core.applyCarry || !core.howMany) throw new Error('這一段有 carry，要核心的 carryIn、applyCarry、howMany');
  const holds = core.holdsBefore?.(run, campaign);
  // 核心只給機型，認不出是哪一架帶的，所以彈剩幾成先放 1，下面再算
  const carry = core.carryIn(run, file, { settle: core.settle, full: () => 1, ...(holds && { holds: (when) => holds(asked(when, file)) }) });
  // 和核心同一條規則：寫步驟＝那一步；寫段＝最近走過的那一次
  const walked = run.path.slice(0, -1).map((s, i) => ({ ...s, i })).filter((s) => s.kind === 'seg' && s.result);
  const find = (from) => walked.findLast((s) => s.step === from) ?? walked.findLast((s) => s.seg === from);
  // 那一段開場時的樣子：把紀錄截到那一步再算一次。三段連著帶的，會一路算回第一段
  const memo = new Map();
  const back = (i) => {
    if (!memo.has(i)) {
      const past = { ...run, path: run.path.slice(0, i + 1).map((s, k) => (k === i ? { ...s, result: null } : s)) };
      const then = openRun(past, campaign);
      memo.set(i, bring(past, then.file, campaign, core, then.lib));
    }
    return memo.get(i);
  };
  const unitsIn = (s, past, name) => s.result.units.filter((u) => members(past.S, name).includes(u.group));
  for (const c of S.carry) {
    const s = find(c.from);
    const key = c.group ? members(S, c.group)[0] : c.as;
    if (!s || carry.from?.[key] !== s.step) continue;
    if (c.group) {
      if (!run.rampage || S.roles[key] || carry.groups[key].skipped) continue;
      const past = back(s.i);
      const from = members(past.S, c.group);
      const line = lineOf(past.S, from[0]);
      if (line) grown[key] = { count: from.reduce((n, g) => n + past.count(g), 0), total: carry.groups[key].units.length, with: members(past.S, line.group), queue: line.queue ?? [] };
    } else if (c.count?.ammo) {
      const u = unitsIn(s, back(s.i), c.count.ammo).at(-1);
      if (u) carry.numbers[key] = leftOf(back(s.i), u);
    } else if (c.count?.group && run.rampage) {
      const past = back(s.i);
      const { state = 'alive' } = c.count;
      const all = unitsIn(s, past, c.count.group);
      if (!all.some((u) => lineOf(past.S, u.group))) continue;
      // 一隊一隊換：那一隊有幾成是這種結局 × 原來幾個。有幾成只有核心會判，所以一次問一隊
      const have = [...new Set(all.map((u) => u.group))].reduce((n, g) => {
        const of = all.filter((u) => u.group === g).length;
        const got = core.carryIn(run, { ...file, segments: file.segments.map((x) => (x === S ? { ...S, carry: [{ from: s.step, count: { group: g, state }, as: 'n' }] } : x)) }).numbers.n;
        return n + (lineOf(past.S, g) ? (got * past.count(g)) / of : got);
      }, 0);
      carry.numbers[key] = UP.includes(state) ? Math.ceil(have - 1e-9) : Math.floor(have + 1e-9);
    }
  }
  return { ...out, carry };
}
