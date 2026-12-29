// 動作清單、格子表、鍵名、座位檔、版面檔：正式的那一套要全過；故意寫壞的每一種都要擋下來
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPad } from '../../engine/padkit/check.js';
import { loadPad } from './load.mjs';

const pad = loadPad();
const good = checkPad(pad);

test('正式的那一套全過，步兵與固定砲也在裡面', () => {
  assert.deepEqual(good.bad, []);
  for (const n of ['infantry/rifle', 'ship/coast']) assert.equal(pad.seats[n].reserve, true, n);
  assert.ok(good.stats.seats >= 21, '座位檔不可以變少');
  assert.equal(good.stats.layouts, 136, '一致 17 種畫面 × 3 種移動 × 對調，加經典 17 × 對調');
  assert.ok(good.stats.minKey >= 44 && good.stats.minGap >= 7.99);
});

// [壞法, 怎麼改壞, 訊息要說到什麼]
const seat = (p, n) => p.seats[n];
const BROKEN = [
  ['按鍵寫了清單沒有的動作', (p) => { seat(p, 'air/modern').keys.W3 = 'fire.laser'; }, /fire\.laser 不在動作清單/],
  ['按鍵沒寫代號', (p) => { seat(p, 'air/modern').keys.W3 = { goto: 'main' }; }, /W3 沒有寫動作代號/],
  ['按鍵是空字串', (p) => { seat(p, 'tank/medium').keys.W3 = ''; }, /W3 沒有寫動作代號/],
  ['動作的參數不在表上', (p) => { seat(p, 'air/modern').keys.S5 = 'special:dance'; }, /special 沒有參數 dance/],
  ['沒有這一格', (p) => { seat(p, 'air/modern').keys.W9 = 'fire.main'; }, /沒有 W9 這一格/],
  ['類別放錯格', (p) => { seat(p, 'air/modern').keys.W5 = 'fire.main'; }, /fire\.main 不准放 W5/],
  ['看武器放到別的格', (p) => { seat(p, 'ship/coast').keys.W4 = 'cam.weapon'; }, /cam\.weapon 不准放 W4/],
  ['起降的鍵放進平常的鍵組', (p) => { seat(p, 'air/modern').keys.W2 = 'gear'; }, /起降類只准在階段鍵組/],
  ['平常的鍵放進起降鍵組', (p) => { seat(p, 'air/modern').phases.deck.W3 = 'fire.third'; }, /起降類只准在階段鍵組/],
  ['臨時鍵佔一格', (p) => { p.actions.find((a) => a.id === 'tmp.skip').cells.push('S5'); seat(p, 'sub/submerged').keys.S5 = 'tmp.skip'; }, /只准在提示條/],
  ['少了保命鍵', (p) => { delete seat(p, 'infantry/rifle').keys.W5; }, /infantry\/rifle：少了 W5/],
  ['aimModel 寫錯', (p) => { seat(p, 'ship/coast').aimModel = 'free'; }, /aimModel 不在表上/],
  ['少一欄', (p) => { delete seat(p, 'ship/coast').coach; }, /少了 coach/],
  ['多一欄', (p) => { seat(p, 'ship/coast').color = 'red'; }, /不認得 color/],
  ['ruler 寫錯', (p) => { seat(p, 'ship/coast').ruler = 'depth'; }, /ruler 不在表上/],
  ['bar 寫錯', (p) => { seat(p, 'ship/coast').bar = 'wave'; }, /bar 不在表上/],
  ['沒有這種鍵組', (p) => { seat(p, 'ship/coast').phases = { night: {} }; }, /鍵組 night 不在表上/],
  ['切到沒有的畫面', (p) => { seat(p, 'ship/captain').keys.W2 = { do: 'fire.second', goto: 'nowhere' }; }, /goto nowhere/],
  ['extends 找不到', (p) => { seat(p, 'air/escort').extends = 'nobody'; }, /沒有這個座位檔/],
  ['extends 三層', (p) => { p.seats['air/x'] = { ...seat(p, 'air/escort-modern'), preset: 'x', extends: 'escort-modern' }; p.seats['air/y'] = { schema: 1, seat: 'air', preset: 'y', extends: 'x' }; }, /超過兩層/],
  ['檔名和預設不同', (p) => { seat(p, 'air/modern').preset = 'jet'; }, /檔名和 seat、preset 不同/],
  ['經典版面忘了寫新的預設', (p) => { delete p.layouts.classic.maps['escort-modern']; }, /沒有 escort-modern 的對照表/],
  ['版面拿掉一格，有座位按不到', (p) => { delete p.layouts.unified.spots.W8; }, /按不到 W8/],
  ['經典版面沒寫改用什麼，按不到', (p) => { p.layouts.classic.instead = p.layouts.classic.instead.filter((x) => x.cell !== 'S2'); }, /classic 版面的 main：按不到 S2/],
  ['對照表寫到沒有的位置', (p) => { p.layouts.classic.maps.dive.main.K9 = 'W7'; }, /沒有 K9 這個位置/],
  ['同一個位置放兩格', (p) => { p.layouts.classic.maps.dive.main.K3 = ['W7', 'V3']; }, /同一個位置放了兩格/],
  ['兩顆鍵太近', (p) => { p.layouts.unified.spots.W2.r = 102; }, /只隔 6\.0/],
  ['鍵太小', (p) => { p.layouts.unified.spots.W5.h = 40; }, /W5 小於 44/],
  ['鍵跑出畫面', (p) => { p.layouts.unified.spots.S1.r = -20; }, /S1 出界/],
  ['蓋到準星', (p) => { p.layouts.unified.spots.PIP.h = 200; }, /蓋到準星區/],
  ['算式寫錯', (p) => { p.layouts.unified.spots.BAR.w = 'aw-212-(PIP.l'; }, /算式/],
  ['算式繞圈', (p) => { p.layouts.unified.spots.PIP.w = 'STAT.l'; }, /繞圈/],
  ['鍵名太長', (p) => { p.lang['key.save.flare'] = '發射干擾彈'; }, /超過 W5 的字數/],
  ['字數沒超過、但畫出來太寬', (p) => { p.type.advance.炸 = 3; }, /「炸彈」.*只放得下/],
  ['第二行太寬', (p) => { p.lang['sub.dropped'] = '已經投下去了'; }, /第二行 sub\.dropped/],
  ['鍵名沒有字', (p) => { delete p.lang['key.hook']; }, /key\.hook 在語言檔沒有字/],
  ['鍵名沒登記', (p) => { p.lang['key.fire.main@laser'] = '雷射'; }, /key\.fire\.main@laser 沒有登記/],
  ['鍵名放錯格', (p) => { p.labels.find((l) => l.act === 'hook').cells = ['W5']; }, /hook 不准放那一格/],
  ['動作沒有鍵名', (p) => { p.labels = p.labels.filter((l) => l.act !== 'dive:in' && l.act !== 'dive:out'); }, /沒有鍵名/],
  ['臨時鍵沒有鍵名', (p) => { p.labels = p.labels.filter((l) => l.act !== 'tmp.watch'); }, /臨時鍵 tmp\.watch 沒有鍵名/],
  ['動作代號重複', (p) => { p.actions.push(p.actions[0]); }, /動作代號重複/],
  ['版面檔把一格拆開時，參數寫錯', (p) => { p.layouts.classic.maps.modern.main.K1 = 'W7:nose'; }, /zone\.next 沒有參數 nose/],
  ['三顆鍵寫成同一個部位', (p) => { p.layouts.classic.maps.modern.main.K2 = 'W7:bow'; }, /一模一樣的鍵/],
  ['一格裡同一個選項寫兩次', (p) => { seat(p, 'air/modern').keys.S5 = { first: ['special:stunt', 'special:stunt'] }; }, /special:stunt 永遠輪不到/],
  ['油門直條接到別的格', (p) => { p.layouts.classic.slider.up = 'P4'; }, /油門直條要是/],
  ['油門直條的動作不是油門', (p) => { seat(p, 'air/fighter').keys.P1 = 'flap'; }, /油門直條的 down/],
  ['油門直條擠到旁邊的鍵', (p) => { p.layouts.classic.spots.SLIDER.l = 9; }, /按得到的範圍重疊|只隔/],
  ['保命鍵的一種參數沒有字', (p) => { p.labels = p.labels.filter((l) => l.act !== 'save:smoke'); }, /W5 的 save:smoke 沒有鍵名/],
  ['沒有單獨鍵名的動作沒寫字跟著哪一格', (p) => { delete p.actions.find((a) => a.id === 'fire.main').text; }, /fire\.main 沒有鍵名/],
  ['沒有移動鍵', (p) => { delete seat(p, 'ship/aa').keys['HELM.2']; }, /少了 HELM\.2/],
  ['倍率是負的', (p) => { seat(p, 'ship/coast').timeScale = [-3, 1]; }, /timeScale/],
  ['版本寫錯', (p) => { seat(p, 'ship/coast').schema = 99; }, /schema 要是 1/],
  ['沒有人用的動作', (p) => { p.actions.push({ ...p.actions.find((a) => a.id === 'flap'), id: 'wing.fold' }); }, /wing\.fold 沒有座位用到/],
];
for (const [name, breakIt, say] of BROKEN) test(`擋得下：${name}`, () => {
  const p = structuredClone(pad);
  breakIt(p);
  const { bad } = checkPad(p);
  assert.ok(bad.some((s) => say.test(s)), `沒有擋，或訊息不對：\n${bad.slice(0, 5).join('\n') || '（全過）'}`);
});
