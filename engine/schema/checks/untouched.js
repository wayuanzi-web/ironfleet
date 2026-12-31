// 開戰前選的天氣、時間可以改哪些格：只有 KEEP 裡寫 null 的可以，其他一律擋；整隊、整張清單也不可以換掉。
// 這樣天氣套在最後，也洗不掉前面抽籤、選項加上去的東西。敵人的總數、進場、命令，輸贏、路線、玩家武器都不在可以改的裡面。
// 字串＝不可以，字串是動到了什麼；'*'＝裡面再分。欄位表加一格，這裡沒跟著列，測試會紅（tools/check/test/format-untouched.test.js）：加的人當場決定天氣能不能動它。
import { PICKED } from '../variants.js';
import { pathOf } from '../patch.js';
import { CONDITIONS } from '../tables/index.js';
import { segsOf } from '../expand.js';

const byId = (l, id) => l?.find((x) => x.id === id);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const list = (v) => (v === undefined || v === null ? [] : [v].flat());
const isObj = (v) => v !== null && typeof v === 'object';

const [FOES, COME, TOLD, ARMED, WIN, GEAR, ROUTE, FILE, MAP] = ['敵人總數', '敵人什麼時候來', '命令', '敵人的武器與傷況', '輸贏條件', '玩家武器', '路線與輸贏條件', '這一場的登記', '地圖'];
const all = (thing, ...names) => Object.fromEntries(names.map((n) => [n, thing]));
export const KEEP = {
  戰役檔: {
    segments: '*', chains: ROUTE, transits: '路線', choices: '選擇', variants: '別的變化',
    ...all(FILE, 'id', 'schema', 'version', 'tier', 'status', 'allowSwap', 'defaults', 'fictional', 'scaleNote', 'gameAdded', 'text', 'card'),
    date: '年份', rules: '規則包', ...all('誰是敵人', 'sides', 'relations', 'friendlyFire', 'intel'), ...all(GEAR, 'arms', 'substitutes'),
    rampage: '無雙的規則', ...all('難度', 'byDifficulty', 'challenges'), ...all(WIN, 'badges', 'result'), sinkTuning: '船多難沉',
  },
  段: {
    ...all('*', 'env', 'world', 'areas', 'groups', 'lanes', 'events', 'roles'),
    ...all(WIN, 'play', 'sets', 'carry', 'ifSkipped', 'fresh', 'ceaseFire', 'endWhen'), rampage: FOES, byArms: GEAR, id: ROUTE, budget: '同時進攻的名額',
  },
  環境: { ...all(null, 'time', 'clock', 'moon', 'sea', 'visibilityKm', 'cloud', 'wind'), date: '年份' },
  // 純海面的接點：原有的不可以改（任務問的範圍、線就是它），可以多加
  世界: { tideM: null, anchors: '*', ...all(MAP, 'terrain', 'origin', 'latLon', 'radiusKm', 'bounds', 'grids', 'networks', 'marksMax') },
  分隊: {
    ...all(null, 'at', 'hdg', 'alt', 'alert', 'livery', 'name'), unit: '*',
    ...all(FOES, 'id', 'side', 'count', 'presence', 'promote', 'attrition', 'decoy'), enter: COME, ...all(TOLD, 'order', 'speed', 'formation'),
    ...all(ARMED, 'initial', 'loadout', 'discipline', 'concealed'),
  },
  走廊: { ...all(null, 'path', 'altM'), id: FOES, waves: COME },
  角色: {
    livery: null, start: '*', ifNotChosen: '玩家可以選的角色', order: TOLD,
    ...all(WIN, 'side', 'goal', 'onPlayerLost', 'finish', 'passRule', 'play', 'home', 'bar', 'highlight', 'second'),
    ...all(GEAR, 'seat', 'preset', 'unit', 'shareWith', 'initial', 'onDry', 'support', 'fuelRule'),
  },
  開始: { alt: null, ...all('玩家從哪裡開始', 'from', 'at', 'on', 'hdg', 'speed', 'depth') },
  // 只放可以動的動作的事件，整件都可以改；混著別的，只有可以動的那幾個動作可以改
  動作: { ...all(null, 'env', 'area', 'area-off', 'light', 'report', 'fx'), ...all(COME, 'spawn', 'promote'), blast: FOES, order: TOLD, ...all(ARMED, 'power', 'zone'), choice: '選擇', ...all(WIN, 'end', 'bar') },
};
/** 清單裡有名字的那幾種：整張清單、整個一筆換掉，算動到什麼 */
const WHOLE = { groups: ['分隊', FOES], lanes: ['走廊', COME], roles: ['角色', '玩家可以選的角色'] };

