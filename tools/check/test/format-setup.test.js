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
