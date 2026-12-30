// 補丁疊在一起、有人被拿掉：固定種子組出「拿掉哪幾隊 × 每一種點得到名的格子 × 每一種寫法」，開場不丟例外、沒有人去找不在的隊、真的核心也開得起來。
// 平常只跑一小份；每日全套（check-full 那條流程）跑完整的。自己跑完整的：SETTLE=full node --test tools/check/test/format-settle.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { settle, wrong } = require('../../../engine/schema/settle.js');
const { pathOf, touches } = require('../../../engine/schema/patch.js');
const { combosOf, expand, picksOf, pickOf, segsOf } = require('../../../engine/schema/expand.js');
const ROOT = path.join(__dirname, '../../..');
/** 每日全套那條流程的名字：在那裡跑就跑完整的 */
const DAILY = 'check-full';
const FULL = process.env.SETTLE === 'full' || process.env.GITHUB_WORKFLOW === DAILY;
const json = (f) => (fs.existsSync(path.join(ROOT, f)) ? JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')) : undefined);
const clone = (v) => JSON.parse(JSON.stringify(v));
const FILE = 'packs/_fake/campaigns/alpha-1944.json';
const reader = (over = {}) => (f) => over[f] ?? json(f.replace(/^modes\//, 'packs/_fake/modes/'));
const open = (j) => S.openCampaign(reader({ [FILE]: j }), '_fake.alpha-1944', ['common']);
const check = (j) => S.checkCampaign(j, S.makeLibrary(reader(), { pack: '_fake', others: ['common'] })).report.list;
const badOf = (j) => check(j).filter((x) => x.level === 'bad');
const SLOTS = { factor: 1, ship: 12, air: 24, vehicle: 12, fixed: 24, squad: 12, attackers: { air: 6, ship: 4, fixed: 8, vehicle: 4 }, inflight: { missile: 16, bomb: 24, torpedo: 8 } };
const pure = { chainState: () => ({ restarts: {}, livesLeft: null, chose: {}, counts: {} }), howMany: (c) => c.table[0][1], carryIn: () => ({ groups: {}, world: {}, numbers: {} }), applyCarry: (g) => g };
const seg = (j) => j.segments.find((s) => s.id === 'single-run');
const G = (n, x = '') => `segments.single-run.groups.${n}${x}`;

/** 不靠格式表，自己走一遍：這一場寫著要找誰，誰不在 */
const KEYS = new Set(['target', 'targets', 'with', 'from', 'releaseWith', 'spotter', 'spawn', 'power', 'light', 'zone', 'promote', 'about', 'of', 'attacking', 'shareWith', 'around', 'group', 'sink', 'survive', 'follow', 'home']);
const WORDS = new Set(['any', 'player', 'leader', 'wingman', 'drone', 'main', 'end', 'air', 'ground', 'sea', 'runway', 'deck', 'catapult', 'on', 'off']);
function dangling(s) {
  const have = new Set([...s.groups.map((g) => g.id), ...s.roles.map((r) => r.id), ...Object.keys(s.sets ?? {})]);
  const out = [];
  const walk = (v, p) => {
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      const names = KEYS.has(k) || (k === 'order' && (typeof x === 'string' || Array.isArray(x))) ? [x].flat().filter((n) => typeof n === 'string' && !WORDS.has(n) && n[0] !== '@') : [];
      for (const n of names) if (!have.has(n)) out.push(`${p}.${k}＝${n}`);
      walk(x, `${p}.${k}`);
    }
  };
  for (const k of ['groups', 'roles', 'events', 'choices', 'goal', 'endWhen', 'lanes', 'relations']) walk(s[k], k);
  for (const [k, l] of Object.entries(s.sets ?? {})) for (const n of l) if (!have.has(n)) out.push(`sets.${k}＝${n}`);
  return out;
}
const runOf = (B, arms, rampage, more, choice) => ({
  schema: 1, campaign: B.id, scene: '1甲', chain: 'air-modern', arms, rampage, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, ...more,
  path: [...(choice ? [{ kind: 'choice', step: 'plan', choice: 'plan', picked: choice }] : []), { kind: 'seg', step: 'single-run', seg: 'single-run', role: 'pilot', loadout: null, assists: [], seed: 7, slots: SLOTS, restarts: 0, result: null }],
});
/** 真的核心開這一場，跑過時間表。無雙的進場表核心還沒做，會說；除了那一句不可以有別的 */
async function engine() {
  const [{ makeCore }, { parts, RULES }] = await Promise.all([import('../../../engine/core/index.js'), import('../../../engine/core/test/fakes.js')]);
  return (setup) => {
    const core = makeCore(parts());
    if (!setup.rampage) { const b = core.createBattle(setup, RULES); b.step(42); return; }
    assert.throws(() => core.createBattle(setup, RULES), (e) => /^這一場用到還沒做的：無雙的進場表 scale（CAP-95）；玩家沒了當場換一架 next-unit（CAP-06 的後半）$/.test(e.message) || assert.fail(e.message));
  };
}
/** 這一份的那一題（任務寫在角色上或鏈上） */
const defang = (j) => (j.chains.find((c) => c.id === 'air-modern').goal ?? seg(j).roles.pilot.goal).breakthrough.orders[0];
/** 每一種組合開一次；want 給了就只開它說要的。回傳開了幾場、略過過幾場 */
function openAll(j, battle, at, want = () => true) {
  const B = open(j);
  const some = (l, id) => (l?.some((x) => x.id === id) ? [[], [id]] : [[]]);
  const count = { ok: 0, skipped: 0 };
  for (const [arms, x] of [['breakthrough', 0], ['breakthrough', 2], ['historic', 3]]) for (const v of some(j.variants, 'gone')) for (const w of some(j.variants, 'other')) for (const challenges of arms === 'breakthrough' ? some(j.challenges, 'card') : [[]]) for (const o of j.choices.some((c) => c.id === 'plan') ? ['a', 'b'] : [null]) for (const pickedOrder of !x && arms === 'breakthrough' && defang(j).patch ? [null, 'defang'] : [null]) {
    if (!want({ v, w, challenges, o, x })) continue;
    const run = runOf(B, arms, x, { variants: [...v, ...w], challenges, pickedOrder, difficulty: j.byDifficulty ? 'hard' : 'normal' }, o);
    const where = () => `${at} ${JSON.stringify([arms, x, v, w, challenges, o, pickedOrder])}`;
    const fit = S.fitRun(run, B);
    assert.ok(fit.run && !fit.dropped.length, `${where()} ${fit.dropped}`);
    let s;
    try { s = S.buildSetup(run, B, pure); battle(s); } catch (e) { throw new Error(`${where()}：${e.message}`, { cause: e }); }
    assert.deepEqual(dangling(s), [], where());
    assert.ok(!s.skipped?.some(S.lastResort), `${where()} ${s.skipped}`);
    count.ok++;
    if (s.skipped) count.skipped++;
  }
  return count;
}

// —— 點名的格子：誰（who，掛在哪一隊上的命令）、叫誰（n） ——
const T2 = { t: 0.5 };
const EVENT = (id, more) => ({ id, when: T2, do: { order: 'dd3', to: { do: 'hold' } }, ...more });
/** 命令裡每一格 */
const ORDERS = {
  target: (n) => ({ do: 'escort', target: n }), targets: (n) => ({ do: 'escort', target: ['bb1', n] }), follow: (n) => ({ do: 'follow', target: n }),
  with: (n) => ({ do: 'hold', with: [n] }), releaseWith: (n) => ({ do: 'hold', releaseWith: n }), spotter: (n) => ({ do: 'hold', spotter: n }),
  from: (n) => ({ do: 'retreat', from: n }), launch: (n) => ({ do: 'launch', group: n }), then: (n) => ({ do: 'launch', group: 'cap1', then: { do: 'escort', target: n } }),
};
/** 時間表、集合、條件裡每一格 */
const SPOTS = {
  'do.order': (n) => ({ add: 'segments.single-run.events', item: EVENT('ev', { do: { order: n, to: { do: 'hold' } } }) }),
  'do.to': (n) => ({ add: 'segments.single-run.events', item: EVENT('ev', { do: { order: 'dd3', to: { do: 'escort', target: n } } }) }),
  'do.spawn': (n) => ({ add: 'segments.single-run.events', item: EVENT('ev', { do: [{ spawn: n }] }) }),
  'do.light': (n) => ({ add: 'segments.single-run.events', item: EVENT('ev', { do: { light: n, to: 'on' } }) }),
  when: (n) => ({ add: 'segments.single-run.events', item: EVENT('ev', { when: { sink: { group: n, atLeast: 1 } } }) }),
  around: (n) => ({ set: G('dd3', '.formation.around'), to: n }),
  bar: (n) => ({ set: 'segments.single-run.roles.pilot.bar.show', to: { hit: { group: n, by: 'player', atLeast: 1 } } }),
  endWhen: (n) => ({ set: 'segments.single-run.endWhen', to: { any: [{ sink: { group: n, atLeast: 1 } }, { t: 900 }] } }),
  sets: (n) => ({ set: 'segments.single-run.sets.pack', to: ['bb1', n] }),
};
/** 同一個命令的每一種寫法，掛在 dd3 上 */
const STYLES = {
  group: (order) => [{ group: 'dd3', order }], // 只有選項能這樣寫
  set: (order) => [{ set: G('dd3', '.order'), to: order }],
  part: (order) => Object.entries(order).filter(([k]) => k !== 'do').map(([k, to]) => ({ set: G('dd3', `.order.${k}`), to })),
  whole: (order, j) => [{ set: G('dd3'), to: { ...seg(j).groups.find((g) => g.id === 'dd3'), order } }],
  list: (order, j) => [{ set: 'segments.single-run.groups', to: seg(j).groups.map((g) => (g.id === 'dd3' ? { ...g, order } : g)) }],
};
const REMOVERS = {
  rampage: (j, l) => { (seg(j).rampage.patch ??= []).push(...l.map((n) => ({ remove: `groups.${n}` }))); },
  variant: (j, l) => { (j.variants ??= []).push({ id: 'gone', set: 'mood', patch: l.map((n) => ({ remove: G(n) })) }); },
  card: (j, l) => { (j.challenges ??= []).push({ id: 'card', text: 'choice.next-wave.aa', patch: l.map((n) => ({ remove: G(n) })) }); },
  // 不說拿掉誰，整張清單換掉
  swap: (j, l) => { (j.variants ??= []).push({ id: 'gone', set: 'mood', patch: [{ set: 'segments.single-run.groups', to: seg(j).groups.filter((g) => !l.includes(g.id)) }] }); },
};
// 難度不能改命令與隊伍（檢查會擋），不在這裡
const NAMERS = {
  choice: (j, patch) => { j.choices.find((c) => c.id === 'plan').options[1].effect = patch; },
  variant: (j, patch) => { (j.variants ??= []).push({ id: 'other', set: 'wind', patch }); },
  card: (j, patch) => { (j.challenges ??= []).push({ id: 'card', text: 'choice.next-wave.aa', patch }); },
};
/** 底子：多 x1、x2、x3 三隊，最前面多一題 */
function base() {
  const j = json(FILE);
  const s = seg(j);
  for (const id of ['x1', 'x2', 'x3']) s.groups.push({ ...clone(s.groups.find((g) => g.id === 'cap1')), id, enter: 'event' });
  s.events = [];
  s.sets = { pack: ['bb1', 'dd3'] };
  j.choices.push({ id: 'plan', title: 'choice.next-wave.title', seconds: 20, default: 'a', options: ['a', 'b'].map((id) => ({ id, text: 'choice.next-wave.aa', effect: [{ set: 'segments.single-run.groups.cap1.count', to: 2 }] })) });
  j.chains.find((c) => c.id === 'air-modern').steps.unshift({ choices: 'plan' });
  return j;
}
/** 每一種（誰拿掉 × 誰點名 × 哪一格 × 哪一種寫法） */
function* cases() {
  for (const [gone, take] of Object.entries(REMOVERS)) for (const [by, name] of Object.entries(NAMERS)) {
    if (gone === 'card' && by === 'card') continue;
    const make = (patch) => { const j = base(); name(j, patch(j)); return [j, (l) => take(j, l)]; };
    for (const [k, order] of Object.entries(ORDERS)) for (const [style, write] of Object.entries(STYLES)) {
      if ((style === 'group' && by !== 'choice') || (style === 'part' && !['target', 'targets', 'with', 'releaseWith', 'spotter'].includes(k))) continue;
      yield [`${gone} 拿掉、${by} 用 ${style} 寫 ${k}`, (n) => make((j) => write(order(n), j)), gone, by];
    }
    for (const [k, spot] of Object.entries(SPOTS)) yield [`${gone} 拿掉、${by} 寫 ${k}`, (n) => make(() => [spot(n)]), gone, by];
  }
}
test('誰拿掉 × 誰點名 × 每一格 × 每一種寫法：檢查過得了的，每一種組合真的核心都開得起來', async () => {
  const battle = await engine();
  const total = { cases: 0, blocked: 0, ok: 0, skipped: 0 };
  const quiet = [];
  // 兩樣都在才開：只有一樣的，檢查展開時看過了，下面亂組的也會開到
  const both = (gone, by) => (p) => (by === 'choice' ? p.o === 'b' : p.o === 'a' && (by === 'card' ? p.challenges : p.w).length) && (gone === 'rampage' ? p.x : (gone === 'card' ? p.challenges : p.v).length);
  for (const [at, make, gone, by] of cases()) {
    if (!FULL && !(gone === 'variant' && by === 'choice')) continue; // 平常只跑「變化拿掉、選項點名」這一組
    const [j, take] = make('x1');
    if (gone === 'rampage') assert.deepEqual(badOf(j), [], at); // 沒人拿掉時本來都過得了
    take(['x1']);
    total.cases++;
    // 檢查只認結果，不認寫法；同一格看 set 與 whole 兩種寫法就夠，開場每一種都開
    const bad = gone !== 'rampage' && / 用 (group|part|list) 寫 /.test(at) ? [] : badOf(j);
    // 會擋的只有兩種：無雙本來就沒有這一隊，寫的人那一種一展開就錯；寫的人把整張清單換掉、又被拿掉的不用擋
    if (bad.length) { assert.ok(at.startsWith('rampage') && bad.every((x) => /x1/.test(x.say)), `${at} ${JSON.stringify(bad)}`); total.blocked++; }
    // 擋下來的也開得起來：開場不靠檢查
    const n = openAll(j, battle, at, both(gone, by));
    total.ok += n.ok;
    total.skipped += n.skipped;
    if (!n.skipped) quiet.push(at);
  }
  assert.ok(FULL ? total.cases > 400 && total.ok > 900 : total.cases > 40 && total.ok > 40, JSON.stringify(total));
  // 先拿掉、後面又整張換掉的，那一隊回來了，沒有要略過的
  assert.ok(quiet.every((at) => / 用 list 寫 /.test(at)), JSON.stringify(quiet));
});
/** 亂組一份：四層一起拿、一起點名，任務有時寫在鏈上，命令有時分兩筆寫、有時只寫一格，接點也會不見 */
function shuffled(pick, rnd) {
  const names = ['x1', 'x2', 'x3'];
  const j = base();
  const s = seg(j);
  s.world.anchors.spawn_x = { at: [3000, 3000], hdg: 90 };
  if (rnd() < 0.4) onChain(j, rnd() < 0.5 ? sunk(pick(names)) : undefined);
  const goal = j.chains.find((c) => c.id === 'air-modern').goal ? GOAL : 'segments.single-run.roles.pilot.goal.common.win';
  const order = (who = [...names, 'bb1']) => (rnd() < 0.15 ? { do: 'goto', at: '@spawn_x' } : pick(Object.values(ORDERS))(pick(who)));
  const STILL = [{ do: 'hold' }, { do: 'patrol' }, { do: 'goto', at: [0, 0] }];
  // 同一層不改同一格兩次：一個命令、一個時間表或條件
  const patch = (by) => {
    const [style, write] = pick(Object.entries(STYLES).filter(([k]) => k !== 'part' && (k !== 'group' || by === 'choice')));
    const who = pick(['dd3', 'bb1', ...names]);
    const roll = rnd();
    const one = roll < 0.15 ? [{ set: G('dd3', '.order.do'), to: 'follow' }, { set: G('dd3', '.order.target'), to: pick(names) }]
      : roll < 0.3 ? [{ set: G('dd3', '.order.target'), to: pick([...names, 'bb1']) }]
        : style === 'group' ? [{ group: who, order: order() }] : roll < 0.6 ? [{ set: G(who, '.order'), to: order() }] : write(order(), j);
    const two = rnd() < 0.15 && by === 'choice' ? { set: goal, to: sunk(pick(names)) } : pick(Object.entries(SPOTS).filter(([k]) => k !== 'around').map(([, f]) => f))(pick(names));
    return [[...one, two], one, [two]][Math.floor(rnd() * 3)];
  };
  // 原文別處沒寫過的兵器、武器：多一隊、換一型、任務條點一種武器。who＝可以點誰的名，ids＝新的那一隊叫什麼
  const fresh = (who = [...names, 'bb1'], ids = ['n1', 'n2']) => pick([
    { add: 'segments.single-run.groups', item: { ...clone(s.groups.find((g) => g.id === 'cap1')), id: pick(ids), unit: '_fake.fat-goose', order: order(who) } },
    { set: G(pick(names), '.unit'), to: '_fake.odd-swan' },
    { set: 'segments.single-run.roles.pilot.bar.text', to: 'bar.hits' },
    { set: 'segments.single-run.roles.pilot.bar.show', to: { hit: { group: pick(who), by: 'player', weapon: pick(['_fake.odd-shell', '_fake.strange-crate']), atLeast: 1 } } },
  ]);
  const add = (l, x) => (l.some((y) => touches(pathOf(x), pathOf(y) ?? '')) ? l : [...l, x]);
  for (const by of ['choice', 'variant']) if (rnd() < 0.7) NAMERS[by](j, rnd() < 0.4 ? add(patch(by).filter((x) => !x.group), fresh()) : patch(by));
  // 無雙自己等一下會拿掉 x1～x3，同一層又點名就是寫錯（檢查會擋），所以只點 bb1；名字也不和別層撞
  if (rnd() < 0.3) { const x = fresh(['bb1'], ['n0']); const k = Object.keys(x).find((y) => y === 'set' || y === 'add'); (s.rampage.patch ??= []).push({ ...x, [k]: x[k].replace('segments.single-run.', '') }); }
  // 難度只准動任務的門檻與 hopeless
  if (rnd() < 0.3) j.byDifficulty = { hard: { patch: [rnd() < 0.5 ? { set: goal.replace(/win$/, 'hopeless'), to: { sink: { group: pick(names), atLeast: 1 } } } : { set: goal.replace(/common\.win$/, 'common.hopeless'), to: { hit: { group: 'player', weapon: '_fake.odd-eel', atLeast: 9 } } }] } };
  if (rnd() < 0.3) defang(j).patch = [{ set: `groups.${pick(['dd3', ...names])}.at`, to: '@spawn_x' }]; // 題目只准改環境與位置
  // 沒有人拿掉東西以前，各自都要過得了；過不了的是產生的寫壞了
  assert.deepEqual(badOf(j).filter((x) => !x.at?.includes('＋')), []);
  for (const by of ['rampage', pick(['variant', 'swap']), 'card']) if (rnd() < 0.7) REMOVERS[by](j, pick([['x1'], ['x2'], ['x3'], ['x1', 'x2'], names]));
  // 拿掉的同時順手給新命令、拿掉接點
  for (const v of [j.variants?.find((x) => x.id === 'gone'), j.challenges?.find((x) => x.id === 'card')]) if (v && !v.patch.some((x) => x.set)) {
    if (rnd() < 0.4) v.patch.push({ set: G('dd3', '.order'), to: pick(STILL) });
    if (rnd() < 0.2) v.patch.push({ remove: 'segments.single-run.world.anchors.spawn_x' });
  }
  return j;
}
test('固定種子亂組：好幾層一起拿、一起點名，照樣開得起來；用不到最後那兩招（整個不套、全部不套）', async () => {
  const battle = await engine();
  let seed = Number(process.env.SETTLE_SEED ?? 20);
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (l) => l[Math.floor(rnd() * l.length)];
  const total = { ok: 0, skipped: 0 };
  const rounds = Number(process.env.SETTLE_ROUNDS ?? (FULL ? 1000 : 25));
  for (let i = 0; i < rounds; i++) {
    const j = shuffled(pick, rnd);
    const n = openAll(j, battle, `第 ${i} 種`, () => FULL || rnd() < 0.5);
    total.ok += n.ok;
    total.skipped += n.skipped;
  }
  assert.ok(total.ok > rounds * 4 && total.skipped > rounds, JSON.stringify(total));
});

test('固定種子亂組，換場景的那一份：新場景、新兵器、只有一邊才有的接點、難度，疊起來照樣開得起來', async () => {
  const battle = await engine();
  let seed = Number(process.env.SETTLE_SEED ?? 20) + 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (l) => l[Math.floor(rnd() * l.length)];
  const ISLE = 'packs/_fake/campaigns/small-island.json';
  const at = 'segments.road.';
  const ground = () => {
    const j = json(ISLE);
    const s = j.segments.find((x) => x.id === 'road');
    s.roles.driver.start.at = '@spawn_sea';
    for (const id of ['x1', 'x2']) s.groups.push({ ...clone(s.groups[0]), id });
    j.choices = [{ id: 'plan', title: 'bar.hits', seconds: 20, default: 'a', options: ['a', 'b'].map((id) => ({ id, text: 'bar.hits', effect: [{ set: `${at}groups.x1.count`, to: 2 }] })) }];
    j.chains.find((c) => c.id === 'drive').steps.unshift({ choices: 'plan' });
    return j;
  };
  const spot = () => pick(['@spawn_sea', '@spawn_east', '@spawn_west', '@area_top', '@gun_1', '@obs_a', '@spawn_far']);
  const order = () => pick([{ do: 'hold' }, { do: 'goto', at: spot() }, { do: 'follow', target: pick(['x1', 'x2']) }, { do: 'hold', at: spot() }, { do: 'patrol', area: '@area_top' }]);
  const pieces = [
    () => ({ set: 'world.terrain', to: 'odd-dot' }), () => ({ add: 'groups', item: { id: pick(['n1', 'n2']), side: 'blue', unit: pick(['_fake.peace-boat', '_fake.dart']), at: spot(), hdg: 0, order: order() } }),
    () => ({ set: `groups.${pick(['cars', 'x1'])}.order`, to: order() }), () => ({ set: `groups.${pick(['cars', 'x1'])}.at`, to: spot() }), () => ({ set: `groups.${pick(['x1', 'x2'])}.unit`, to: '_fake.odd-stump' }),
    () => ({ remove: `groups.${pick(['x1', 'x2'])}` }), () => ({ set: 'roles.driver.bar', to: { text: 'bar.hits', show: { hit: { group: pick(['cars', 'x1']), weapon: '_fake.odd-shell', atLeast: 1 } } } }), () => ({ set: 'play', to: 'strike' }),
  ];
  const full = (x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'string' && k !== 'to' ? at + v : v]));
  const put = {
    rampage: (j, l) => { j.segments.find((s) => s.id === 'road').rampage.patch = l; }, choice: (j, l) => { j.choices[0].options[1].effect = l.map(full); },
    variant: (j, l) => { j.variants = [{ id: 'v', by: 'player', text: 'bar.hits', patch: l.map(full) }]; }, card: (j, l) => { j.challenges = [{ id: 'c', text: 'bar.hits', patch: l.map(full) }]; },
    hard: (j) => { j.byDifficulty = { hard: { patch: [{ set: `${at}roles.driver.goal.common.hopeless`, to: { sink: { group: pick(['x1', 'x2']), atLeast: 1 } } }] } }; },
  };
  const isle = S.makeLibrary(reader(), { pack: '_fake', others: ['common'] });
  const stops = (j) => S.checkCampaign(j, isle).report.list.filter((x) => x.level === 'bad' || x.level === 'full');
  assert.deepEqual(stops(ground()), []);
  const total = { ok: 0, skipped: 0, moved: 0, fresh: 0 };
  for (let i = 0; i < (FULL ? 400 : 15); i++) {
    const j = ground();
    for (const by of Object.keys(put)) if (rnd() < 0.75) for (let n = 0; n < 20; n++) {
      // 每一層單獨要過得了檢查，過不了的重抽
      const l = [pick(pieces)(), pick(pieces)()].filter((x, k, all) => !k || !touches(pathOf(x), pathOf(all[0])));
      const one = ground();
      const keep = seed;
      put[by](one, l);
      if (stops(one).length) continue;
      seed = keep; // 難度那一層自己會抽，要抽到同一個
      put[by](j, l);
      break;
    }
    const B = S.openCampaign(reader({ [ISLE]: j }), '_fake.small-island', ['common']);
    for (const rampage of [0, 2, 3]) for (const v of j.variants ? [[], ['v']] : [[]]) for (const c of j.challenges ? [[], ['c']] : [[]]) for (const difficulty of j.byDifficulty ? ['normal', 'hard'] : ['normal']) {
      if (!FULL && rnd() < 0.4) continue;
      const run = { ...runOf(B, 'breakthrough', rampage, { variants: v, challenges: c, difficulty }), scene: '98乙', chain: 'drive' };
      run.path = [{ kind: 'choice', step: 'plan', choice: 'plan', picked: 'b' }, { ...run.path[0], step: 'road', seg: 'road', role: 'driver' }];
      const where = `第 ${i} 種 ${JSON.stringify([rampage, v, c, difficulty])}`;
      let s;
      try { s = S.buildSetup(run, B, pure); battle(s); } catch (e) { throw new Error(`${where}：${e.message}`, { cause: e }); }
      assert.deepEqual(dangling(s), [], where);
      assert.ok(!s.skipped?.some(S.lastResort), `${where} ${s.skipped}`);
      total.ok++;
      if (s.skipped) total.skipped++;
      if (s.tables.terrain['odd-dot']) total.moved++;
      if (Object.keys(s.tables.units).some((u) => /peace-boat|dart|odd-stump/.test(u))) total.fresh++;
    }
  }
  assert.ok(Object.values(total).every((n) => n > 10), JSON.stringify(total));
});

