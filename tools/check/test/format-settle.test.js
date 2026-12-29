// 補丁疊在一起、有人被拿掉：固定種子組出「拿掉哪幾隊 × 每一種點得到名的格子 × 每一種寫法」，開場不丟例外、沒有人去找不在的隊、真的核心也開得起來。
// 組更多：SETTLE_ROUNDS=20 node --test tools/check/test/format-settle.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { missing, settle } = require('../../../engine/schema/settle.js');
const { combosOf, picksOf, pickOf, segsOf } = require('../../../engine/schema/expand.js');
const ROOT = path.join(__dirname, '../../..');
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
const WORDS = new Set(['any', 'player', 'leader', 'wingman', 'drone', 'main', 'end', 'air', 'sea', 'on', 'off']);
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
/** 每一種組合開一次；want 給了就只開它說要的。回傳開了幾場、略過過幾場 */
function openAll(j, battle, at, want = () => true) {
  const B = open(j);
  const some = (l, id) => (l?.some((x) => x.id === id) ? [[], [id]] : [[]]);
  const count = { ok: 0, skipped: 0 };
  for (const [arms, x] of [['breakthrough', 0], ['breakthrough', 2], ['historic', 3]]) for (const v of some(j.variants, 'gone')) for (const w of some(j.variants, 'other')) for (const challenges of arms === 'breakthrough' ? some(j.challenges, 'card') : [[]]) for (const o of j.choices.some((c) => c.id === 'plan') ? ['a', 'b'] : [null]) {
    if (!want({ v, w, challenges, o, x })) continue;
    const run = runOf(B, arms, x, { variants: [...v, ...w], challenges }, o);
    const where = () => `${at} ${JSON.stringify([arms, x, v, w, challenges, o])}`;
    const fit = S.fitRun(run, B);
    assert.ok(fit.run && !fit.dropped.length, `${where()} ${fit.dropped}`);
    let s;
    try { s = S.buildSetup(run, B, pure); battle(s); } catch (e) { throw new Error(`${where()}：${e.message}`, { cause: e }); }
    assert.deepEqual(dangling(s), [], where());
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
  assert.ok(total.cases > 400 && total.ok > 900, JSON.stringify(total));
  // 先拿掉、後面又整張換掉的，那一隊回來了，沒有要略過的
  assert.ok(quiet.every((at) => / 用 list 寫 /.test(at)), JSON.stringify(quiet));
});
test('固定種子亂組：好幾層一起拿、一起點名，照樣開得起來', async () => {
  const battle = await engine();
  let seed = 20;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (l) => l[Math.floor(rnd() * l.length)];
  const total = { ok: 0, skipped: 0 };
  const rounds = 60 * Number(process.env.SETTLE_ROUNDS ?? 1);
  for (let i = 0; i < rounds; i++) {
    const j = base();
    const names = ['x1', 'x2', 'x3'];
    const order = () => pick(Object.values(ORDERS))(pick([...names, 'bb1']));
    // 同一層不改同一格兩次：一個命令、一個時間表或條件
    const patch = (by) => {
      const [style, write] = pick(Object.entries(STYLES).filter(([k]) => k !== 'part' && (k !== 'group' || by === 'choice')));
      const who = pick(['dd3', 'bb1', ...names]);
      const one = style === 'group' ? [{ group: who, order: order() }] : rnd() < 0.5 ? [{ set: G(who, '.order'), to: order() }] : write(order(), j);
      const two = pick(Object.entries(SPOTS).filter(([k]) => k !== 'around').map(([, f]) => f))(pick(names));
      return [[one, [two]], [one, []], [[], [two]]][Math.floor(rnd() * 3)].flat();
    };
    for (const by of ['choice', 'variant']) if (rnd() < 0.7) NAMERS[by](j, patch(by));
    for (const by of ['rampage', pick(['variant', 'swap']), 'card']) if (rnd() < 0.7) REMOVERS[by](j, pick([['x1'], ['x2'], ['x3'], ['x1', 'x2'], names]));
    // 有人找不到的照開（擋不擋是檢查的事）；別的錯是產生的寫壞了
    assert.deepEqual(badOf(j).filter((x) => !/x[123]/.test(x.say)), [], `第 ${i} 種`);
    const n = openAll(j, battle, `第 ${i} 種`);
    total.ok += n.ok;
    total.skipped += n.skipped;
  }
  assert.ok(total.ok > rounds * 5 && total.skipped > rounds, JSON.stringify(total));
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
test('過關條件換成要找已經拿掉的隊：兩樣疊在一起檢查就擋', () => {
  const j = base();
  NAMERS.card(j, [{ set: 'segments.single-run.roles.pilot.goal.common.win', to: { doomed: { group: 'x1', atLeast: 1 } } }]);
  assert.deepEqual(badOf(j), []);
  gone(j);
  assert.ok(badOf(j).some((x) => x.path === 'challenges.card.patch.0' && /goal/.test(x.say)), JSON.stringify(badOf(j)));
});
test('兩層各加一隊同名的：後面那一隊略過；自己那一層就寫錯的照樣丟例外', () => {
  const j = base();
  const twin = { ...clone(seg(j).groups.find((g) => g.id === 'cap1')), id: 'twin' };
  const more = [{ add: 'segments.single-run.groups', item: twin }];
  j.variants = [{ id: 'gone', set: 'mood', patch: more }];
  NAMERS.choice(j, more);
  assert.deepEqual(badOf(j), []);
  const s = fly(j, 'b');
  assert.deepEqual([s.groups.filter((g) => g.id === 'twin').length, s.skipped], [1, ['choices.plan.options.b.effect.0：segments.single-run.groups 裡已經有 twin，沒有套']]);
  j.variants[0].patch = [{ set: 'segments.single-run.nothing.at.all', to: 1 }];
  assert.throws(() => fly(j), /補丁套不上/);
});
test('只有一段、寫了帶入，前面沒有走過：照檔案的開場狀態開', () => {
  const j = base();
  seg(j).carry = [{ from: 'wave-1', group: 'bb1', fields: ['alive', 'zones'] }];
  const got = [];
  const core = { ...pure, carryIn: () => ({ groups: { bb1: { units: [], skipped: true, initial: { heelDeg: 90 } } }, world: {}, numbers: {} }), applyCarry: (g, c) => { if (c) got.push([g.id, c.skipped, c.initial.heelRad]); return g; } };
  const s = S.buildSetup(runOf(open(j), 'breakthrough', 0, {}, 'a'), open(j), core);
  assert.deepEqual([got, s.skipped], [[['bb1', true, Math.PI / 2]], undefined]);
});
test('設計書的九份樣本：每一種組合都展開一次，沒有要略過的；再把任何一隊拿掉，也沒有人去找不在的隊', () => {
  const prod = (l) => l.reduce((a, x) => a.flatMap((p) => x.map((y) => [...p, y])), [[]]);
  const files = fs.readdirSync(path.join(ROOT, 'docs/plans/08-samples')).filter((f) => f.endsWith('.json'));
  assert.equal(files.length, 9);
  const total = { all: 0, gone: 0 };
  for (const [i, f] of files.entries()) {
    const j = json(`docs/plans/08-samples/${f}`);
    const at = (x, p) => `第 ${i + 1} 份 ${x} ${JSON.stringify(p)}`;
    for (const ch of j.chains) for (const [arms, x] of combosOf(ch, j.rampage?.choices)) {
      const draws = {};
      for (const v of j.variants ?? []) (draws[v.set ?? v.id] ??= [null]).push(v.id);
      const cards = arms === 'breakthrough' ? [null, ...(j.challenges ?? []).filter((c) => !c.rampage || c.rampage.includes(x)).map((c) => c.id)] : [null];
      const asks = ch.steps.map((s) => s.choices ?? j.transits?.find((t) => t.id === s.transit)?.options).filter(Boolean).map((q) => j.choices.find((c) => c.id === q).options.map((o) => [q, o.id]));
      for (const [v, card, choices, difficulty] of prod([prod(Object.values(draws)), cards, prod(asks), ['easy', 'normal', 'hard']])) {
        const p = pickOf(ch.id, arms, x, { variants: v.filter(Boolean), challenges: card ? [card] : [], choices, difficulty });
        const got = settle(j, p);
        assert.deepEqual([got.bad, got.skipped, missing(got.file, ch)], [[], [], []], at('原樣', p));
        total.all++;
      }
    }
    for (const s of j.segments) for (const g of s.groups ?? []) {
      const less = { ...j, variants: [...(j.variants ?? []), { id: 'less', set: 'less', patch: [{ remove: `segments.${s.id}.groups.${g.id}` }] }] };
      for (const { pick } of picksOf(j)) {
        const ch = j.chains.find((c) => c.id === pick.chain);
        if (!segsOf(j, ch).includes(s)) continue;
        const p = { ...pick, variants: [...pick.variants, 'less'] };
        const got = settle(less, p);
        assert.deepEqual([got.bad, missing(got.file, ch)], [[], []], at(`少了 ${s.id} 的 ${g.id}`, p));
        total.gone++;
      }
    }
  }
  assert.ok(total.all > 2000 && total.gone > 5000, JSON.stringify(total));
});
