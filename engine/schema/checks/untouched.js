// 開戰前選的天氣、時間不可以動到什麼。套上去前後各展開一份來比，不看補丁寫哪一格。
// 戰役檔的每一格都列在 KEEP：null＝可以動；字串＝不可以，字串是動到了什麼；'*'＝只准動一部分，下面另外比。
// 欄位表加一格，這裡沒跟著列，測試會紅（tools/check/test/format-untouched.test.js）：加的人當場決定天氣能不能動它。
import { PICKED } from '../variants.js';
import { segsOf } from '../expand.js';
import { goalOf, taskOf } from './goals.js';
import { countOf } from './numbers.js';
import { anchorsOf } from './fleet.js';
import { spotIn, stand } from '../formation.js';

const byId = (l, id) => l?.find((x) => x.id === id);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const list = (v) => (v === undefined || v === null ? [] : [v].flat());

const [FOES, ARMED, WIN, GEAR, ROUTE, FILE] = ['敵人總數', '敵人的武器與傷況', '輸贏條件', '玩家武器', '路線與輸贏條件', '這一場的登記'];
const all = (thing, ...names) => Object.fromEntries(names.map((n) => [n, thing]));
export const KEEP = {
  戰役檔: {
    ...all(null, 'variants'), ...all('*', 'chains', 'segments'),
    ...all(FILE, 'id', 'schema', 'version', 'tier', 'status', 'allowSwap', 'defaults', 'fictional', 'scaleNote', 'gameAdded', 'text', 'card'),
    date: '年份', rules: '規則包', ...all('誰是敵人', 'sides', 'relations', 'friendlyFire', 'intel'), ...all(GEAR, 'arms', 'substitutes'),
    rampage: '無雙的規則', transits: '路線', choices: '選擇', ...all('難度', 'byDifficulty', 'challenges'), ...all(WIN, 'badges', 'result'), sinkTuning: '船多難沉',
  },
  段: {
    ...all(null, 'id', 'areas'), ...all('*', 'env', 'world', 'groups', 'lanes', 'events', 'roles', 'budget'),
    ...all(WIN, 'play', 'sets', 'carry', 'ifSkipped', 'fresh', 'ceaseFire', 'endWhen'), rampage: FOES, byArms: GEAR,
  },
  環境: { ...all(null, 'time', 'clock', 'moon', 'sea', 'visibilityKm', 'cloud', 'wind'), date: '年份' },
  // 純海面的接點：原有的不可以改（任務問的範圍、線就是它），可以多加
  世界: { ...all(null, 'tideM', 'marksMax'), anchors: '*', ...all('地圖', 'terrain', 'origin', 'latLon', 'radiusKm', 'bounds', 'grids', 'networks') },
  // 敵人的，和輸贏點名的自己人；其他的自己人不比
  分隊: {
    ...all(null, 'id', 'at', 'offset', 'hdg', 'alt', 'speed', 'formation', 'order', 'alert', 'concealed', 'livery', 'name'), ...all('*', 'count', 'unit'),
    ...all(FOES, 'side', 'enter', 'presence', 'promote', 'attrition', 'decoy'), ...all(ARMED, 'initial', 'loadout', 'discipline'),
  },
  角色: {
    ...all(null, 'start', 'order', 'livery'), ifNotChosen: '玩家可以選的角色',
    ...all(WIN, 'side', 'goal', 'onPlayerLost', 'finish', 'passRule', 'play', 'home', 'bar', 'highlight', 'second'),
    ...all(GEAR, 'seat', 'preset', 'unit', 'shareWith', 'initial', 'onDry', 'support', 'fuelRule'),
  },
  動作: { ...all(null, 'env', 'area', 'area-off', 'light', 'report', 'fx', 'order'), ...all('*', 'spawn', 'promote'), ...all(ARMED, 'power', 'zone'), blast: FOES, choice: '選擇', ...all(WIN, 'end', 'bar') },
};