// —— 看得懂的幾種：x1 由變化拿掉，原來的命令是護著 bb1 ——
const HUNT = { do: 'escort', target: 'x1' };
const gone = (j) => REMOVERS.variant(j, ['x1']);
const fly = (j, o = 'a', more = {}) => S.buildSetup(runOf(open(j), 'breakthrough', 0, { variants: ['gone'], ...more }, o), open(j), pure);
const dd3 = (s) => s.groups.find((g) => g.id === 'dd3').standing;
const warned = (j, p) => check(j).some((x) => x.level === 'warn' && x.path === p && /略過/.test(x.say));

test('用 set 寫的命令、只改命令的一格：都退回原來的命令，說出是哪一筆；檢查只提醒', async () => {
  const battle = await engine();
  for (const effect of [{ group: 'dd3', order: HUNT }, { set: G('dd3', '.order'), to: HUNT }, { set: G('dd3', '.order.target'), to: 'x1' }]) {
    const j = base();
    NAMERS.choice(j, [{ set: 'segments.single-run.groups.cap1.count', to: 2 }, effect]);
    gone(j);
    assert.deepEqual(badOf(j), []);
    assert.ok(warned(j, 'choices.plan.options.b.effect.1'));
    const s = fly(j, 'b');
    battle(s);
    assert.deepEqual([dd3(s).do, dd3(s).target, s.skipped], ['escort', 'bb1', ['choices.plan.options.b.effect.1：這一次沒有 x1，沒有套']]);
    assert.equal(s.groups.find((g) => g.id === 'cap1').count, 2); // 選項的其他部分照樣有用
  }
});
test('挑戰卡改命令、時間表多一筆、集合、整張清單換掉：一樣接得住', async () => {
  const battle = await engine();
  const card = { challenges: ['card'] };
  const said = (patch, more) => { const j = base(); NAMERS.card(j, patch); (more ?? gone)(j); assert.deepEqual(badOf(j), []); const s = fly(j, 'a', card); battle(s); assert.deepEqual(dangling(s), []); return s; };
  const a = said([{ set: G('dd3', '.order'), to: HUNT }]);
  assert.deepEqual([dd3(a).target, a.skipped], ['bb1', ['challenges.card.patch.0：這一次沒有 x1，沒有套']]);
  const b = said([SPOTS['do.to']('x1')]);
  assert.deepEqual([b.events, b.skipped], [[], ['challenges.card.patch.0：這一次沒有 x1，沒有套']]);
  const c = said([SPOTS.sets('x1')]);
  assert.deepEqual([c.sets.pack, c.skipped], [['bb1', 'dd3'], ['challenges.card.patch.0：這一次沒有 x1，沒有套']]);
  // 變化把整張清單換成沒有 x1 的，後面要改 x1 的數量
  const d = said([{ set: G('x1', '.count'), to: 1 }], (j) => REMOVERS.swap(j, ['x1']));
  assert.deepEqual([d.groups.some((g) => g.id === 'x1'), d.skipped], [false, ['challenges.card.patch.0：這一次沒有 x1，沒有套']]);
  // 後面那一層整張換掉，x1 又回來了：沒有要略過的
  const e = said(STYLES.list(HUNT, base()));
  assert.deepEqual([dd3(e).target, e.skipped], ['x1', undefined]);
});
test('好幾層都改同一個命令：退回前一個有效的，不是退回原文', () => {
  const j = base();
  NAMERS.choice(j, [{ set: G('dd3', '.order'), to: { do: 'escort', target: 'cap1' } }]);
  NAMERS.card(j, [{ set: G('dd3', '.order'), to: HUNT }]);
  gone(j);
  const s = fly(j, 'b', { challenges: ['card'] });
  assert.deepEqual([dd3(s).target, s.skipped], ['cap1', ['challenges.card.patch.0：這一次沒有 x1，沒有套']]);
});
test('原文就要找它、沒有前一個可以退：檢查擋；真的開了就把那一隊留著', () => {
  const j = base();
  seg(j).groups.find((g) => g.id === 'dd3').order = HUNT;
  gone(j);
  assert.ok(badOf(j).some((x) => x.path === G('dd3', '.order.target') && /x1/.test(x.say)));
  const s = fly(j);
  assert.ok(s.groups.some((g) => g.id === 'x1'));
  assert.deepEqual(s.skipped, ['variants.gone.patch.0：segments.single-run.groups.dd3.order.target 還要找 x1，這一筆收回來']);
});
test('先退的那一筆，後來別的也退了就不用退：放回去，只說真的沒套的', async () => {
  const battle = await engine();
  const j = base();
  seg(j).groups.find((g) => g.id === 'cap1').order = HUNT; // 原文就靠 x1，所以拿掉 x1 的那一筆最後會收回來
  NAMERS.choice(j, [{ set: G('dd3', '.order'), to: HUNT }]);
  gone(j);
  const s = fly(j, 'b');
  battle(s);
  assert.equal(dd3(s).target, 'x1');
  assert.ok(s.groups.some((g) => g.id === 'x1'));
  assert.deepEqual(s.skipped, ['variants.gone.patch.0：segments.single-run.groups.cap1.order.target 還要找 x1，這一筆收回來']);
});
test('過關條件換成要找已經拿掉的隊：兩樣疊在一起檢查就擋', () => {
  const j = base();
  NAMERS.card(j, [{ set: 'segments.single-run.roles.pilot.goal.common.win', to: { doomed: { group: 'x1', atLeast: 1 } } }]);
  assert.deepEqual(badOf(j), []);
  gone(j);
  assert.ok(badOf(j).some((x) => x.path === 'challenges.card.patch.0' && /goal/.test(x.say)), JSON.stringify(badOf(j)));
});
test('還沒做的條件：戰役檔先寫著，草稿只提醒；和拿掉一隊疊在一起也一樣，開場不會悄悄換回原文的', () => {
  const later = { pinned: { group: 'bb1', sec: 5 } };
  const goal = 'segments.single-run.roles.pilot.goal.common.win';
  // 挑戰卡寫條件、變化拿掉一隊；同一個變化又寫條件又拿掉一隊
  const two = base();
  NAMERS.card(two, [{ set: goal, to: later }]);
  gone(two);
  const one = base();
  one.variants = [{ id: 'gone', by: 'player', text: 'choice.next-wave.aa', patch: [{ set: goal, to: later }, { remove: G('x1') }] }];
  for (const [j, more] of [[two, { challenges: ['card'] }], [one, {}]]) {
    const l = check(j);
    assert.deepEqual(l.filter((x) => x.level === 'bad'), []);
    assert.deepEqual([...new Set(l.filter((x) => x.level === 'full').map((x) => x.say))].map((x) => /條件 pinned 還沒做/.test(x)), [true]); // 完整檢查照樣擋
    const s = fly(j, 'a', more);
    assert.equal(s.skipped, undefined);
    assert.ok(JSON.stringify(s.goal).includes('pinned'));
  }
});
test('兩層各加一隊同名的：後面那一隊略過；自己那一層就寫錯的，檢查擋、開場照開', () => {
  const j = base();
  const twin = { ...clone(seg(j).groups.find((g) => g.id === 'cap1')), id: 'twin' };
  const more = [{ add: 'segments.single-run.groups', item: twin }];
  j.variants = [{ id: 'gone', set: 'mood', patch: more }];
  NAMERS.choice(j, more);
  assert.deepEqual(badOf(j), []);
  const s = fly(j, 'b');
  assert.deepEqual([s.groups.filter((g) => g.id === 'twin').length, s.skipped], [1, ['choices.plan.options.b.effect.0：segments.single-run.groups 裡已經有 twin，沒有套']]);
  j.variants[0].patch = [{ set: 'segments.single-run.nothing.at.all', to: 1 }];
  assert.ok(badOf(j).some((x) => x.path === 'variants.gone.patch.0'));
  assert.deepEqual(fly(j).skipped, ['variants.gone.patch.0：路徑走不到 segments.single-run.nothing.at.all（nothing 那裡就沒有了），沒有套']);
});
// —— 任務寫在鏈上、命令換了種類、接點、一個命令分兩筆 ——
const PLAN = 'choices.plan.options.b.effect';
const GOAL = 'chains.air-modern.goal.common.win';
/** 角色上的任務搬到鏈上；win＝過關條件 */
const onChain = (j, win) => {
  const { pilot } = seg(j).roles;
  const ch = j.chains.find((c) => c.id === 'air-modern');
  ch.goal = pilot.goal;
  delete pilot.goal;
  if (win) ch.goal.common.win = win;
  seg(j).endWhen ??= { t: 900 };
  return j;
};
const sunk = (group) => ({ doomed: { group, atLeast: 1 } });
/** 變化、選項、挑戰卡各寫什麼，開一場 */
const three = (j, { variant, choice, card }) => {
  if (variant) (j.variants ??= []).push({ id: 'gone', set: 'mood', patch: variant });
  if (choice) NAMERS.choice(j, choice);
  if (card) NAMERS.card(j, card);
  return j;
};
const lose = { remove: G('x1') };

