// 組開場：假內容包每一條走得到的路線都組得出來；期望值照設計書一第 7、17 題手寫。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { moonOf } = require('../../../engine/schema/setup.js');
const ROOT = path.join(__dirname, '../../..');
const json = (f) => (fs.existsSync(path.join(ROOT, f)) ? JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')) : undefined);
const NAMES = ['alpha-1944', 'mixed-sea', 'small-island', 'full-fields'];
// 假的玩法零件放在假內容包裡
const reader = (over = {}) => (f) => over[f] ?? json(f.replace(/^modes\//, 'packs/_fake/modes/'));
const open = (name, change) => {
  const f = `packs/_fake/campaigns/${name}.json`;
  const j = json(f);
  change?.(j);
  return S.openCampaign(reader({ [f]: j }), `_fake.${name}`, ['common']);
};
const SLOTS = { factor: 1, ship: 12, air: 24, vehicle: 12, fixed: 24, squad: 12, attackers: { air: 6, ship: 4, fixed: 8, vehicle: 4 }, inflight: { missile: 16, bomb: 24, torpedo: 8 } };
// 核心的純函式由外面傳進來；這裡只要最簡單的
const core = {
  chainState: (run) => ({ restarts: { [run.path.at(-1).seg]: 0 }, livesLeft: null, chose: Object.fromEntries(run.path.filter((s) => s.kind === 'choice').map((s) => [s.choice, s.picked])), counts: {} }),
  howMany: (c) => c.table[0][1], carryIn: () => ({ groups: {}, world: {}, numbers: {} }), applyCarry: (g) => g,
};
const single = (ch) => ch.steps.filter((s) => s.seg).length === 1 && Boolean(ch.steps.at(-1).seg);
function runOf(B, id, arms, rampage, more = {}, step = {}) {
  const ch = B.chains.find((c) => c.id === id);
  const last = ch.steps.at(-1);
  const choices = ch.steps.filter((s) => s.choices).map((s) => ({ kind: 'choice', step: s.id ?? s.choices, choice: s.choices, picked: B.choices.find((c) => c.id === s.choices).default }));
  return {
    schema: 1, campaign: B.id, scene: ch.scene, chain: id, arms, rampage, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, ...more,
    path: [...choices, { kind: 'seg', step: last.id ?? last.seg, seg: last.seg, role: last.roles[0], loadout: null, assists: [], seed: 7, slots: SLOTS, restarts: 0, result: null, ...step }],
  };
}
const build = (B, ...a) => S.buildSetup(runOf(B, ...a), B, core);
/** 走遍每一個值 */
function each(v, f, p = '') { f(v, p); if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) each(x, f, p ? `${p}.${k}` : k); }

test('每一條只有一段的路線 × 兵器 × 無雙 × 角色都組得出來；裡面沒有 @、沒有兵器與無雙的字、沒有壞掉的數字', () => {
  let n = 0;
  for (const name of NAMES) {
    const B = open(name);
    for (const ch of B.chains.filter(single)) for (const x of [0, 2, 3]) for (const arms of x ? ch.rampageArms ?? ch.arms : ch.arms) for (const role of ch.steps.at(-1).roles) {
      const { run, ...s } = build(B, ch.id, arms, x, {}, { role });
      n++;
      const at = `${name} ${ch.id} ${arms} ×${x} ${role}`;
      assert.equal(run.chain, ch.id);
      each(s, (v, p) => {
        if (typeof v === 'number') assert.ok(Number.isFinite(v), `${at} ${p}`);
        if (typeof v === 'string' && v[0] === '@') assert.match(p, /onPlayerLost\.from$/, `${at} ${p}＝${v}`);
        if (/\.(historic|breakthrough|byArms)$/.test(p)) assert.fail(`${at} ${p}`);
      });
      // 出現的兵器、武器都在表裡
      for (const g of [...s.groups, ...s.roles]) assert.ok(s.tables.units[g.unit], `${at} ${g.unit}`);
      for (const u of Object.values(s.tables.units)) for (const l of Object.values(u.loadouts)) for (const w of l.stores) assert.ok(s.tables.weapons[w.store], `${at} ${w.store}`);
      assert.equal(s.rampage === null, x === 0);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
      assert.deepEqual(build(B, ch.id, arms, x, {}, { role }).groups, s.groups);
    }
  }
  assert.ok(n >= 50, `只組了 ${n} 種`);
});
test('座標是 [東, 上, 南]，航向是弧度；接點換成座標，範圍留名字', () => {
  const s = build(open('small-island'), 'walk', 'breakthrough', 0);
  const loose = build(open('small-island', (j) => { delete j.segments[0].groups[0].hdg; }), 'walk', 'breakthrough', 0);
  const posts = s.groups.find((g) => g.id === 'posts');
  assert.deepEqual(posts.at, [[-30, 0, 60], [40, 0, 55], [0, 0, 0]]);
  assert.equal(posts.hdg, Math.PI);
  assert.equal(posts.more.hdgs, undefined); // 自己寫了航向，每一個都照它
  const own = json('packs/_fake/terrain/dot/anchors.json').anchors;
  assert.deepEqual(loose.groups.find((g) => g.id === 'posts').more.hdgs, ['gun_1', 'gun_2', 'gun_3'].map((n) => (own[n].hdg * Math.PI) / 180));
  assert.deepEqual(s.world.anchors.lane_in.line, [[0, 1500, 9000], [0, 600, 400]]);
  assert.deepEqual(s.groups.find((g) => g.id === 'boats').standing, { do: 'unload', at: [0, 0, 120] });
  assert.deepEqual([s.world.bounds.warnKm, s.world.bounds.returnKm], [8, 9]); // 半徑 10 公里：八成、九成
  assert.equal(s.env.timeSec, 8 * 3600);
});
test('無雙：換機、彈藥、時間乘數、攻擊的數目、進場表都換好', () => {
  const B = open('alpha-1944');
  const s = build(B, 'air-modern', 'historic', 3);
  assert.deepEqual(s.roles[0].onPlayerLost, { do: 'next-unit', when: 'now', from: '@same', lives: null });
  assert.deepEqual([s.roles[0].fuelRule, s.roles[0].onDry], ['off', null]);
  assert.deepEqual(s.rampage.refillSec, { '_fake.egg': 2, '_fake.gun-20': 0 });
  assert.deepEqual(s.difficulty.enemy.attackers, { air: 3, ship: 4, fixed: 8, vehicle: 3 }); // 2、3、5、2 × 1.5 進位，不超過名額
  assert.deepEqual(s.difficulty.ally.attackers, { air: 2, ship: 3, fixed: 5, vehicle: 2 });
  assert.deepEqual(s.scale.map((x) => [x.id, x.base, x.total]), [['escorts', 5, 15], ['cap1', 4, 12]]);
  assert.deepEqual(s.sets.escorts, ['ca2', 'dd3']);
  assert.equal(s.boost['_fake.gun-20'].damage, 3); // 武器寫的蓋過整份的 2
  assert.equal(s.boost['_fake.egg'].damage, 2);
  assert.equal(build(B, 'air-modern', 'breakthrough', 3).boost, null);
  assert.equal(build(B, 'air-modern', 'breakthrough', 0).boost, null);
});
test('時間乘數：史實 1.5、三倍再乘 1.5，夾到上限；換機次數是命減一', () => {
  const B = open('alpha-1944', (j) => {
    for (const S2 of j.segments) if (S2.id === 'single-run') { delete S2.rampage.timeCapSec; delete S2.rampage.x3TimeScale; delete S2.rampage.byArms.historic.timeScale; }
    Object.assign(j.rampage, { timeCapSec: 700, x3TimeScale: 1.5, byArms: { historic: { timeScale: 1.5 } }, respawn: { limit: 2, delaySec: 4 } });
    for (const R of Object.values(j.segments.find((x) => x.id === 'single-run').roles)) R.goal.rampage.stars[1] = { win: { within: 200 } };
  });
  const within = (arms, x) => build(B, 'air-modern', arms, x).goal.stars[1].win.within;
  assert.deepEqual([within('breakthrough', 2), within('breakthrough', 3), within('historic', 2), within('historic', 3)], [200, 300, 300, 450]);
  const s = build(B, 'air-modern', 'historic', 2);
  assert.equal(s.roles[0].onPlayerLost.lives, 3);
  assert.equal(s.rampage.respawnSec, 4);
});
test('換年份只換規則包，開場的兵器表跟著換', () => {
  const at = (rules) => build(open('mixed-sea', (j) => { j.rules = rules; }), 'sub', 'historic', 0).tables;
  assert.notDeepEqual(at(['_fake.era-1943']), at(['_fake.era-1945']));
});
test('代用的換上去，原來的代號不出現', () => {
  const s = build(open('alpha-1944', (j) => { j.substitutes = [{ unit: '_fake.dart', use: '_fake.second-iron', text: 'x' }]; }), 'air-modern', 'breakthrough', 0);
  assert.equal(s.groups.find((g) => g.id === 'dd3').unit, '_fake.second-iron');
  assert.equal(s.tables.units['_fake.dart'], undefined);
});
test('掛載：沒選用預設、加量另成一套、自己配的照抄、沒有的擋', () => {
  const B = open('alpha-1944');
  const carry = (loadout, arms = 'breakthrough') => { const s = build(B, 'air-modern', arms, 0, {}, { loadout }); const n = s.roles[0].more.loadout; return [n, s.tables.units[s.roles[0].unit].loadouts[n].stores.reduce((a, x) => a + x.count, 0)]; };
  const [plus, many] = carry(null);
  const name = plus.replace('+plus', '');
  const [plain, few] = carry({ name, ammo: 'standard' });
  assert.match(plus, /\+plus$/);
  assert.equal(plain, name);
  assert.ok(many > few, `${many} 沒有比 ${few} 多`);
  assert.deepEqual(carry({ stores: [{ station: 'left', store: '_fake.egg', count: 3 }], ammo: 'standard' }), ['custom', 3]);
  assert.throws(() => carry('no-such'), /沒有掛載 no-such/);
});
test('只有代號的兵器、沒有的角色、好幾段的鏈，都丟得出原因', () => {
  const B = open('alpha-1944');
  assert.throws(() => build(B, 'air-modern', 'breakthrough', 0, {}, { role: 'nobody' }), /沒有角色 nobody/);
  assert.throws(() => build(B, 'air', 'historic', 0), /0-5e/);
  const less = { ...B, files: Object.fromEntries(Object.entries(B.files).filter(([f]) => !f.includes('big-iron'))) };
  assert.throws(() => build(less, 'air-modern', 'breakthrough', 0), /沒有兵器 _fake\.big-iron/);
});
test('月亮：新月、滿月、半月', () => {
  assert.ok(moonOf('2000-01-06', '18:14') < 0.01);
  assert.ok(moonOf('2000-01-21', '04:40') > 0.98);
  assert.ok(Math.abs(moonOf('2000-01-14', '13:34') - 0.5) < 0.08);
});
test('換版後的紀錄：接得上的原樣，少了的丟掉並說出來，最後一步不在就重頭', () => {
  const B = open('alpha-1944');
  const run = runOf(B, 'air-modern', 'breakthrough', 0);
  assert.deepEqual(S.fitRun(run, B), { run, dropped: [] });
  const old = { ...run, variants: ['gone'], pickedOrder: 'gone', path: [{ kind: 'choice', step: 'gone', choice: 'gone', picked: 'x' }, ...run.path] };
  const now = S.fitRun(old, B);
  assert.deepEqual(now.run, run);
  assert.deepEqual(now.dropped, ['變化 gone', '步驟 gone', '題目 gone']);
  for (const x of [{ chain: 'gone' }, { schema: 0 }, { campaign: '_fake.other' }, { path: [{ ...run.path.at(-1), seg: 'gone' }] }, { path: null }]) assert.equal(S.fitRun({ ...run, ...x }, B).run, null);
});
test('交給世界的：潮位是數字、風向是弧度、漂的方向換成［東, 南］；時間表才放的遮蔽區和一開始就有的換得一樣', () => {
  const area = { id: 'late', kind: 'rain', at: [100, 200], radiusM: 500, drift: [3, 1] };
  const s = build(open('small-island', (j) => {
    const w = j.segments[0];
    w.world.tideM = '@tide_high';
    w.env.wind = [[0, 90, 5]];
    w.env.cloud = { cover: 0.5, baseM: 700, topM: 900 };
    w.areas = [{ ...area, id: 'first' }];
    w.events = [{ id: 'squall', when: { time: 5 }, do: [{ area }, { env: { wind: [[0, 180, 8]] } }] }];
  }), 'walk', 'breakthrough', 0);
  assert.equal(s.world.tideM, 1.2);
  assert.deepEqual(s.env.wind, [[0, Math.PI / 2, 5]]);
  const [first] = s.world.areas;
  assert.deepEqual([first.at, first.drift, first.topM, first.blocks], [[100, 0, -200], [3, -1], 700, ['eye', 'lock']]);
  const [put, change] = s.events.find((e) => e.id === 'squall').do;
  assert.deepEqual(put.area, { ...first, id: 'late' });
  assert.deepEqual(change.env.wind, [[0, Math.PI, 8]]);
});
test('方向只換一次：檔案的［東, 北］與度，在這裡換成引擎的軸向與弧度，核心照收到的用；同一包組第二次也一樣', () => {
  // 每個值換零次、一次、兩次都不一樣，換錯次數看得出來
  const at = [30, 70];
  const B = open('small-island', (j) => {
    const w = j.segments[0];
    w.groups.push({ id: 'walker', side: 'red', unit: '_fake.box-boat', count: 1, at, hdg: 40, order: { do: 'goto', at, hdg: 40 } });
    w.env.wind = [[0, 40, 5]];
    const area = (id) => ({ id, kind: 'rain', at, radiusM: 500, topM: 900, drift: [3, 7] });
    w.areas = [area('first')];
    w.events = [{ id: 'later', when: { time: 5 }, do: [{ area: area('late') }, { order: 'walker', to: { do: 'goto', at, hdg: 40 } }, { env: { wind: [[0, 40, 5]] } }] }];
  });
  const before = JSON.stringify(B);
  const s = build(B, 'walk', 'breakthrough', 0);
  const once = { at: [30, 0, -70], hdg: (40 * Math.PI) / 180 };
  const g = s.groups.find((x) => x.id === 'walker');
  const [put, order, change] = s.events[0].do;
  for (const x of [g, g.standing, order.to]) assert.deepEqual({ at: x.at, hdg: x.hdg }, once);
  for (const a of [s.world.areas[0], put.area]) assert.deepEqual([a.at, a.drift], [once.at, [3, -7]]);
  for (const e of [s.env, change.env]) assert.deepEqual(e.wind, [[0, once.hdg, 5]]);
  assert.equal(JSON.stringify(B), before);
  assert.deepEqual(build(B, 'walk', 'breakthrough', 0), s);
});
// —— 第 1 輪審核退回的 ——
/** 出擊前問一題：a 是預設，擊落 1 架；b 是 2 架 */
const askFirst = (j, options = ['a', 'b']) => {
  const word = (n) => ({ a: 1, b: 2 }[n]);
  const S1 = j.segments.find((x) => x.id === 'single-run');
  j.choices.push({ id: 'plan', title: 'choice.next-wave.title', seconds: 20, default: 'a', options: options.map((id) => ({ id, text: 'choice.next-wave.aa', effect: [{ set: 'segments.single-run.groups.cap1.count', to: word(id) }] })) });
  j.chains.find((c) => c.id === 'air-modern').steps.unshift({ choices: 'plan' });
  return S1;
};
const planned = (picked) => ({ path: [{ kind: 'choice', step: 'plan', choice: 'plan', picked }] });
/** 存著的紀錄換到新版：先過 fitRun，再真的組一次 */
const again = (saved, B) => { const { run, dropped } = S.fitRun(saved, B); return { run, dropped, setup: run && S.buildSetup(run, B, core) }; };

test('換版後掛載改名、自己配的武器沒了、題目搬走：換成預設並說出來，照樣開得了場', () => {
  const old = open('alpha-1944');
  const run = (loadout, more = {}) => runOf(old, 'air-modern', 'breakthrough', 0, more, { loadout });
  const lost = again(run('mixed-gone'), old);
  assert.deepEqual([lost.run.path.at(-1).loadout, lost.dropped], [null, ['掛載 mixed-gone']]);
  const part = again(run({ stores: [{ station: 'left', store: '_fake.gone-bomb', count: 1 }, { station: 'right', store: '_fake.egg', count: 1 }], ammo: 'standard' }), old);
  assert.deepEqual([part.run.path.at(-1).loadout, part.dropped], [{ stores: [{ station: 'right', store: '_fake.egg', count: 1 }], ammo: 'standard' }, ['武器 _fake.gone-bomb']]);
  const all = again(run({ stores: [{ station: 'left', store: '_fake.gone-bomb', count: 1 }], ammo: 'standard' }), old);
  assert.deepEqual([all.run.path.at(-1).loadout, all.dropped], [null, ['武器 _fake.gone-bomb']]);
  // 題目還在這一場，可是換了角色：這個角色沒有
  const moved = open('alpha-1944', (j) => {
    const { roles } = j.segments.find((x) => x.id === 'single-run');
    roles.other = JSON.parse(JSON.stringify(roles.pilot));
    j.arms.breakthrough.units.other = j.arms.breakthrough.units.pilot;
    roles.pilot.goal.breakthrough.orders = roles.pilot.goal.breakthrough.orders.map((o) => ({ ...o, id: 'fresh-one' }));
  });
  const word = again(run(null, { pickedOrder: 'defang' }), moved);
  assert.deepEqual([word.run.pickedOrder, word.dropped], [null, ['題目 defang']]);
  assert.equal(again(run(null, { pickedOrder: 'defang' }), old).run.pickedOrder, 'defang');
  // 這種兵器沒有這個角色的機種了：接不上
  assert.equal(S.fitRun(run(null), open('alpha-1944', (j) => { delete j.arms.breakthrough.units.pilot; })).run, null);
});
test('換版後選項沒了換成新版的預設，多出來的題補上預設，都說出來', () => {
  const count = (x) => x.setup.groups.find((g) => g.id === 'cap1').count;
  const two = open('alpha-1944', (j) => askFirst(j));
  const one = open('alpha-1944', (j) => askFirst(j, ['a']));
  const saved = runOf(two, 'air-modern', 'breakthrough', 0, {});
  saved.path[0].picked = 'b';
  assert.equal(count(again(saved, two)), 2);
  const now = again(saved, one);
  assert.deepEqual([now.run.path[0].picked, now.dropped, count(now)], ['a', ['選項 plan.b，改用 a'], 1]);
  const none = again({ ...saved, path: saved.path.slice(1) }, two);
  assert.deepEqual([none.run.path[0], none.dropped, count(none)], [planned('a').path[0], ['沒選過 plan，用 a'], 1]);
  // 最後一步就是那一題：也換得過去
  assert.deepEqual(S.fitRun({ ...saved, path: [saved.path[0]] }, one).run.path, planned('a').path);
  // 有條件才問的題，這裡判不了，不補
  const maybe = open('alpha-1944', (j) => { askFirst(j); j.chains.find((c) => c.id === 'air-modern').steps[0].when = { chose: { choice: 'plan', option: 'a' } }; });
  assert.deepEqual(S.fitRun({ ...saved, path: saved.path.slice(1) }, maybe).dropped, []);
});
test('出擊前選項改某一隊的命令：組開場時就換好，只換第一個走到、有那一隊的段；難度那一層仍蓋在上面', () => {
  const order = { do: 'attack', target: 'player', side: 'left' }; // 打自己人的檢查會擋，開場也會退掉
  const make = (more) => open('alpha-1944', (j) => { askFirst(j); j.choices.at(-1).options[1].effect.push({ group: 'dd3', order }); more?.(j); });
  const standing = (B, picked) => { const run = runOf(B, 'air-modern', 'breakthrough', 0); run.path[0].picked = picked; return S.buildSetup(run, B, core).groups.find((g) => g.id === 'dd3').standing; };
  assert.equal(standing(make(), 'a').do, 'escort');
  const now = standing(make(), 'b');
  assert.deepEqual([now.do, now.target, now.side], ['attack', 'player', 'left']);
  assert.equal(standing(make((j) => { j.byDifficulty = { ...j.byDifficulty, normal: { patch: [{ set: 'segments.single-run.groups.dd3.order', to: { do: 'patrol', area: '@area_cap' } }] } }; }), 'b').do, 'patrol');
  // 中間那一段可能跳過：走過了就算它的，後面那一段照舊；沒走過就輪到後面那一段
  const seg = (id) => ({ id, groups: [{ id: 'x', order: { do: 'goto' } }], roles: {} });
  const file = { chains: [{ id: 'c', arms: ['historic'], steps: [{ choices: 'q' }, { seg: 'mid', when: {} }, { seg: 'end' }] }], segments: [seg('mid'), seg('end')], choices: [{ id: 'q', options: [{ id: 'o', effect: [{ group: 'x', order }] }] }] };
  const dos = (walked) => S.expand(file, S.pickOf('c', 'historic', 0, { choices: [['q', 'o']], walked })).file.segments.map((x) => x.groups[0].order.do);
  assert.deepEqual([dos(['mid', 'end']), dos(['end']), dos(undefined)], [['attack', 'goto'], ['goto', 'attack'], ['attack', 'attack']]);
});
test('穿越自己配：外殼給的武器清單收得進包；沒給的、不存在的說得出是哪一種，場照開', () => {
  const f = '_fake.alpha-1944';
  const ids = fs.readdirSync(path.join(ROOT, 'packs/_fake/units')).filter((n) => json(`packs/_fake/units/${n}/weapon.json`)).map((n) => `_fake.${n}`);
  assert.ok(ids.length >= 5);
  const [bare, full] = [[], [...ids, '_fake.no-such']].map((weapons) => S.openCampaign(reader(), f, ['common'], weapons));
  const hang = (B, store, count = 1, station = 'belly') => build(B, 'air-modern', 'breakthrough', 0, {}, { loadout: { stores: [{ station, store, count }], ammo: 'standard' } });
  for (const id of ids) { const s = hang(full, id); assert.deepEqual([s.roles[0].more.loadout, s.roles[0].more.missing], ['custom', undefined], id); assert.ok(s.tables.weapons[id], id); }
  const gone = ids.filter((id) => !hang(bare, id).tables.weapons[id]);
  assert.ok(gone.length, '沒有一種是包裡沒有的，這條測試就沒測到');
  for (const id of gone) assert.deepEqual(hang(bare, id).roles[0].more.missing, [`武器 ${id}`]);
  assert.deepEqual(hang(full, '_fake.no-such').roles[0].more.missing, ['武器 _fake.no-such']);
  // 掛點不存在：不收，一樣說出來
  assert.deepEqual(hang(full, '_fake.egg', 1, 'nose').roles[0].more.missing, ['掛點 nose']);
});
test('兵器表本來就有一套叫 custom：自己配的不蓋掉它', () => {
  const p = 'packs/_fake/units/dash/unit.json';
  const u = json(p);
  u.loadouts.custom = [{ station: 'left', store: '_fake.egg', count: 1 }];
  const B = S.openCampaign(reader({ [p]: u }), '_fake.alpha-1944', ['common']);
  const s = build(B, 'air-modern', 'breakthrough', 0, {}, { loadout: { stores: [{ station: 'right', store: '_fake.egg', count: 2 }], ammo: 'standard' } });
  const { loadouts } = s.tables.units[s.roles[0].unit];
  assert.equal(loadouts.custom.stores[0].station, 'left');
  assert.equal(loadouts[s.roles[0].more.loadout].stores[0].station, 'right');
});
test('存檔裡什麼都可能壞：回 null 和原因，不丟例外；接得上的一定組得出來', () => {
  const B = open('alpha-1944');
  const run = runOf(B, 'air-modern', 'breakthrough', 0);
  const { variants: _v, ...noVariants } = run;
  const { challenges: _c, ...noChallenges } = run;
  const step = (x) => ({ ...run, path: [{ ...run.path[0], ...x }] });
  for (const x of [null, 5, [], {}, noVariants, noChallenges, { ...run, variants: 'x' }, { ...run, path: [] }, { ...run, path: [null] }, { ...run, path: [null, ...run.path] }, { ...run, path: [{}] }, { ...run, rampage: 5 }, { ...run, rampage: '3' },
    { ...run, difficulty: 'gone' }, { ...run, difficulty: 'constructor' }, { ...run, arms: 'constructor' }, { ...run, chain: 'constructor' }, step({ slots: null }), step({ seed: '7' }), step({ role: 'constructor' }), step({ kind: 'other' })]) {
    const got = S.fitRun(x, B);
    assert.equal(got.run, null, JSON.stringify(x)?.slice(0, 200));
    assert.ok(got.dropped.at(-1), JSON.stringify(x));
  }
  for (const loadout of [5, [], {}, { stores: 5 }, { stores: [null] }, { stores: [{ station: 'left', store: 5, count: 1 }] }, { stores: [{ station: 'constructor', store: '_fake.egg', count: 1 }] }, { stores: [{ station: 'left', store: '_fake.egg', count: -1 }] }, 'constructor', { name: 'constructor' }, { name: 5 }]) assert.ok(again(step({ loadout }), B).setup, JSON.stringify(loadout));
});
test('打仗前面還有航程的鏈：好幾段的規則接上以前先丟例外，不當成沒飛過', () => {
  const B = open('alpha-1944', (j) => { j.transits = [{ id: 'fly' }]; j.chains.find((c) => c.id === 'air-modern').steps.unshift({ transit: 'fly' }); });
  assert.throws(() => build(B, 'air-modern', 'breakthrough', 0), /0-5e/);
});
test('公開接口的型別：核心那一種寫法的 applyCarry 接得上；武器清單可以不給', () => {
  const ts = require('typescript');
  const file = path.join(ROOT, 'engine/schema/test-glue.ts');
  const code = `import type * as P from '../public.d.ts';
type Pure = { readonly judge: typeof P.judge; readonly chainState: typeof P.chainState; readonly settle: typeof P.settle };
declare function applyCarry<G extends { id: string; more: any }>(group: G, c: { units: { life: string }[]; skipped: boolean; initial: any } | undefined): G;
declare function howMany(count: any, numbers: Record<string, number>): number;
export const go = (P1: typeof P, run: P.ChainRun, pure: Pure) => P1.buildSetup(run, P1.openCampaign(() => undefined, 'a.b'), { ...pure, applyCarry, howMany });
export const list = (P1: typeof P) => P1.openCampaign(() => undefined, 'a.b', ['common'], ['a.c']);`;
  const { options } = ts.convertCompilerOptionsFromJson({ strict: true, noEmit: true, target: 'es2023', lib: ['es2023', 'dom', 'dom.iterable'], module: 'esnext', moduleResolution: 'bundler', allowImportingTsExtensions: true, types: [] }, ROOT);
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  host.fileExists = (f) => f === file || fileExists(f);
  host.readFile = (f) => (f === file ? code : readFile(f));
  host.getSourceFile = (f, ...a) => (f === file ? ts.createSourceFile(f, code, a[0]) : getSourceFile(f, ...a));
  const bad = ts.getPreEmitDiagnostics(ts.createProgram([file], options, host)).map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' '));
  assert.deepEqual(bad, []);
});
// —— 第 2 輪審核退回的 ——
/** 多一隊背景的 far；第一題的 b 改某一隊的命令；far 由 gone 說的那一層拿掉 */
const withFar = (effect, gone = {}) => (j) => {
  const s = askFirst(j);
  s.groups.push({ ...JSON.parse(JSON.stringify(s.groups.find((g) => g.id === 'cap1'))), id: 'far' });
  j.choices.at(-1).options[1].effect.push(effect);
  if (gone.rampage) (s.rampage.patch ??= []).push({ remove: 'groups.far' });
  if (gone.variant) (j.variants ??= []).push({ id: 'alone', set: 'mood', patch: [{ remove: 'segments.single-run.groups.far' }] });
};
const saidOf = (change) => {
  const j = json('packs/_fake/campaigns/alpha-1944.json');
  change(j);
  return S.checkCampaign(j, S.makeLibrary(reader(), { pack: '_fake', others: ['common'] })).report.list.filter((x) => ['bad', 'warn'].includes(x.level));
};
const fly = (B, arms, x, more) => { const run = runOf(B, 'air-modern', arms, x, more); run.path[0].picked = 'b'; const fit = S.fitRun(run, B); assert.deepEqual(fit, { run, dropped: [] }); return S.buildSetup(run, B, core); };
const PATROL = { group: 'far', order: { do: 'patrol', area: '@area_cap' } };
const HUNT = { group: 'dd3', order: { do: 'escort', target: 'far' } };