/** 哪一方是玩家的敵人 */
export function foeOf(file, S) {
  const mine = new Set(Object.values(S.roles).map((r) => r.side).filter(Boolean));
  return (side) => file.relations.some(([a, b, k]) => k === 'enemy' && ((a === side && mine.has(b)) || (b === side && mine.has(a))));
}

/** 這一筆補丁改的格子可不可以：可以是 null，不可以回傳動到了什麼。只看路徑；事件、位置、換型要套完才看得出來，在下面比 */
function cellOf(file, x) {
  const whole = (thing) => [thing, '要一格一格改，不可以整個換掉'];
  const [top, seg, part, name, cell, sub] = pathOf(x).split('.');
  const n = pathOf(x).split('.').length;
  if (KEEP.戰役檔[top] !== '*') return [KEEP.戰役檔[top] ?? FILE];
  if (n < 3) return whole(ROUTE);
  const thing = KEEP.段[part];
  if (thing !== '*') return [thing ?? ROUTE];
  if (part === 'areas' || part === 'events') return n > 3 || 'add' in x ? null : whole(part === 'areas' ? '別層放的遮蔽區' : COME);
  if (part === 'env' || part === 'world') {
    if (n < 4) return whole(part === 'env' ? '整份環境' : MAP);
    const at = KEEP[part === 'env' ? '環境' : '世界'][name];
    if (at !== '*') return at === null ? null : [at ?? MAP];
    return n > 4 && byId(file.segments, seg)?.world?.anchors?.[cell] === undefined ? null : n > 4 ? [MAP] : whole(MAP);
  }
  const [table, lost] = WHOLE[part];
  if (n < 5) return whole(lost);
  const at = KEEP[table][cell];
  if (at === '*' && cell === 'start') return n < 6 ? whole('玩家從哪裡開始') : KEEP.開始[sub] === null ? null : [KEEP.開始[sub] ?? ROUTE];
  return at === null || at === '*' ? null : [at ?? lost];
}
/** 一格天氣的補丁裡，改到不可以改的格子的那幾筆，一筆一句 */
export const badCells = (file, v) => (Array.isArray(v.patch) ? v.patch : []).filter((x) => typeof pathOf(x ?? {}) === 'string').map((x) => [x, cellOf(file, x)]).filter(([, why]) => why).map(([x, [thing, how]]) => `${PICKED[v.set].name}不可以動到${thing}：${pathOf(x)}${how ? `，${how}` : ''}`);

const acts = (e) => list(e?.do);
const kindsOf = (a) => Object.keys(a).filter((k) => k in KEEP.動作);
const isSky = (a) => kindsOf(a).length > 0 && kindsOf(a).every((k) => KEEP.動作[k] === null);
/** 事件裡不是天氣的部分；整件都是天氣就是 null */
const hard = (e) => { const l = acts(e).filter((a) => !isSky(a)); return e && (l.length || !acts(e).length) ? { ...e, do: l } : null; };
/** 裡面每一個「從哪件事起算」 */
const afters = (v) => (isObj(v) ? Object.entries(v).flatMap(([k, x]) => (k === 'after' && typeof x === 'string' ? [x] : afters(x))) : []);
/** 時刻不可以動的天氣事件：輸贏、別的事件從它起算，隔著一件天氣事件的也算 */
function tiedTo(file, S) {
  const soft = (S.events ?? []).filter((e) => !hard(e));
  const tied = new Set([...afters([file.chains, file.choices, file.badges, { ...S, events: (S.events ?? []).filter(hard) }])]);
  for (let n = -1; n !== tied.size;) { n = tied.size; for (const e of soft) if (tied.has(e.id)) for (const a of afters(e.when)) tied.add(a); }
  return tied;
}

