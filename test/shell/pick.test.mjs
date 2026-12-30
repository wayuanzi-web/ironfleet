// 戰役頁的選擇：真的戰役檔與假戰役都拿來試。純函式，不開瀏覽器
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boostOf, change, chainOf, loadsOf, settle, sortie, view, whyNot } from '../../engine/shell/front/pick.js';
import { assistsOf, seatOf } from '../../engine/shell/assist.js';
import { buildSetup, fitRun, openCampaign } from '../../engine/schema/index.js';
import * as core from '../../engine/core/index.js';
import { CAMPAIGN, campaign, reader } from './content.js';
import { FILES_READ } from './rig.mjs';
import { choose, enter, openRun } from '../../engine/shell/run.js';
import { keyOf } from '../../engine/shell/result.js';
import { LANG, pack } from './front-page.mjs';
const raw = campaign();
const Y = pack('pacific.yamato-1945'), A = pack('_fake.alpha-1944'), unitIn = (c) => (id) => { const [p, n] = id.split('@')[0].split('.'); return c.files[`packs/${p}/units/${n}/unit.json`]; }, has = (id) => id in LANG;
const see = (c, s, records = []) => view(c, s, { records, unit: unitIn(c), has });

test('第一次玩：穿越、無雙關、普通、武器加量；選出來的格式那邊收得下', () => {
  for (const c of [Y, A]) {
    const s = settle(c, {}, unitIn(c)), v = see(c, s); assert.deepEqual([s.arms, s.rampage, s.level, s.loads.breakthrough.ammo], ['breakthrough', 0, 'normal', 'plus']); assert.ok(v.ready);
    const { pick, crew } = sortie(c, s), run = enter(openRun(pick), { kind: 'seg', step: c.chains.find((x) => x.id === pick.chain).steps[0].seg, seg: c.chains.find((x) => x.id === pick.chain).steps[0].seg, roles: [crew.role] }, { ...crew, seed: 1, slots: { attackers: {} } });
    const fit = fitRun(run, c); assert.ok(fit.run, fit.dropped.join('、')); assert.deepEqual(fit.dropped, []);
  }
});

test('每一種選得到的組合都有鏈，按出擊都給得出來；選不到的都說得出原因', () => {
  for (const c of [Y, A]) for (const scene of new Set(c.chains.map((x) => x.scene))) for (const arms of ['historic', 'breakthrough']) for (const rampage of [0, 2, 3]) for (const role of ['pilot', 'captain', 'gunner']) for (const level of ['easy', 'normal', 'hard']) {
    const s = settle(c, { scene, arms, rampage, role, level }, unitIn(c)), v = see(c, s); if (v.ready) assert.equal(sortie(c, s).pick.chain, chainOf(c, s).id); else assert.ok(v.why);
    for (const x of [...v.roles, ...v.arms, ...v.rampage.options]) if (x.why) assert.ok(has(x.why), x.why);
    assert.ok(v.ready || v.roles.every((r) => r.why), '還有能玩的角色時，不會停在不能玩的上面');
  }
});

test('換一樣，別的不動；兩種兵器各記各的掛載', () => {
  const u = unitIn(A); let s = settle(A, { scene: '1甲', level: 'hard', arms: 'historic' }, u); const two = loadsOf(A, s, u)[1]?.id; assert.ok(two, '假戰役的史實有兩組');
  s = change(A, s, { loads: { ...s.loads, historic: { name: two, ammo: 'plus' } } }, u); const back = change(A, change(A, s, { arms: 'breakthrough' }, u), { arms: 'historic' }, u);
  assert.equal(back.loads.historic.name, two); assert.equal(back.level, 'hard'); assert.equal(back.scene, '1甲');
});

test('還在做的兵器標出來，按了有原因；沒有的打法不出現', () => {
  assert.equal(whyNot(Y, '10甲', 'pilot', 'historic'), 'wip'); const v = see(Y, settle(Y, {}, unitIn(Y))); assert.equal(v.arms.find((x) => x.id === 'historic').why, 'ui.front.wip.why');
  assert.equal(whyNot(A, '1乙', 'gunner', 'breakthrough'), 'wip'); assert.equal(whyNot(A, '1甲', 'captain', 'historic'), 'none');
});

test('無雙開著：彈藥無限、不能選武器量；史實無雙照戰役檔寫出加強了什麼', () => {
  const u = unitIn(A), s = settle(A, { scene: '1甲', arms: 'historic', rampage: 3 }, u), v = see(A, s); assert.equal(s.rampage, 3); assert.equal(v.load.ammo, false); assert.equal(v.load.endless, true); assert.equal(sortie(A, s).crew.loadout?.ammo, undefined);
  const c = { ...A, rampage: { ...A.rampage, byArms: { historic: { playerBoost: { damage: 2, reload: 1.5, blast: 1, salvo: 1, aimAssist: true } } } }, segments: A.segments.map((x) => ({ ...x, rampage: undefined })) };
  assert.deepEqual(boostOf(c, s), [{ text: 'ui.boost.damage', args: { n: 2 } }, { text: 'ui.boost.reload', args: { n: 1.5 } }, 'ui.boost.aim-assist']); assert.deepEqual(boostOf(c, { ...s, arms: 'breakthrough' }), []); assert.deepEqual(boostOf(c, { ...s, rampage: 0 }), []);
});