/** 哪一方是玩家的敵人 */
export function foeOf(file, S) {
  const mine = new Set(Object.values(S.roles).map((r) => r.side).filter(Boolean));
  return (side) => file.relations.some(([a, b, k]) => k === 'enemy' && ((a === side && mine.has(b)) || (b === side && mine.has(a))));
}
/** 開場不算真的在場的：背景、佈景、等事件叫的、假目標 */
const kindOf = (g) => [(g.presence ?? 'full') !== 'full' && g.presence, g.enter === 'event' && '等事件', g.decoy && '假目標'].filter(Boolean).join('、');
/** 裡面每一個字串，不管寫在哪一格 */
const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
/** 有沒有一條算噸數、算載什麼、算哪幾種分區，又沒點名是誰 */
const roams = (v) => Boolean(v) && typeof v === 'object' && (Object.entries(v).some(([k, a]) => (['tonnage', 'disabled'].includes(k) || a?.cargo) && a && !a.group) || Object.values(v).some(roams));
const goalsOf = (ch, S) => [ch.goal, ...Object.values(S.roles).map((R) => R.goal)];
const doing = (S) => (S.events ?? []).flatMap((e) => list(e.do).map((a) => ({ when: e.when, a })));

/** 最晚第幾秒一定成立；不一定會成立的是 Infinity。從某件事起算的，連那件事的時刻一起算 */
function latest(c, S, seen = []) {
  if (Array.isArray(c?.any)) return Math.min(...c.any.map((x) => latest(x, S, seen)));
  if (Array.isArray(c?.all)) return Math.max(...c.all.map((x) => latest(x, S, seen)));
  if (typeof c?.t === 'number') return c.t;
  if (!c?.t || Object.keys(c.t).some((k) => !['sec', 'after'].includes(k))) return Infinity;
  if (c.t.after === undefined) return c.t.sec ?? 0;
  const e = seen.includes(c.t.after) ? null : byId(S.events, c.t.after);
  return e ? (c.t.sec ?? 0) + latest(e.when, S, [...seen, e.id]) : Infinity;
}
/** 條件裡每一個秒數，和拿掉秒數以後剩下的樣子；從某個事件起算的，換成那個事件的條件 */
function clockOf(when, S) {
  const secs = [];
  const go = (v, seen) => {
    if (!v || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map((x) => go(x, seen));
    return Object.fromEntries(Object.entries(v).map(([k, x]) => {
      if (k === 't' || k === 'survive-until') { const n = typeof x === 'number' ? { sec: x } : x; secs.push(n?.sec ?? 0); return [k, go({ ...n, sec: 0 }, seen)]; }
      const e = k === 'after' && !seen.includes(x) && byId(S.events, x);
      return [k, e ? [x, go(e.when, [...seen, x])] : go(x, seen)];
    }));
  };
  const shape = JSON.stringify(go(when, []));
  return { secs, shape };
}
/** 這一段最晚打到第幾秒：收場、時間表的結束、限時的輸贏；都沒有就用無雙的場長上限（沒寫是預設 600，有登陸段 720） */
export function limitOf(file, S, ch, pick) {
  const slot = pick.rampage ? 'rampage' : pick.arms;
  const tasks = Object.keys(S.roles).map((r) => taskOf(file, S, ch.goal ?? goalOf(S, r), slot, r)).filter(Boolean);
  const inTime = (c) => (Array.isArray(c?.all) ? Math.min(...c.all.map(inTime)) : Math.min(...Object.values(c ?? {}).map((a) => (a?.after === undefined && a?.within) || Infinity)));
  // 一個角色一個上限，取最晚的那一個
  const task = tasks.length ? Math.max(...tasks.map((g) => Math.min(latest(g.lose, S), inTime(g.win)))) : Infinity;
  const own = Math.min(latest(S.endWhen, S), ...doing(S).filter(({ a }) => a.end !== undefined && !a.ask).map(({ when }) => latest(when, S)), task);
  const cap = S.rampage?.failAfterSec ?? file.rampage?.failAfterSec ?? (file.segments.some((x) => x.play === 'landing') ? 720 : 600);
  const most = typeof cap === 'number' ? cap : cap[pick.rampage === 3 ? 'x3' : 'x2'];
  return pick.rampage || own === Infinity ? Math.min(own, most) : own;
}

/** 誰進場、最晚什麼時候：時間表叫的、背景換成真的、走廊、命令放出來的。只看 watch 的那幾隊 */
function arrivals(S, watch, look) {
  const out = [];
  const each = (names) => list(names).flatMap((n) => S.sets?.[n] ?? [n]).filter(watch);
  const put = (names, how, when, more = {}) => { for (const n of each(names)) out.push({ key: `${n}${how}`, name: n, when, ...more }); };
  const orders = (o, when) => { for (let x = o; x; x = x.then) if (x.do === 'launch') put(x.group, `（放出 ${x.count ?? '全部'}）`, when); };
  for (const g of S.groups) orders(g.order, { t: 0 });
  for (const { when, a } of doing(S)) {
    put(a.spawn, '', when);
    put(a.promote, `（背景換成真的 ${a.count ?? '全部'}）`, when);
    if (a.order) orders(a.to, when);
  }
  for (const l of S.lanes ?? []) for (const w of l.waves) {
    const g = byId(S.groups, w.group);
    const speed = g?.speed ?? look.unit?.(g?.unit)?.move?.[0]?.params?.cruise;
    // 排在後面的還要多久
    put(w.group, '', { t: w.arriveAt + (speed ? (countOf(g) - 1) * (w.spacingM ?? 200) / speed : 0) });
  }
  return out.map((x) => ({ ...x, at: latest(x.when, S), ...clockOf(x.when, S) })).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.at - b.at));
}
/** 晚到的，離這一場打完至少還要這麼久 */
const STAY_SEC = 60;
/** 早到、晚一點到都可以；到的時候這一場快打完了、或不一定會來，不行。原本就更晚的照舊 */
function late(x, y, end) {
  const limit = Math.max(0, end - STAY_SEC);
  const ok = (was, now) => now <= Math.max(limit, was);
  if (x.at < Infinity) return y.at === Infinity ? '改成不一定會來' : ok(x.at, y.at) ? '' : `最晚第 ${Math.round(y.at)} 秒才到，這一場最晚打到第 ${Math.round(end)} 秒`;
  if (y.at <= limit) return '';
  if (x.shape !== y.shape) return '換了進場的條件';
  const i = y.secs.findIndex((s, n) => !ok(x.secs[n], s));
  return i < 0 ? '' : `條件裡的秒數改成 ${y.secs[i]}，這一場最晚打到第 ${Math.round(end)} 秒`;
}