test('任務寫在鏈上，和寫在角色上一樣：換成找不在的隊，檢查擋、開場退回原來的', async () => {
  const battle = await engine();
  for (const [k, path] of [['choice', `${PLAN}.0`], ['card', 'challenges.card.patch.0']]) {
    const j = three(onChain(base()), { variant: [lose], [k]: [{ set: GOAL, to: sunk('x1') }] });
    assert.ok(badOf(j).some((x) => x.path === path && /goal/.test(x.say)), JSON.stringify(badOf(j)));
    const s = fly(j, 'b', k === 'card' ? { challenges: ['card'] } : {});
    battle(s);
    assert.deepEqual([dangling(s), s.skipped], [[], [`${path}：這一次沒有 x1，沒有套`]]);
  }
});
test('任務寫在鏈上，拿掉那一隊的同時把任務換掉：正常寫法，兩筆都要套', async () => {
  const battle = await engine();
  const both = [lose, { set: GOAL, to: sunk('bb1') }];
  for (const [more, o] of [[{ choice: both }, 'b'], [{ variant: both }, 'a']]) {
    const j = three(onChain(base(), sunk('x1')), more);
    if (more.variant) j.variants = [{ id: 'gone', by: 'player', text: 'choice.next-wave.aa', patch: both }]; // 只有玩家選的年份准動任務
    j.challenges = [];
    assert.deepEqual(badOf(j), []);
    const s = fly(j, o, more.variant ? {} : { variants: [] });
    battle(s);
    assert.deepEqual([s.skipped, s.groups.some((g) => g.id === 'x1'), JSON.stringify(s.goal).includes('bb1')], [undefined, false, true]);
  }
});
test('命令換了種類，後面只改它的一格：那一格退掉，不留半個命令', async () => {
  const battle = await engine();
  for (const [order, to] of [[{ do: 'hold' }, 'x1'], [{ do: 'hold' }, 'bb1'], [{ do: 'patrol' }, 'bb1'], [{ do: 'goto', at: [0, 0] }, 'x1']]) for (const [k, path] of [['choice', `${PLAN}.0`], ['card', 'challenges.card.patch.0']]) {
    const j = three(base(), { variant: [lose, { set: G('dd3', '.order'), to: order }], [k]: [{ set: G('dd3', '.order.target'), to }] });
    assert.deepEqual(badOf(j), []);
    assert.ok(warned(j, path), JSON.stringify([order, check(j).filter((x) => x.path === path)]));
    const s = fly(j, 'b', k === 'card' ? { challenges: ['card'] } : {});
    battle(s);
    assert.deepEqual([dd3(s).do, dd3(s).target, s.skipped.length], [order.do, undefined, 1]);
  }
});
test('接點被拿掉、後面還要去那裡：退回原來的命令', async () => {
  const battle = await engine();
  const order = { do: 'goto', at: '@spawn_x' };
  for (const effect of [{ group: 'dd3', order }, { set: G('dd3', '.order'), to: order }]) {
    const j = base();
    seg(j).world.anchors = { ...seg(j).world.anchors, spawn_x: { at: [1, 1], hdg: 0 } };
    three(j, { variant: [{ remove: 'segments.single-run.world.anchors.spawn_x' }], choice: [effect] });
    assert.deepEqual(badOf(j), []);
    assert.ok(warned(j, `${PLAN}.0`));
    const s = fly(j, 'b');
    battle(s);
    assert.deepEqual([dd3(s).target, s.skipped.length], ['bb1', 1]);
  }
});
test('一個命令分兩筆寫：要退一起退，不留一半', async () => {
  const battle = await engine();
  // 第一種留一半會去打自己人；第二種留一半是「跟著 bb1」，沒有錯，可是沒有人這樣寫過
  for (const verb of ['attack', 'follow']) {
    const j = base();
    seg(j).groups.find((g) => g.id === 'x1').side = 'blue';
    three(j, { variant: [lose], choice: [{ set: G('dd3', '.order.do'), to: verb }, { set: G('dd3', '.order.target'), to: 'x1' }] });
    assert.deepEqual(badOf(j), []);
    const s = fly(j, 'b');
    battle(s);
    assert.deepEqual([dd3(s).do, dd3(s).target, s.skipped.length], ['escort', 'bb1', 2], verb);
  }
});
test('走廊拿掉了，後面又把走廊裡的那一隊換回來：開得起來', async () => {
  const battle = await engine();
  const j = base();
  const s0 = seg(j);
  const w0 = { ...clone(s0.groups.find((g) => g.id === 'cap1')), id: 'w0' };
  for (const k of ['at', 'order', 'enter']) delete w0[k];
  s0.groups.push(w0);
  s0.lanes = [...(s0.lanes ?? []), { id: 'main', path: [[0, 0], [0, 6600]], altM: [2000], waves: [{ group: 'w0', arriveAt: 60, targets: ['player'] }] }];
  const all = clone(s0.groups);
  three(j, { variant: [{ set: 'segments.single-run.groups', to: all.filter((g) => g.id !== 'w0') }, { set: 'segments.single-run.lanes', to: [] }], choice: [{ set: 'segments.single-run.groups', to: all }] });
  assert.deepEqual(badOf(j), []);
  const s = fly(j, 'b');
  battle(s);
  assert.deepEqual([s.groups.some((g) => g.id === 'w0'), s.skipped.length], [false, 1]);
});
test('只有一段、寫了帶入，前面沒有走過：照檔案的開場狀態開', () => {
  const j = base();
  seg(j).carry = [{ from: 'wave-1', group: 'bb1', fields: ['alive', 'zones'] }];
  const got = [];
  const core = { ...pure, carryIn: () => ({ groups: { bb1: { units: [], skipped: true, initial: { heelDeg: 90 } } }, world: {}, numbers: {} }), applyCarry: (g, c) => { if (c) got.push([g.id, c.skipped, c.initial.heelRad]); return g; } };
  const s = S.buildSetup(runOf(open(j), 'breakthrough', 0, {}, 'a'), open(j), core);
  assert.deepEqual([got, s.skipped], [[['bb1', true, Math.PI / 2]], undefined]);
});
/** 一份戰役檔走得到的每一種：變化 × 挑戰卡 × 選項 × 難度 × 題目 */
function* everyPick(j) {
  const prod = (l) => l.reduce((a, x) => a.flatMap((p) => x.map((y) => [...p, y])), [[]]);
  for (const ch of j.chains) for (const [arms, x] of combosOf(ch, j.rampage?.choices)) {
    const draws = {};
    for (const v of j.variants ?? []) (draws[v.set ?? v.id] ??= [null]).push(v.id);
    const cards = arms === 'breakthrough' ? [null, ...(j.challenges ?? []).filter((c) => !c.rampage || c.rampage.includes(x)).map((c) => c.id)] : [null];
    const asks = ch.steps.map((s) => s.choices ?? j.transits?.find((t) => t.id === s.transit)?.options).filter(Boolean).map((q) => j.choices.find((c) => c.id === q).options.map((o) => [q, o.id]));
    const goals = [ch.goal, ...segsOf(j, ch).flatMap((s) => Object.values(s.roles).map((r) => r.goal))];
    const orders = [null, ...(x ? [] : new Set(goals.flatMap((g) => g?.[arms]?.orders ?? []).map((o) => o.id)))];
    for (const [v, card, choices, difficulty, order] of prod([prod(Object.values(draws)), cards, prod(asks), ['easy', 'normal', 'hard'], orders])) yield pickOf(ch.id, arms, x, { variants: v.filter(Boolean), challenges: card ? [card] : [], choices, difficulty, order });
  }
}
const samples = () => ['docs/plans/08-samples', 'packs/_fake/campaigns'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.json')).sort().map((f) => json(`${d}/${f}`)));
test('設計書的九份樣本、四份假戰役檔：正常的寫法一字不動，沒有要略過的', () => {
  const all = samples();
  assert.equal(all.length, 13);
  let n = 0;
  for (const [i, j] of all.entries()) for (const p of everyPick(j)) {
    const [got, plain] = [settle(j, p), expand(j, p)];
    assert.deepEqual([got.bad, got.skipped], [[], plain.lost.map((x) => ({ path: x.path, say: `這一次沒有 ${x.name}` }))], `第 ${i + 1} 份 ${JSON.stringify(p)}`);
    assert.equal(JSON.stringify(got.file), JSON.stringify(plain.file), `第 ${i + 1} 份 ${JSON.stringify(p)}`);
    n++;
  }
  assert.ok(n >= 2600, `只有 ${n} 種`);
});
test('再把任何一隊拿掉：沒有會擋的錯，也用不到最後那兩招（平常跑前兩份，加一份用到還沒做的條件的；每日全套跑九份）', () => {
  let n = 0;
  const later = (j) => JSON.stringify(j).includes('"pinned"');
  assert.ok(samples().slice(0, 9).some(later));
  for (const [i, j] of samples().slice(0, 9).entries()) if (FULL || i < 2 || later(j)) for (const s of j.segments) for (const g of s.groups ?? []) {
    const less = { ...j, variants: [...(j.variants ?? []), { id: 'less', set: 'less', patch: [{ remove: `segments.${s.id}.groups.${g.id}` }] }] };
    for (const { pick } of picksOf(j)) {
      const ch = j.chains.find((c) => c.id === pick.chain);
      if (!segsOf(j, ch).includes(s)) continue;
      const got = settle(less, { ...pick, variants: [...pick.variants, 'less'] });
      assert.deepEqual([got.bad, wrong(got.file, ch.id), got.skipped.filter((x) => x.whole || x.plain)], [[], [], []], `第 ${i + 1} 份少了 ${s.id} 的 ${g.id} ${JSON.stringify(pick)}`);
      n++;
    }
  }
  assert.ok(n > (FULL ? 5000 : 100), String(n));
});
test('每日全套那條流程還叫這個名字：改名的話，這裡的完整那一份就沒有人跑了', () => {
  assert.match(fs.readFileSync(path.join(ROOT, `.github/workflows/${DAILY}.yml`), 'utf8'), new RegExp(`^name: ${DAILY}$`, 'm'));
});