test('選項改的那一隊被無雙或變化拿掉：是正當寫法，只提醒；開場略過那一筆、說出來，場照開', () => {
  // 變化 × 選項疊在一起本來就不查，只有無雙那種提醒得到
  const [byRampage, byVariant] = [{ rampage: true }, { variant: true }].map((gone) => {
    const change = withFar(PATROL, gone);
    const list = saidOf(change);
    assert.deepEqual(list.filter((x) => x.level === 'bad'), []);
    assert.equal(list.some((x) => x.level === 'warn' && x.path === 'choices.plan.options.b.effect.1' && /沒有 far/.test(x.say)), Boolean(gone.rampage), JSON.stringify(list));
    return open('alpha-1944', change);
  });
  const far = (s) => s.groups.find((g) => g.id === 'far');
  const plain = fly(byRampage, 'breakthrough', 0);
  assert.deepEqual([far(plain).standing.do, plain.skipped], ['patrol', undefined]);
  const alone = { variants: ['alone'] };
  for (const [B, arms, x, more] of [[byRampage, 'breakthrough', 2], [byRampage, 'historic', 3], [byVariant, 'breakthrough', 0, alone], [byVariant, 'breakthrough', 2, alone], [byVariant, 'historic', 3, alone]]) {
    const s = fly(B, arms, x, more);
    assert.equal(far(s), undefined);
    assert.deepEqual(s.skipped, ['choices.plan.options.b.effect.1：這一次沒有 far，沒有套']);
    assert.equal(s.groups.find((g) => g.id === 'cap1').count, 2); // 選項的其他部分照樣有用
  }
});
test('選項叫一隊去找已經拿掉的隊：無雙那種檢查就擋；變化 × 選項疊起來只提醒，開場略過，命令照原來的', () => {
  const bad = saidOf(withFar(HUNT, { rampage: true })).filter((x) => x.level === 'bad');
  assert.ok(bad.length && bad.every((x) => /far/.test(x.say)), JSON.stringify(bad));
  assert.deepEqual(saidOf(withFar(HUNT, { variant: true })).filter((x) => x.level === 'bad' || /略過/.test(x.say)).map((x) => [x.level, x.path, x.say]), [['warn', 'choices.plan.options.b.effect.1', '展開 air-modern・breakthrough・alone＋plan＝b：這一次沒有 far，開場會略過這一筆']]);
  for (const gone of [{ rampage: true }, { variant: true }]) {
    const s = fly(open('alpha-1944', withFar(HUNT, gone)), 'breakthrough', gone.rampage ? 2 : 0, gone.variant && { variants: ['alone'] });
    const order = s.groups.find((g) => g.id === 'dd3').standing;
    assert.deepEqual([order.do, order.target, s.skipped], ['escort', 'bb1', ['choices.plan.options.b.effect.1：這一次沒有 far，沒有套']]);
  }
  assert.equal(fly(open('alpha-1944', withFar(HUNT)), 'breakthrough', 0).groups.find((g) => g.id === 'dd3').standing.target, 'far');
});
test('戰鬥中才問的選項也一樣：隊伍不在的那一筆不交給核心', () => {
  const change = (effect, gone) => (j) => {
    withFar({ set: 'segments.single-run.groups.cap1.count', to: 2 }, gone)(j);
    j.choices.at(-1).options[1].effect.pop();
    j.choices.push({ id: 'mid', title: 'choice.next-wave.title', seconds: 20, default: 'a', options: [{ id: 'a', text: 'choice.next-wave.aa', effect }, { id: 'b', text: 'choice.next-wave.aa' }] });
    (j.segments.find((x) => x.id === 'single-run').events ??= []).push({ id: 'ask', when: { t: 60 }, do: [{ choice: 'mid' }] });
  };
  const both = [PATROL, { group: 'dd3', order: { do: 'hold' } }];
  const list = saidOf(change(both, { rampage: true }));
  assert.deepEqual(list.filter((x) => x.level === 'bad'), []);
  assert.ok(list.some((x) => x.level === 'warn' && x.path === 'choices.mid.options.a.effect.0'));
  const s = fly(open('alpha-1944', change(both, { rampage: true })), 'breakthrough', 2);
  assert.deepEqual([s.choices[0].options[0].effect.map((e) => e.group), s.skipped], [['dd3'], ['choices.mid.options.a.effect.0：這一次沒有 far，沒有套']]);
  assert.ok(saidOf(change([HUNT], { rampage: true })).some((x) => x.level === 'bad'));
});
test('設計書的樣本：無雙拿掉背景的隊，加一題改那一隊的命令，檢查照過', () => {
  const j = json('docs/plans/08-samples/britain-1940.json');
  const ch = j.chains.find((c) => c.id === 'raids');
  const S1 = j.segments.find((x) => x.id === 'three-raids');
  const before = S.checkCampaign(j).report.list.filter((x) => x.level === 'bad');
  (j.choices ??= []).push({ id: 'far', title: 'a.b', seconds: 20, default: 'go', options: [{ id: 'go', text: 'a.c', effect: [{ group: 'far-raid', order: S1.groups.find((g) => g.id === 'far-raid').order }] }, { id: 'no', text: 'a.d' }] });
  ch.steps.unshift({ choices: 'far' });
  assert.deepEqual([before, S.checkCampaign(j).report.list.filter((x) => x.level === 'bad')], [[], []]);
});
test('變化把坐的角色拿掉：接不上，回 null，不丟例外', () => {
  const B = open('alpha-1944', (j) => {
    const s = j.segments.find((x) => x.id === 'single-run');
    s.roles.other = JSON.parse(JSON.stringify(s.roles.pilot));
    for (const a of Object.values(j.arms)) a.units.other = a.units.pilot;
    j.chains.find((c) => c.id === 'air-modern').steps[0].roles.push('other');
    (j.variants ??= []).push({ id: 'alone', set: 'mood', patch: [{ remove: 'segments.single-run.roles.other' }] });
  });
  const got = S.fitRun(runOf(B, 'air-modern', 'breakthrough', 0, { variants: ['alone'] }, { role: 'other' }), B);
  assert.deepEqual([got.run, got.dropped], [null, ['角色 other 已經沒有可以開的']]);
});
test('超重只列出：檢查不擋，自己配的照掛；掛點不收那一種的照樣擋', () => {
  const [u, h] = ['packs/_fake/units/dash/unit.json', 'packs/_fake/units/dash/hull.json'];
  const { massKg } = json('packs/_fake/units/egg/weapon.json');
  const [unit, hull] = [json(u), json(h)];
  hull.stations = { left: { at: [-2, -0.5, 0], maxKg: massKg * 2 }, right: { at: [2, -0.5, 0], maxKg: massKg * 2, kinds: ['missile'] } };
  const said = (loadouts) => {
    const lib = S.makeLibrary(reader({ [h]: hull }), { pack: '_fake', others: ['common'] });
    return S.checkFile('unit', { ...unit, loadouts }, lib, { hull }).report.list.filter((x) => x.path.startsWith('loadouts')).map((x) => [x.level, x.say]);
  };
  const egg = (station, count) => ({ station, store: '_fake.egg', count });
  assert.deepEqual(said({ default: [egg('left', 1)] }), []); // 加量兩倍剛好滿
  assert.deepEqual(said({ default: [egg('left', 2)] }), [['info', `加量：掛點 left 最多 ${massKg * 2} 公斤，現在 ${massKg * 4}`]]);
  assert.deepEqual(said({ default: { stores: [egg('left', 1)], plus: [egg('left', 5)] } }), [['info', `加量：掛點 left 最多 ${massKg * 2} 公斤，現在 ${massKg * 5}`], ['info', `加量：全部掛點合計最多 ${massKg * 4} 公斤，現在 ${massKg * 5}`]]);
  assert.deepEqual(said({ default: [egg('right', 1)] }), [['bad', '掛點 right 只收 missile，_fake.egg 是 bomb']]);
  const B = S.openCampaign(reader({ [h]: hull }), '_fake.alpha-1944', ['common']);
  const hang = (...stores) => { const s = build(B, 'air-modern', 'breakthrough', 0, {}, { loadout: { stores, ammo: 'standard' } }); return [s.tables.units[s.roles[0].unit].loadouts.custom.stores, s.roles[0].more.missing]; };
  assert.deepEqual(hang(egg('left', 999)), [[egg('left', 999)], undefined]);
  assert.deepEqual(hang(egg('left', 1), egg('right', 1)), [[egg('left', 1)], ['武器 _fake.egg，掛點 right 不收']]);
});
test('變化和挑戰卡都要動同一隊：前面那一層拿掉了，後面的略過並說出來，場照開', () => {
  for (const patch of [{ remove: 'segments.single-run.groups.far' }, { set: 'segments.single-run.groups.far.count', to: 1 }]) {
    const change = (j) => { withFar(PATROL, { variant: true })(j); (j.challenges ??= []).push({ id: 'card', text: 'choice.next-wave.aa', patch: [patch] }); };
    assert.deepEqual(saidOf(change).filter((x) => x.level === 'bad'), []);
    const s = fly(open('alpha-1944', change), 'breakthrough', 0, { variants: ['alone'], challenges: ['card'] });
    assert.deepEqual(s.skipped, ['choices.plan.options.b.effect.1：這一次沒有 far，沒有套', 'challenges.card.patch.0：這一次沒有 far，沒有套']);
  }
});