/** 只算「有幾個」的條件：點名的隊換成同一類的另一型，算法一樣。點名分區、載什麼的不算 */
const COUNTS = ['sink', 'destroy', 'cleared', 'doomed', 'shoot-down', 'hit', 'streak', 'strafe-chain', 'protect', 'protect-failed', 'survive', 'escort', 'deny-arrival', 'reach', 'enemy-withdraw', 'forced-turn', 'close', 'dive'];
/** 條件拆成一條一條：[代號, 參數]。`win`、`sequence` 只是包著別的條件，看裡面的就好 */
const rules = (v) => (!isObj(v) ? [] : Array.isArray(v) ? v.flatMap(rules) : Object.entries(v).flatMap(([k, a]) => [...(Object.hasOwn(CONDITIONS, k) && !['win', 'sequence'].includes(k) ? [[k, isObj(a) ? a : {}]] : []), ...rules(a)]));
const strings = (v) => (typeof v === 'string' ? [v] : isObj(v) ? Object.values(v).flatMap(strings) : []);
/** 這一隊不可以換一型的原因；可以換是空字串 */
function fixedUnit(file, ch, S, id) {
  const meant = (v) => strings(v).flatMap((n) => S.sets?.[n] ?? [n]).some((n) => n === id || n === 'any');
  const roles = Object.values(S.roles);
  for (const [k, a] of rules([ch.goal, ch.steps, roles.map((R) => [R.goal, R.bar, R.onPlayerLost]), S.endWhen, (S.events ?? []).filter(hard), file.choices, file.badges])) {
    const loose = COUNTS.includes(k) && !a.part && !a.cargo;
    if (!loose && (meant(a) || (a.group === undefined && 'group' in CONDITIONS[k].args && !COUNTS.includes(k)))) return `輸贏或事件的 ${k} 要看它是哪一型`;
  }
  if (meant([roles.map((R) => [R.home, R.start?.on, R.onDry]), S.ceaseFire, segsOf(file, ch).map((X) => X.carry)])) return '返航、起飛、補給或帶入點了它的名';
  if (meant([ch.goal, ...roles.map((R) => R.goal)].flatMap((G) => Object.values(G ?? {})).flatMap((x) => list(x?.orders).map((o) => o.target)))) return '題目點了它的名';
  const told = [byId(S.groups, id)?.order, (S.events ?? []).flatMap(acts).filter((a) => a.order && meant(a.order)).map((a) => a.to)];
  return /"(launch|unload)"/.test(JSON.stringify(told)) ? '它要放飛機、放人下去' : '';
}

/**
 * 前後各展開一份來比：除了 KEEP 裡可以動的，其他要一模一樣。before＝同一種玩法沒有這一格的；look＝查兵器表；points＝(段, 位置) → [[東, 北], …]，查不到是空的。
 * 單獨一格比一次；和抽籤、選項疊在一起再各比一次，當保險（campaign.js）。
 */