/** 天氣、時間：表裡寫不可以的都不行。before＝同一種玩法沒有這一格的 */
export function checkUntouched(before, after, ch, pick, id, look, report) {
  const what = PICKED[byId(before.variants, id).set].name;
  compare(before, after, ch, pick, look, (where, thing) => report.bad(`variants.${id}.patch`, `${what}不可以動到${thing}：${where}`));
}
/** 只給一種兵器的變化：敵人的數目、誰會進場都不可以變，不然兩種兵器的敵人不一樣多。其他的可以動 */
export function checkFoes(before, after, ch, pick, id, look, report) {
  compare(before, after, ch, pick, look, (where, thing) => { if (thing === FOES) report.bad(`variants.${id}.arms`, `只給一種兵器的變化不可以動到${thing}：${where}`); });
}
/** 前後比一次，動到的一件叫一次 no(哪一格, 動到了什麼) */
function compare(before, after, ch, pick, look, no) {
  /** 一件東西的每一格，照 KEEP 比 */
  const keep = (table, x, y, at) => { for (const [k, thing] of Object.entries(KEEP[table])) if (thing && thing !== '*' && !same(x?.[k], y?.[k])) no(at ? `${at}.${k}` : k, thing); };
  keep('戰役檔', before, after, '');
  if (!same(byId(before.chains, ch.id), byId(after.chains, ch.id))) no(`chains.${ch.id}`, ROUTE);
  for (const S0 of segsOf(before, ch)) {
    const S = byId(after.segments, S0.id);
    const q = `segments.${S0.id}`;
    if (!S) { no(q, ROUTE); continue; }
    keep('段', S0, S, q);
    keep('環境', S0.env, S.env, `${q}.env`);
    keep('世界', S0.world, S.world, `${q}.world`);
    for (const [k, a] of Object.entries(S0.world.anchors ?? {})) if (!same(a, S.world.anchors?.[k])) no(`${q}.world.anchors.${k}`, '地圖');
    const share = (X) => (X.budget ?? []).filter((b) => /^(attackers|slots|inflight)\./.test(b.item)).map((b) => [b.item, b.to, b.when]);
    if (!same(share(S0), share(S))) no(`${q}.budget`, '同時進攻的名額');

    // 分隊：敵人的，和輸贏點名的
    const ends = doing(S0).filter(({ a }) => a.end !== undefined || a.bar !== undefined);
    const asked = new Set(strings([goalsOf(ch, S0), Object.values(S0.roles).map((R) => [R.home, R.bar, R.onPlayerLost, R.start?.on]), S0.endWhen, S0.ceaseFire, S0.carry, ends]).flatMap((n) => S0.sets?.[n] ?? [n]));
    // 沒點名也會看到每一艘的兵器表：噸數、載什麼、哪幾種分區
    const specs = roams(goalsOf(ch, S0));
    const foe = foeOf(before, S0);
    const watch = (n) => asked.has(n) || [S0, S].some((X) => foe(byId(X.groups, n)?.side));
    const size = (X, n) => { const g = byId(X.groups, n); return g ? { n: countOf(g), by: g.count?.table && g.count, as: [g.side, kindOf(g)].filter(Boolean).join('・') } : { n: 0 }; };
    for (const n of new Set([...S0.groups, ...S.groups].map((g) => g.id).filter(watch))) {
      const [a, b] = [size(S0, n), size(S, n)];
      const at = `${q}.groups.${n}`;
      const thing = foe(byId(S0.groups, n)?.side) || foe(byId(S.groups, n)?.side) ? FOES : WIN;
      if (a.n !== b.n || !same(a.by, b.by)) no(`${at}（${a.as ?? b.as}）從 ${a.n} 變 ${b.n}`, thing);
      const [g0, g] = [byId(S0.groups, n), byId(S.groups, n)];
      if (!g0 || !g) continue;
      keep('分隊', g0, g, at);
      if (g0.unit !== g.unit) {
        const [u0, u] = [look.unit?.(g0.unit)?.class, look.unit?.(g.unit)?.class];
        if (asked.has(n) || specs) no(`${at}.unit，輸贏要看它`, WIN); else if (u0 && u && u0 !== u) no(`${at}.unit 從 ${u0} 換成 ${u}`, FOES);
      }
      // 相對某一隊的（offset）換算以後再看
      const reach = (X) => { const spot = spotIn(anchorsOf(X, look)); const { at } = byId(stand(X, spot).groups, n); return Math.max(0, ...(Array.isArray(at) && typeof at[0] !== 'number' ? at : [at]).map((x) => spot(x)?.at).filter(Boolean).map((p) => Math.hypot(p[0], p[1]))); };
      const edge = (S.world.radiusKm ?? 40) * 1000;
      if (thing === FOES && reach(S) > Math.max(edge, reach(S0))) no(`${at}.at 放到戰場外面`, thing);
    }

    // 誰進場、什麼時候
    const [was, now] = [arrivals(S0, watch, look), arrivals(S, watch, look)];
    const say = (l) => l.map((x) => x.key).join('、') || '沒有';
    if (say(was) !== say(now)) no(`${q} 進場的從 ${say(was)} 變 ${say(now)}`, FOES);
    else { const limit = limitOf(before, S0, ch, pick); was.forEach((x, i) => { const why = late(x, now[i], limit); if (why) no(`${q} 的 ${x.name} ${why}`, FOES); }); }
    // 要放飛機、登陸艇的那幾隊：中途再下別的命令，會把放出來的蓋掉
    const carriers = S0.groups.filter((g) => watch(g.id) && JSON.stringify([g.order, doing(S0).filter(({ a }) => list(a.order).includes(g.id)).map(({ a }) => a.to)]).includes('"launch"')).map((g) => g.id);
    const told = (X) => doing(X).filter(({ a }) => list(a.order).flatMap((n) => X.sets?.[n] ?? [n]).some((n) => carriers.includes(n)) && a.to?.do !== 'launch').map(({ when, a }) => [when, a.order, a.to]);
    if (!same(told(S0), told(S))) no(`${q}.events 改了 ${carriers.join('、')} 的命令，它要放東西出來`, FOES);

    // 時間表其他的動作；輸贏從哪個事件起算，那個事件也不可以動
    for (const [k, thing] of Object.entries(KEEP.動作)) if (thing && thing !== '*') {
      const mine = (X) => doing(X).filter(({ a }) => a[k] !== undefined).map(({ when, a }) => [when, a]);
      if (!same(mine(S0), mine(S))) no(`${q}.events 的 ${k}`, thing);
    }
    for (const e of S0.events ?? []) if (asked.has(e.id) && !same(e.when, byId(S.events, e.id)?.when)) no(`${q}.events.${e.id}，輸贏從它起算`, WIN);

    for (const r of new Set([...Object.keys(S0.roles), ...Object.keys(S.roles)])) {
      if (!S0.roles[r] || !S.roles[r]) no(`${q}.roles.${r}`, '玩家可以選的角色'); else keep('角色', S0.roles[r], S.roles[r], `${q}.roles.${r}`);
    }
  }
}