test('四格成績：打完記的那一筆，戰役頁讀得回來，而且只亮那一格', () => {
  const s = settle(Y, { rampage: 3 }, unitIn(Y)), { pick, crew } = sortie(Y, s), run = enter(openRun(pick), { kind: 'seg', step: 'strike', seg: 'strike', roles: ['pilot'] }, { ...crew, seed: 1, slots: {} });
  const rec = { key: keyOf(run), arms: 'breakthrough', rampage: 3, stars: 2, score: 9, ammo: 'infinite', assists: [], challenges: [], fictional: false, engine: '', at: '' }, cell = see(Y, s, [rec]).arms.find((x) => x.id === 'breakthrough').cells;
  assert.equal(cell.on.stars, 2); assert.equal(cell.off?.stars ?? 0, 0); assert.equal(see(Y, change(Y, s, { level: 'hard' }, unitIn(Y)), [rec]).arms.find((x) => x.id === 'breakthrough').cells.on?.stars ?? 0, 0, '別的難度不算');
});

test('輔助：照難度給起始值，玩家改過的優先', () => {
  const ids = ['aim.follow', 'pullup.auto', 'deck.assist', 'flak.friendly'], on = (level, mine = {}) => assistsOf(ids, level, mine).filter((a) => a.on).map((a) => a.id);
  assert.deepEqual(on('easy'), ['pullup.auto', 'deck.assist', 'flak.friendly']); assert.deepEqual(on('normal'), ['pullup.auto', 'deck.assist']); assert.deepEqual(on('hard'), ['deck.assist']); assert.deepEqual(on('hard', { 'aim.follow': true, 'deck.assist': false }), ['aim.follow']);
  assert.equal(seatOf(A, 'single-run', 'pilot', 'historic'), 'air/dive'); assert.equal(seatOf(A, 'single-run', 'pilot', 'breakthrough'), 'air/modern'); assert.equal(seatOf(A, 'charge', 'gunner', 'historic'), 'ship/gunner'); assert.equal(seatOf(A, 'charge', null, 'historic'), null);
});

test('星星寫的時間和真的判的一樣：無雙 3 倍、史實無雙都乘過', () => {
  const u = unitIn(Y), line = (rampage) => see(Y, settle(Y, { rampage }, u)).stars[1]; assert.equal(line(0), 'yamato-1945.star.breakthrough.2'); assert.deepEqual(line(2), { text: 'ui.star.within', args: { m: 6 } }); assert.deepEqual(line(3), { text: 'ui.star.within', args: { m: 9 } });
  const old = { ...Y, arms: { ...Y.arms, historic: { ...Y.arms.historic, wip: [] } } }; assert.deepEqual(see(old, settle(old, { rampage: 2, arms: 'historic' }, u)).stars[1], { text: 'ui.star.within-sec', args: { m: 7, s: 58 } });
});
test('畫面寫的分鐘數和核心拿到的任務同一個數字：兩種兵器、2 倍、3 倍', () => {
  const T = openCampaign(reader(FILES_READ, { roles: { pilot: { ...raw.segments[0].roles.pilot, goal: { ...raw.segments[0].roles.pilot.goal, rampage: { win: { sink: { group: 'flag', atLeast: 1 } }, stars: [{ win: true }, { win: { within: 200 } }, { not: { 'player-lost': true } }] } } }, wing: raw.segments[0].roles.wing } }), CAMPAIGN), c = { ...T, rampage: { ammo: 'infinite', choices: [2, 3], timeCapSec: 900 }, chains: T.chains.map((x) => ({ ...x, rampageArms: ['historic', 'breakthrough'] })) }, u = (id) => c.files[`packs/${id.split('.')[0]}/units/${id.split('.')[1]}/unit.json`];
  for (const arms of ['historic', 'breakthrough']) for (const rampage of [2, 3]) {
    const s = settle(c, { scene: 'b', arms, rampage }, u), { pick, crew } = sortie(c, s), run = enter(choose(openRun(pick), { kind: 'choice', step: 'way', choice: 'way', options: ['low'] }, 'low'), { kind: 'seg', step: 'run', seg: 'run', roles: ['pilot', 'wing'] }, { ...crew, seed: 1, slots: core.openSlots(4, core.limits) });
    const real = buildSetup(run, c, core).goal.stars[1].win.within, at = view(c, s, { records: [], unit: u, has: () => true }).stars[1].args; assert.equal(at.m * 60 + (at.s ?? 0), Math.floor(real + 1e-6), `${arms} ${rampage}`);
  }
});
test('掛載照資料：兵器表還沒寫掛載的說「製作中」，寫了就能選', () => {
  assert.equal(see(Y, settle(Y, {}, unitIn(Y))).load.wip, !Object.keys(unitIn(Y)('common.fa18e').loadouts ?? {}).length); const u = () => ({ loadouts: { a: [{ store: 'x', count: 2 }], b: [{ store: 'x', count: 4 }] } }), v = view(Y, settle(Y, {}, u), { records: [], unit: u, has }); assert.equal(v.load.wip, false); assert.equal(v.load.options.length, 2);
});