export function checkUntouched(before, after, ch, pick, id, look, points, report) {
  const what = PICKED[byId(before.variants, id).set].name;
  const no = (where, thing) => report.bad(`variants.${id}.patch`, `${what}不可以動到${thing}：${where}`);
  /** 一件東西的每一格，照 KEEP 比 */
  const keep = (table, x, y, at) => { for (const [k, thing] of Object.entries(KEEP[table])) if (thing && thing !== '*' && !same(x?.[k], y?.[k])) no(at ? `${at}.${k}` : k, thing); };
  /** 同一份名單：少了、多了、換了先後都算 */
  const roll = (x, y, at, thing) => { const [a, b] = [x, y].map((l) => l.join('、')); if (a !== b) no(`${at} 從 ${a || '沒有'} 變 ${b || '沒有'}`, thing); return x.filter((n) => y.includes(n)); };
  const ids = (l) => (l ?? []).map((x) => x.id);
  /** 高度不超過這一型飛得到的；原本就更高的照舊 */
  const ceiling = (at, unit, was, now) => { const top = look.unit?.(unit)?.prop?.ceilingM; if (top !== undefined && Math.max(0, ...list(now)) > Math.max(top, ...list(was))) no(`${at} 比 ${unit} 飛得到的 ${top} 公尺還高`, '敵我飛不飛得到'); };
  keep('戰役檔', before, after, '');
  for (const S0 of segsOf(before, ch)) {
    const S = byId(after.segments, S0.id);
    const q = `segments.${S0.id}`;
    if (!S) { no(q, ROUTE); continue; }
    keep('段', S0, S, q);
    keep('環境', S0.env, S.env, `${q}.env`);
    keep('世界', S0.world, S.world, `${q}.world`);
    for (const [k, a] of Object.entries(S0.world.anchors ?? {})) if (!same(a, S.world.anchors?.[k])) no(`${q}.world.anchors.${k}`, MAP);
    const far = (X, v) => Math.max(0, ...points(X, v).map((p) => Math.hypot(p[0], p[1])));
    /** 放到戰場外面；原本就在外面的，不可以更遠 */
    const outside = (at, was, now) => { if (!same(was, now) && far(S, now) > Math.max((S.world.radiusKm ?? 40) * 1000, far(S0, was))) no(`${at} 放到戰場外面`, FOES); };

    for (const n of roll(ids(S0.groups), ids(S.groups), `${q}.groups`, FOES)) {
      const [g0, g] = [byId(S0.groups, n), byId(S.groups, n)];
      const at = `${q}.groups.${n}`;
      keep('分隊', g0, g, at);
      outside(`${at}.at`, g0.at, g.at);
      ceiling(`${at}.alt`, g.unit, g0.alt, g.alt);
      if (g0.unit === g.unit) continue;
      const [a, b] = [g0.unit, g.unit].map((u) => look.unit?.(u)?.class);
      const why = a && b && a !== b ? `從 ${a} 換成 ${b}，只能換同一類的` : fixedUnit(before, ch, S0, n);
      if (why) no(`${at}.unit，${why}`, a !== b ? FOES : WIN);
    }
    for (const n of roll(ids(S0.lanes), ids(S.lanes), `${q}.lanes`, COME)) {
      const [l0, l] = [byId(S0.lanes, n), byId(S.lanes, n)];
      keep('走廊', l0, l, `${q}.lanes.${n}`);
      outside(`${q}.lanes.${n}.path`, l0.path, l.path);
      for (const w of l0.waves) ceiling(`${q}.lanes.${n}.altM`, byId(S.groups, w.group)?.unit, l0.altM, l.altM);
    }

    const tied = tiedTo(before, S0);
    for (const n of new Set([...ids(S0.events), ...ids(S.events)])) {
      const [e0, e] = [byId(S0.events, n), byId(S.events, n)];
      const [h0, h] = [hard(e0), hard(e)];
      const at = `${q}.events.${n}`;
      if (h0 || h) { if (!same(h0, h)) no(at, KEEP.動作[kindsOf(acts(h0 ?? h).find((a) => !acts(h0 ? h : h0).some((b) => same(a, b))) ?? acts(h0 ?? h)[0] ?? {})[0]] ?? COME); }
      else if (e0 && tied.has(n) && !same(e0.when, e?.when)) no(`${at} 的時刻，輸贏或別的事件從它起算`, WIN);
    }

    for (const r of roll(Object.keys(S0.roles), Object.keys(S.roles), `${q}.roles`, '玩家可以選的角色')) {
      const [R0, R] = [S0.roles[r], S.roles[r]];
      keep('角色', R0, R, `${q}.roles.${r}`);
      keep('開始', R0.start, R.start, `${q}.roles.${r}.start`);
      ceiling(`${q}.roles.${r}.start.alt`, !R.unit || R.unit === '@arms' ? after.arms[pick.arms]?.units[r] : R.unit, R0.start?.alt, R.start?.alt);
    }
  }
}
